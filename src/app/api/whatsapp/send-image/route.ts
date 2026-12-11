import { unlink } from 'node:fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUserPermission } from '@/lib/auth';
import { logger, motivo } from '@/lib/logger';
import { parseDataUrl, resolveMediaPath, saveMedia } from '@/lib/mediaStorage';
import { connectToDatabase, isDbConnected } from '@/lib/mongodb';
import { connectToPostgres } from '@/lib/postgres';
import { bumpLastMessage } from '@/lib/repositories/conversationRepo';
import { formatTime } from '@/lib/time';
import {
  getWhatsappStatus,
  isLid,
  isWhatsappDisconnected,
  normalizePhone,
  sendMediaMessage,
  sendTextMessage,
  WHATSAPP_DISCONNECTED,
  WHATSAPP_DISCONNECTED_MESSAGE,
} from '@/lib/whatsappService';
import { MessageModel } from '@/models/Message';
import type { Message } from '@/types';

const imageTypes = new Set([
  'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
  'image/bmp', 'image/tiff', 'image/x-icon', 'image/vnd.microsoft.icon',
]);

const schema = z.object({
  id: z.string().regex(/^m_[0-9-]+$/).max(58),
  conversationId: z.string().min(1).max(64),
  text: z.string().trim().max(5000).default(''),
  media: z.string().min(1).max(20_000_000),
  filename: z.string().max(200).optional(),
  mimetype: z.string().max(100).optional(),
});

function sendError(error: string, status: number, imageStatus: Message['status'] = 'failed', textStatus?: Message['status']) {
  return NextResponse.json({ error, imageStatus, textStatus }, { status });
}

function disconnected(imageStatus: Message['status'], textStatus?: Message['status'], mediaUrl?: string) {
  return NextResponse.json({
    code: WHATSAPP_DISCONNECTED,
    error: WHATSAPP_DISCONNECTED_MESSAGE,
    imageStatus,
    textStatus,
    mediaUrl,
  }, { status: 400 });
}

function failureStatus(httpStatus: number) {
  return [0, 408, 502, 503, 504].includes(httpStatus) ? 'pending' : 'failed';
}

