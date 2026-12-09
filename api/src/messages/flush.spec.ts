import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertsService } from '../alerts/alerts.service.js';
import { MessagesService } from './messages.service.js';

const settings = {
  all: async () => ({
    business: { name: 'Óptica' },
    messages: { sendFromHour: 9, sendToHour: 19, smsPlainText: true },
  }),
};

function setup(queued: object[]) {
  const update = vi.fn().mockResolvedValue({});
  const prisma = {
    message: {
      findMany: vi.fn().mockResolvedValue(queued),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update,
    },
  };
  const alerts = new AlertsService();
  const notify = vi.spyOn(alerts, 'notify').mockResolvedValue(true);
  const service = new MessagesService(prisma as never, settings as never, null as never, alerts);
  return { service, update, notify };
}

const sms = (id: string) => ({ id, channel: 'sms', kind: 'ready', to: '13055550101', body: 'Sus lentes están listos', clientId: null, client: null });

describe('flush: envíos que fallan', () => {
  beforeEach(() => {
    process.env.TWILIO_ACCOUNT_SID = 'AC_test';
    process.env.TWILIO_AUTH_TOKEN = 'token';
    process.env.TWILIO_FROM = '+13055550000';
  });
  afterEach(() => {
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_FROM;
    vi.unstubAllGlobals();
  });

  it('un corte de red marca el mensaje como fallido, sigue con la tanda y avisa una vez', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    const { service, update, notify } = setup([sms('m1'), sms('m2')]);
    expect(await service.flush(true)).toBe(2);
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[0][0].data).toMatchObject({ status: 'failed' });
    expect(update.mock.calls[0][0].data.error).toContain('Sin conexión con el proveedor');
    expect(notify).toHaveBeenCalledTimes(1);
    const [key, subject, body] = notify.mock.calls[0];
    expect(key).toBe('sending');
    expect(subject).toBe('Fallaron 2 envíos de mensajes');
    expect(body).toContain('SMS: Sin conexión con el proveedor');
  });

  it('el aviso de un rechazo del proveedor no lleva el teléfono del cliente', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response("The 'To' number +13055550101 is not a valid phone number", { status: 400 }),
    ));
    const { service, update, notify } = setup([sms('m1')]);
    await service.flush(true);
    expect(update.mock.calls[0][0].data.error).toContain('Twilio 400');
    expect(notify.mock.calls[0][1]).toBe('Falló 1 envío de mensajes');
    expect(notify.mock.calls[0][2]).toContain('SMS: Twilio 400');
    expect(notify.mock.calls[0][2]).not.toContain('3055550101');
  });

  it('si todo sale bien no avisa', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ sid: 'SM1' })));
    const { service, update, notify } = setup([sms('m1')]);
    await service.flush(true);
    expect(update.mock.calls[0][0].data).toMatchObject({ status: 'sent', providerId: 'SM1' });
    expect(notify).not.toHaveBeenCalled();
  });
});
