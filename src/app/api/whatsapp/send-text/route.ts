import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUserPermission } from '@/lib/auth';
import { logger, motivo } from '@/lib/logger';
import { connectToDatabase, isDbConnected } from '@/lib/mongodb';
import { connectToPostgres } from '@/lib/postgres';
import { bumpLastMessage } from '@/lib/repositories/conversationRepo';
import { formatTime } from '@/lib/time';
import {
  getWhatsappStatus,
  isLid,
  isWhatsappDisconnected,
  normalizePhone,
  sendTextMessage,
  WHATSAPP_DISCONNECTED,
  WHATSAPP_DISCONNECTED_MESSAGE,
} from '@/lib/whatsappService';
import { MessageModel } from '@/models/Message';

const sendTextSchema = z.object({
  id: z.string().regex(/^m_[0-9-]+$/).max(64),
  conversationId: z.string().min(1).max(64),
  text: z.string().trim().min(1).max(5000),
});

function sendError(error: string, httpStatus: number, status: 'failed' | 'pending' = 'failed') {
  return NextResponse.json({ status, error }, { status: httpStatus });
}

function disconnected() {
  return NextResponse.json({
    status: 'failed',
    code: WHATSAPP_DISCONNECTED,
    error: WHATSAPP_DISCONNECTED_MESSAGE,
  }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const denied = await requireUserPermission(req, 'write');
  if (denied) return denied;

  const parsed = sendTextSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return sendError('El mensaje de texto no es válido.', 400);

  const { id, conversationId, text } = parsed.data;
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
    if (conversation?.channel !== 'whatsapp') {
      return sendError('No se encontró la conversación de WhatsApp.', 404);
    }

    const { handle, phone } = conversation.contact;
    const recipient = [handle, phone].find(value => isLid(value || ''))
      || normalizePhone(phone || handle || '');
    if (!recipient) return sendError('El contacto no tiene un número de WhatsApp.', 422);

    const session = await getWhatsappStatus();
    if (session.ok === false) return sendError('No se pudo comprobar la conexión de WhatsApp.', 503);
    if (!session.data.isConnected) return disconnected();

    const mongo = await connectToDatabase();
    if (!mongo || !isDbConnected()) {
      return sendError('No se pudo guardar el mensaje. Inténtalo de nuevo.', 503);
    }

    // El ID único de Mongo impide que dos solicitudes del mismo envío llamen a WhatsApp.
    try {
      await MessageModel.create({
        id,
        conversationId,
        sender: 'agent',
        senderName: 'Asistente XIO',
        text,
        timestamp: formatTime(),
        channel: 'whatsapp',
        status: 'pending',
      });
    } catch (error) {
      if ((error as { code?: number })?.code !== 11000) throw error;
      const existing = await MessageModel.findOne({ id, conversationId, text }, { status: 1 }).lean();
      if (!existing || existing.status === 'failed') {
        return sendError('El envío con ese identificador ya se procesó.', 409);
      }
      return NextResponse.json({ status: existing.status });
    }

    saved = true;
    const result = await sendTextMessage(recipient, text);
    if (result.ok === false && isWhatsappDisconnected(result)) {
      await MessageModel.deleteOne({ id, conversationId, status: 'pending' });
      return disconnected();
    }

    await bumpLastMessage(pg, conversationId, { text, sender: 'agent' });

    if (result.ok === false && [0, 408, 502, 503, 504].includes(result.status)) {
      logger.warn('whatsapp.send-text.unconfirmed', { id, status: result.status });
      return sendError('El mensaje se guardó. WhatsApp aún no confirmó el envío.', 502, 'pending');
    }

    const status = result.ok ? 'sent' : 'failed';
    await MessageModel.updateOne({ id, conversationId, status: 'pending' }, { $set: { status } });

    return result.ok === false
      ? sendError(`WhatsApp: ${result.error}`, result.status >= 400 ? result.status : 502)
      : NextResponse.json({ status });
  } catch (error) {
    logger.error('whatsapp.send-text.error', { id, motivo: motivo(error) });
    return saved
      ? sendError('El mensaje se guardó. No se pudo actualizar la confirmación del envío.', 500, 'pending')
      : sendError('No se pudo guardar el mensaje. Inténtalo de nuevo.', 500);
  }
}