export async function POST(req: NextRequest) {
  const denied = await requireUserPermission(req, 'write');
  if (denied) return denied;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return sendError('La imagen o el texto no son válidos.', 400);

  const { id, conversationId, text, media, filename, mimetype } = parsed.data;
  const imageId = text ? `${id}_image` : id;
  const textId = text ? `${id}_text` : undefined;
  const content = textId ? 'la imagen y el texto' : 'la imagen';
  const remoteImage = /^https?:\/\//i.test(media) && URL.canParse(media);
  const dataUrl = media.startsWith('data:') ? media : null;
  const imageMimetype = (dataUrl ? parseDataUrl(dataUrl)?.mimetype : mimetype)
    ?.split(';')[0].trim().toLowerCase();
  if (!remoteImage && !imageTypes.has(imageMimetype ?? '')) {
    return sendError('La imagen debe ser un archivo o una URL HTTP válida.', 400);
  }

  let imageStatus: Message['status'] = 'failed';
  let textStatus: Message['status'] | undefined = textId ? 'failed' : undefined;
  let saved = false;

  try {
    if (!process.env.WHATSAPP_SERVICE_URL || !process.env.WHATSAPP_SERVICE_SECRET) {
      return sendError('Servicio de WhatsApp no configurado.', 503);
    }

    const pg = await connectToPostgres();
    if (!pg) return sendError('Base de datos no disponible. Inténtalo de nuevo.', 503);

    const conversation = await pg.conversation.findUnique({
      where: { id: conversationId },
      select: { channel: true, contact: { select: { handle: true, phone: true } } },
    });
    if (conversation?.channel !== 'whatsapp') return sendError('No se encontró la conversación de WhatsApp.', 404);

    const { handle, phone } = conversation.contact;
    const recipient = [handle, phone].find(value => isLid(value || '')) || normalizePhone(phone || handle || '');
    if (!recipient) return sendError('El contacto no tiene un número de WhatsApp.', 422);

    const session = await getWhatsappStatus();
    if (session.ok === false) return sendError('No se pudo comprobar la conexión de WhatsApp.', 503, imageStatus, textStatus);
    if (!session.data.isConnected) return disconnected(imageStatus, textStatus);

    const mongo = await connectToDatabase();
    if (!mongo || !isDbConnected()) return sendError(`No se pudo guardar ${content}.`, 503, imageStatus, textStatus);

    const createdAt = new Date();
    const common = { conversationId, sender: 'agent', senderName: 'Asistente XIO',
      timestamp: formatTime(createdAt), channel: 'whatsapp', status: 'pending' };
    const imageMessage = new MessageModel({
      ...common, id: imageId, createdAt, hasMedia: true, mediaType: 'image',
    });
    const pendingMessages = [imageMessage];
    if (textId) {
      // El historial ordena por createdAt, con la imagen primero.
      pendingMessages.push(new MessageModel({
        ...common, id: textId, text, createdAt: new Date(createdAt.getTime() + 1),
      }));
    }

    const storedImage = remoteImage ? null : await saveMedia({
      conversationId,
      messageId: String(imageMessage._id),
      dataUrl,
      base64: dataUrl ? null : media,
      mimetype: imageMimetype,
    });
    const mediaUrl = storedImage?.url || (remoteImage ? media : undefined);
    if (!mediaUrl) return sendError('No se pudo guardar el archivo de imagen.', 503);

    imageMessage.mediaUrl = mediaUrl;
    imageMessage.media = { mimetype: storedImage?.mimetype || mimetype || 'application/octet-stream',
      data: '', size: storedImage?.size, filename };

    const removeHistory = async () => {
      // Los _id de los documentos y del archivo pertenecen solo a este intento.
      await MessageModel.deleteMany({ _id: { $in: pendingMessages.map(message => message._id) } });
      const file = storedImage && resolveMediaPath([conversationId, storedImage.filename]);
      if (file) await unlink(file).catch(err => logger.warn('whatsapp.send-image.cleanup', { id, motivo: motivo(err) }));
    };

    try {
      await MessageModel.insertMany(pendingMessages, { ordered: true });
    } catch (error) {
      await removeHistory();
      if ((error as { code?: number })?.code !== 11000) throw error;
      const existing = await MessageModel.find({ conversationId, id: { $in: pendingMessages.map(message => message.id) } })
        .select('id status mediaUrl').lean();
      const image = existing.find(message => message.id === imageId);
      const caption = existing.find(message => message.id === textId);
      if (!image) return sendError('El identificador ya está en uso.', 409);
      return NextResponse.json({
        imageStatus: image.status,
        textStatus: textId ? caption?.status ?? 'pending' : undefined,
        mediaUrl: image.mediaUrl,
      });
    }

    saved = true;
    imageStatus = 'pending';
    if (textId) textStatus = 'pending';
    const updateStatus = (messageId: string, status: Message['status']) =>
      MessageModel.updateOne({ id: messageId, conversationId, status: 'pending' }, { $set: { status } });

    const imageResult = await sendMediaMessage({ phone: recipient, type: 'image', media, filename, mimetype });

    if (imageResult.ok === false) {
      textStatus = textId ? 'failed' : undefined;
      if (isWhatsappDisconnected(imageResult)) {
        await removeHistory();
        return disconnected('failed', textStatus);
      }

      imageStatus = failureStatus(imageResult.status);
      await Promise.all([
        updateStatus(imageId, imageStatus),
        textId && updateStatus(textId, 'failed'),
        bumpLastMessage(pg, conversationId, { text, sender: 'agent' }),
      ]);
      const error = textId ? 'WhatsApp no confirmó la imagen. El texto no se envió.' : 'WhatsApp no confirmó la imagen.';
      return sendError(error, 502, imageStatus, textStatus);
    }

    imageStatus = 'sent';
    if (!textId) {
      await Promise.all([
        updateStatus(imageId, imageStatus),
        bumpLastMessage(pg, conversationId, { text, sender: 'agent' }),
      ]);
      return NextResponse.json({ imageStatus, mediaUrl });
    }

    const [textResult] = await Promise.all([
      sendTextMessage(recipient, text),
      updateStatus(imageId, imageStatus),
    ]);
    if (textResult.ok === false && isWhatsappDisconnected(textResult)) {
      await Promise.all([
        MessageModel.deleteOne({ id: textId, conversationId, status: 'pending' }),
        bumpLastMessage(pg, conversationId, { text: '', sender: 'agent' }),
      ]);
      return disconnected(imageStatus, 'failed', mediaUrl);
    }

    textStatus = textResult.ok === false ? failureStatus(textResult.status) : 'sent';
    await Promise.all([
      updateStatus(textId, textStatus),
      bumpLastMessage(pg, conversationId, { text, sender: 'agent' }),
    ]);

    return textResult.ok === false
      ? sendError('WhatsApp confirmó la imagen, pero no confirmó el texto.', 502, imageStatus, textStatus)
      : NextResponse.json({ imageStatus, textStatus, mediaUrl });
  } catch (error) {
    logger.error('whatsapp.send-image.error', { id, motivo: motivo(error) });
    return sendError(saved
      ? 'El historial quedó guardado. No se pudo completar la confirmación del envío.'
      : `No se pudo guardar ${content}.`, 500, imageStatus, textStatus);
  }
}
