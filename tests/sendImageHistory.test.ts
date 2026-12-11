import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/whatsapp/send-image/route';
import { MessageModel } from '@/models/Message';

const { sendMedia, sendText, saveMedia, getStatus, removeFile, bumpLastMessage } = vi.hoisted(() => ({
  sendMedia: vi.fn(),
  sendText: vi.fn(),
  saveMedia: vi.fn(),
  getStatus: vi.fn(),
  removeFile: vi.fn(),
  bumpLastMessage: vi.fn(),
}));

vi.mock('node:fs/promises', async (importOriginal) => ({
  ...await importOriginal<typeof import('node:fs/promises')>(),
  unlink: removeFile,
}));
vi.mock('@/lib/auth', () => ({ requireUserPermission: async () => null }));
vi.mock('@/lib/postgres', () => ({ connectToPostgres: async () => ({
  conversation: { findUnique: async () => ({ channel: 'whatsapp', contact: { phone: '+51900000001' } }) },
}) }));
vi.mock('@/lib/repositories/conversationRepo', () => ({ bumpLastMessage }));
vi.mock('@/lib/mongodb', () => ({ connectToDatabase: async () => ({}), isDbConnected: () => true }));
vi.mock('@/lib/mediaStorage', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/mediaStorage')>(),
  saveMedia,
}));
vi.mock('@/lib/whatsappService', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/whatsappService')>(),
  getWhatsappStatus: getStatus,
  sendMediaMessage: sendMedia,
  sendTextMessage: sendText,
}));

const id = 'm_111-222-333-444';
const text = '¡Bienvenido!';
const media = 'data:image/png;base64,cHJ1ZWJh';
const remoteMedia = 'https://example.test/saludo.png';
const storedMedia = '/api/media/conv_prueba/imagen.png';

