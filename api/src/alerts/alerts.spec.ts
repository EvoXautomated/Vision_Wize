import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sendingOk } from '../health/health.controller.js';
import { failureCause } from '../messages/messages.service.js';
import { AlertsService, alertRecipients, errorLine } from './alerts.service.js';

const MIN = 60_000;

describe('AlertsService', () => {
  let alerts: AlertsService;
  let sent: { to: string; subject: string; body: string }[];

  beforeEach(() => {
    process.env.ALERT_EMAIL = 'soporte@example.com, otra@example.com';
    alerts = new AlertsService();
    sent = [];
    alerts.send = async (to, subject, body) => { sent.push({ to, subject, body }); };
  });
  afterEach(() => {
    delete process.env.ALERT_EMAIL;
    delete process.env.DISABLE_CRON;
  });

  it('envía el aviso a todas las direcciones de ALERT_EMAIL', async () => {
    expect(await alerts.notify('error', 'Error interno en la API', 'GET /v1/clients')).toBe(true);
    expect(sent.map((s) => s.to)).toEqual(['soporte@example.com', 'otra@example.com']);
    expect(sent[0].subject).toBe('[Vision Wize] Error interno en la API');
  });

  it('un aviso por causa y hora; el siguiente cuenta los que calló', async () => {
    const t0 = 1_800_000_000_000;
    await alerts.notify('error', 'Error', 'uno', t0);
    expect(await alerts.notify('error', 'Error', 'dos', t0 + 10 * MIN)).toBe(false);
    expect(await alerts.notify('error', 'Error', 'tres', t0 + 20 * MIN)).toBe(false);
    expect(await alerts.notify('sending', 'Envíos', 'otra causa', t0 + 20 * MIN)).toBe(true);
    expect(await alerts.notify('error', 'Error', 'cuatro', t0 + 61 * MIN)).toBe(true);
    const last = sent.filter((s) => s.subject.endsWith('Error')).at(-1)!;
    expect(last.body).toContain('cuatro');
    expect(last.body).toContain('Otras 2 veces');
  });

  it('sin ALERT_EMAIL no envía, y un fallo del correo no se propaga', async () => {
    delete process.env.ALERT_EMAIL;
    await alerts.notify('error', 'Error', 'uno');
    expect(sent).toHaveLength(0);
    process.env.ALERT_EMAIL = 'soporte@example.com';
    alerts.send = async () => { throw new Error('Resend caído'); };
    await expect(alerts.notify('clock', 'Reloj', 'dos')).resolves.toBe(true);
  });

  it('cinco errores internos en 15 minutos degradan la salud, y se recupera sola', () => {
    const t0 = 1_800_000_000_000;
    for (let i = 0; i < 4; i++) alerts.serverError('GET', '/v1/clients?q=ana', new Error('x'), t0 + i);
    expect(alerts.errorsOk(t0 + 10)).toBe(true);
    alerts.serverError('GET', '/v1/clients', new Error('x'), t0 + 5);
    expect(alerts.errorsOk(t0 + 10)).toBe(false);
    expect(alerts.errorsOk(t0 + 16 * MIN)).toBe(true);
  });

  it('el aviso de error no lleva la cadena de consulta', async () => {
    alerts.serverError('GET', '/v1/clients?q=ana+perez', new Error('falló'));
    await Promise.resolve();
    expect(sent[0].body).toContain('GET /v1/clients\n');
    expect(sent[0].body).not.toContain('ana');
  });

  it('el reloj se da por parado a los 25 minutos sin latir', () => {
    const t0 = Date.now();
    expect(alerts.clockOk(t0 + 20 * MIN)).toBe(true); // margen tras arrancar
    expect(alerts.clockOk(t0 + 26 * MIN)).toBe(false);
    alerts.clockBeat(t0 + 26 * MIN);
    expect(alerts.clockOk(t0 + 40 * MIN)).toBe(true);
    process.env.DISABLE_CRON = 'true';
    expect(alerts.clockOk(t0 + 500 * MIN)).toBe(true);
  });
});

describe('utilidades de los avisos', () => {
  it('alertRecipients ignora huecos y valores que no son correos', () => {
    expect(alertRecipients(' a@x.com ,, nada ,b@y.com')).toEqual(['a@x.com', 'b@y.com']);
    expect(alertRecipients(undefined)).toEqual([]);
  });
  it('errorLine se queda con la primera línea, acotada', () => {
    expect(errorLine(new TypeError('no se pudo\n  at volcado con datos'))).toBe('TypeError: no se pudo');
    expect(errorLine(new Error('x'.repeat(500))).length).toBe(200);
    expect(errorLine('texto')).toBe('Error: texto');
  });
  it('failureCause no arrastra el texto del proveedor', () => {
    expect(failureCause("Twilio 400: The 'To' number +13055550100 is not valid")).toBe('Twilio 400');
    expect(failureCause(undefined)).toBe('Error desconocido');
  });
  it('sendingOk: fallan los envíos con tres o más fallos que igualan a los enviados', () => {
    expect(sendingOk(2, 0)).toBe(true);
    expect(sendingOk(3, 0)).toBe(false);
    expect(sendingOk(3, 3)).toBe(false);
    expect(sendingOk(3, 40)).toBe(true);
  });
});
