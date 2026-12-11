import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/whatsapp/send-text/route';

const { authorize, findConversation, connectMongo, create, findOne, updateOne, deleteOne, sendText, getStatus, bumpLastMessage } = vi.hoisted(() => ({
  authorize: vi.fn(),
  findConversation: vi.fn(),
  connectMongo: vi.fn(),
  create: vi.fn(),
  findOne: vi.fn(),
  updateOne: vi.fn(),
  deleteOne: vi.fn(),
  sendText: vi.fn(),
  getStatus: vi.fn(),
  bumpLastMessage: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ requireUserPermission: authorize }));
vi.mock('@/lib/postgres', () => ({
  connectToPostgres: async () => ({ conversation: { findUnique: findConversation } }),
}));
vi.mock('@/lib/repositories/conversationRepo', () => ({ bumpLastMessage }));
vi.mock('@/lib/mongodb', () => ({ connectToDatabase: connectMongo, isDbConnected: () => true }));
vi.mock('@/models/Message', () => ({ MessageModel: { create, findOne, updateOne, deleteOne } }));
vi.mock('@/lib/whatsappService', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/whatsappService')>(),
  sendTextMessage: sendText,
  getWhatsappStatus: getStatus,
}));

const message = { id: 'm_100-123-456-789', conversationId: 'conv_prueba', text: ' Prueba ' };

function send() {
  return POST(new NextRequest('http://localhost/api/whatsapp/send-text', {
    method: 'POST',
    body: JSON.stringify(message),
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('WHATSAPP_SERVICE_URL', 'http://localhost:3001');
  vi.stubEnv('WHATSAPP_SERVICE_SECRET', 'test-only');
  authorize.mockResolvedValue(null);
  getStatus.mockResolvedValue({ ok: true, data: { isConnected: true } });
  connectMongo.mockResolvedValue({});
  findConversation.mockResolvedValue({
    channel: 'whatsapp',
    contact: { handle: '12345678901234@lid', phone: '+51912345678' },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('envío manual de texto por WhatsApp', () => {
  it('espera al guardado antes de enviar y mantiene el mismo ID al confirmar', async () => {
    const saved = Promise.withResolvers<void>();
    const delivered = Promise.withResolvers<{ ok: boolean }>();
    create.mockReturnValue(saved.promise);
    sendText.mockReturnValue(delivered.promise);

    const response = send();
    await vi.waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({
      id: message.id,
      conversationId: message.conversationId,
      text: 'Prueba',
      status: 'pending',
    })));
    expect(sendText).not.toHaveBeenCalled();

    saved.resolve();
    await vi.waitFor(() => expect(sendText).toHaveBeenCalledWith('12345678901234@lid', 'Prueba'));
    expect(updateOne).not.toHaveBeenCalled();

    delivered.resolve({ ok: true });
    expect(await (await response).json()).toEqual({ status: 'sent' });
    expect(updateOne).toHaveBeenCalledWith(
      { id: message.id, conversationId: message.conversationId, status: 'pending' },
      { $set: { status: 'sent' } },
    );
  });

  it('rechaza un envío sin sesión antes de guardarlo', async () => {
    getStatus.mockResolvedValue({ ok: true, data: { isConnected: false } });
    const response = await send();
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'WHATSAPP_DISCONNECTED' });
    expect(create).not.toHaveBeenCalled();
    expect(sendText).not.toHaveBeenCalled();
    expect(bumpLastMessage).not.toHaveBeenCalled();
  });

  it('retira el registro pendiente si la sesión se cierra tras verificarla', async () => {
    sendText.mockResolvedValue({ ok: false, status: 400, error: 'WhatsApp no está conectado' });
    const response = await send();
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'WHATSAPP_DISCONNECTED' });
    expect(deleteOne).toHaveBeenCalledWith({
      id: message.id, conversationId: message.conversationId, status: 'pending',
    });
    expect(updateOne).not.toHaveBeenCalled();
    expect(bumpLastMessage).not.toHaveBeenCalled();
  });

  it('rechaza el envío si Mongo no está disponible', async () => {
    connectMongo.mockResolvedValue(null);
    expect((await send()).status).toBe(503);
    expect(sendText).not.toHaveBeenCalled();
  });

  it('no reenvía un mensaje que ya existe', async () => {
    create.mockRejectedValue({ code: 11000 });
    findOne.mockReturnValue({ lean: async () => ({ status: 'pending' }) });
    expect(await (await send()).json()).toEqual({ status: 'pending' });
    expect(sendText).not.toHaveBeenCalled();
  });

  it('conserva el historial y marca como fallido un rechazo de WhatsApp', async () => {
    sendText.mockResolvedValue({ ok: false, status: 404, error: 'Número no registrado' });
    const response = await send();
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ status: 'failed' });
    expect(updateOne).toHaveBeenCalledWith(expect.any(Object), { $set: { status: 'failed' } });
  });

  it('deja pendiente un envío cuyo resultado no se pudo confirmar', async () => {
    sendText.mockResolvedValue({ ok: false, status: 504 });
    const response = await send();
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ status: 'pending' });
    expect(updateOne).not.toHaveBeenCalled();
  });
});