function send(image = media, caption = text) {
  return POST(new NextRequest('http://localhost/api/whatsapp/send-image', {
    method: 'POST',
    body: JSON.stringify({ id, conversationId: 'conv_prueba', text: caption, media: image }),
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('WHATSAPP_SERVICE_URL', 'http://localhost:3001');
  vi.stubEnv('WHATSAPP_SERVICE_SECRET', 'test-only');
  vi.spyOn(MessageModel, 'insertMany').mockImplementation(async () => []);
  vi.spyOn(MessageModel, 'deleteMany').mockResolvedValue({ acknowledged: true, deletedCount: 2 });
  vi.spyOn(MessageModel, 'deleteOne').mockResolvedValue({ acknowledged: true, deletedCount: 1 });
  getStatus.mockResolvedValue({ ok: true, data: { isConnected: true } });
  removeFile.mockResolvedValue(undefined);
  vi.spyOn(MessageModel, 'updateOne').mockResolvedValue({
    acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0, upsertedId: null,
  });
  sendMedia.mockResolvedValue({ ok: true });
  sendText.mockResolvedValue({ ok: true });
  saveMedia.mockResolvedValue({ url: storedMedia, filename: 'imagen.png', mimetype: 'image/png', size: 18 });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('imágenes del chat de WhatsApp', () => {
  it('guarda la imagen sola con el mismo ID de la interfaz y confirma su estado', async () => {
    const response = await send(media, '');

    expect(await response.json()).toEqual({ imageStatus: 'sent', mediaUrl: storedMedia });
    expect(MessageModel.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ id, status: 'pending', mediaUrl: storedMedia }),
    ], { ordered: true });
    expect(MessageModel.updateOne).toHaveBeenCalledWith(
      { id, conversationId: 'conv_prueba', status: 'pending' }, { $set: { status: 'sent' } },
    );
    expect(sendText).not.toHaveBeenCalled();
  });

  it('guarda ambos en orden antes de enviar y envía el texto después de la imagen', async () => {
    const write = Promise.withResolvers<[]>();
    const imageReply = Promise.withResolvers<{ ok: boolean }>();
    vi.mocked(MessageModel.insertMany).mockImplementationOnce(async () => write.promise);
    sendMedia.mockReturnValueOnce(imageReply.promise);

    const response = send();
    await vi.waitFor(() => expect(MessageModel.insertMany).toHaveBeenCalledOnce());
    const [pending] = vi.mocked(MessageModel.insertMany).mock.calls[0];
    const [image, caption] = pending as Array<{ id: string; status: string; createdAt: Date }>;
    expect(image).toMatchObject({ id: `${id}_image`, status: 'pending', mediaUrl: storedMedia });
    expect(caption).toMatchObject({ id: `${id}_text`, status: 'pending', text });
    expect(caption.createdAt.getTime()).toBeGreaterThan(image.createdAt.getTime());
    expect(sendMedia).not.toHaveBeenCalled();

    write.resolve([]);
    await vi.waitFor(() => expect(sendMedia).toHaveBeenCalledWith(expect.objectContaining({ type: 'image', media, phone: '51900000001' })));
    expect(sendText).not.toHaveBeenCalled();

    imageReply.resolve({ ok: true });
    expect(await (await response).json()).toEqual({ imageStatus: 'sent', textStatus: 'sent', mediaUrl: storedMedia });
    expect(sendText).toHaveBeenCalledWith('51900000001', text);
  });

  it('conserva la URL de una imagen de la galería', async () => {
    expect(await (await send(remoteMedia)).json()).toMatchObject({ mediaUrl: remoteMedia });
    expect(saveMedia).not.toHaveBeenCalled();
  });

  it('rechaza una imagen sin sesión antes de guardar el archivo o los mensajes', async () => {
    getStatus.mockResolvedValue({ ok: true, data: { isConnected: false } });
    const response = await send();
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'WHATSAPP_DISCONNECTED' });
    expect(saveMedia).not.toHaveBeenCalled();
    expect(MessageModel.insertMany).not.toHaveBeenCalled();
    expect(sendMedia).not.toHaveBeenCalled();
    expect(bumpLastMessage).not.toHaveBeenCalled();
  });

  it('retira la imagen y el texto pendientes si el servicio se desconecta antes de enviar la imagen', async () => {
    sendMedia.mockResolvedValue({ ok: false, status: 400, code: 'WHATSAPP_DISCONNECTED' });
    const response = await send();
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'WHATSAPP_DISCONNECTED', imageStatus: 'failed' });
    const [inserted] = vi.mocked(MessageModel.insertMany).mock.calls[0];
    const messages = inserted as Array<{ _id: unknown }>;
    expect(MessageModel.deleteMany).toHaveBeenCalledWith({ _id: { $in: messages.map(message => message._id) } });
    expect(removeFile).toHaveBeenCalledOnce();
    expect(sendText).not.toHaveBeenCalled();
    expect(bumpLastMessage).not.toHaveBeenCalled();
  });

  it('conserva la imagen enviada si el servicio se desconecta antes del texto', async () => {
    sendText.mockResolvedValue({ ok: false, status: 400, code: 'WHATSAPP_DISCONNECTED' });
    const response = await send();
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: 'WHATSAPP_DISCONNECTED', imageStatus: 'sent', textStatus: 'failed', mediaUrl: storedMedia,
    });
    expect(MessageModel.deleteOne).toHaveBeenCalledWith({
      id: id + '_text', conversationId: 'conv_prueba', status: 'pending',
    });
    expect(MessageModel.deleteMany).not.toHaveBeenCalled();
    expect(removeFile).not.toHaveBeenCalled();
    expect(bumpLastMessage).toHaveBeenCalledWith(expect.anything(), 'conv_prueba', { text: '', sender: 'agent' });
  });

  it('no envía el texto si falla la imagen', async () => {
    sendMedia.mockResolvedValue({ ok: false, status: 415 });
    const response = await send();
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ imageStatus: 'failed', textStatus: 'failed' });
    expect(sendText).not.toHaveBeenCalled();
  });

  it('no envía nada si falla el guardado del archivo', async () => {
    saveMedia.mockResolvedValue(null);
    expect((await send()).status).toBe(503);
    expect(MessageModel.insertMany).not.toHaveBeenCalled();
    expect(sendMedia).not.toHaveBeenCalled();
    expect(sendText).not.toHaveBeenCalled();
  });

  it('rechaza SVG antes de guardar el archivo', async () => {
    const svg = 'data:image/svg+xml;base64,PHN2Zy8+';
    expect((await send(svg)).status).toBe(400);
    expect(saveMedia).not.toHaveBeenCalled();
    expect(sendMedia).not.toHaveBeenCalled();
  });
});
