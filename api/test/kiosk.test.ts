import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Api, type Session, startApi } from './setup/api.js';

let api: Api;
let reception: Session;
/** Estado de las rutas antes de que exista ningún dispositivo autorizado. */
let bootstrapStatus: number[] = [];
let n = 0;
/** Teléfono distinto en cada llamada (10 dígitos, se guarda con el 1 delante). */
const phone = () => `786555${String(1000 + n++)}`;

beforeAll(async () => {
  api = await startApi();
  bootstrapStatus = [
    (await api.anon('get', '/kiosk/config')).status,
    (await api.anon('post', '/kiosk/registrations').send({ firstName: 'A', lastName: 'B', phone: phone() })).status,
  ];
  reception = await api.as('reception');
});
afterAll(() => api.close());

type Body = Record<string, unknown>;
const body = {
  firstName: 'María',
  lastName: 'González',
  phone: '(305) 555-0101',
  email: 'maria@example.com',
  birthDate: '1985-04-12',
  smsConsent: true,
};
const register = (data: Body, lang?: string) => {
  const t = api.kiosk('post', '/kiosk/registrations');
  if (lang) void t.set('accept-language', lang);
  return t.send(data);
};
const ok = async (data: Body, lang?: string) => {
  const res = await register(data, lang);
  expect(res.status).toBe(201);
  expect(res.body).toEqual({ ok: true });
  return res;
};
const lastRegistration = () => api.prisma.selfRegistration.findFirstOrThrow({ orderBy: { createdAt: 'desc' } });
const clientsNamed = (searchKey: string) =>
  api.prisma.client.findMany({ where: { searchKey, deletedAt: null }, orderBy: { createdAt: 'asc' } });

describe('configuración del quiosco', () => {
  it('config da el nombre, los textos y las opciones sin datos de clientes', async () => {
    const res = await api.kiosk('get', '/kiosk/config').expect(200);
    expect(Object.keys(res.body).sort()).toEqual(['consent', 'shop', 'sources']);
    expect(res.body.shop).toBe('Mi Óptica');
    expect(res.body.consent.sms).toMatch(/^Acepto recibir mensajes de texto de Mi Óptica/);
    expect(res.body.consent.email).toMatch(/^Acepto recibir correos de Mi Óptica/);
    expect(res.body.sources).toHaveLength(5);
    const en = await api.kiosk('get', '/kiosk/config').set('accept-language', 'en').expect(200);
    expect(en.body.consent.sms).toMatch(/^I agree to receive text messages/);
  });

  it('sin dispositivo autorizado no hay config ni registro', async () => {
    // Instalación nueva (sin ningún dispositivo autorizado): también se rechaza.
    expect(bootstrapStatus).toEqual([403, 403]);
    for (const t of [
      api.anon('get', '/kiosk/config'),
      api.kiosk('get', '/kiosk/config', 'inventado'),
      api.anon('post', '/kiosk/registrations').send(body),
      api.kiosk('post', '/kiosk/registrations', 'inventado').send(body),
    ]) {
      const res = await t.expect(403);
      expect(res.body).toMatchObject({ code: 'device_not_trusted' });
    }
    expect(await api.prisma.client.count()).toBe(0);
  });

  it('las opciones de «cómo nos conoció» se cambian en Ajustes', async () => {
    const owner = await api.as('owner');
    const defaults = (await api.kiosk('get', '/kiosk/config').expect(200)).body.sources;
    await owner.put('/settings', { kiosk: { sources: ['Vecina'] } }).expect(200);
    expect((await api.kiosk('get', '/kiosk/config').expect(200)).body.sources).toEqual(['Vecina']);
    await owner.put('/settings', { kiosk: { sources: [5] } }).expect(400);
    await owner.put('/settings', { kiosk: { sources: ['Vecina'], otra: 1 } }).expect(400);
    await owner.put('/settings', { kiosk: { sources: defaults } }).expect(200);
  });
});

describe('alta desde el quiosco', () => {
  it('un cliente nuevo crea su ficha sin confirmar', async () => {
    await ok(body);
    const [c] = await clientsNamed('maria gonzalez');
    expect(c).toMatchObject({
      firstName: 'María', lastName: 'González', phone: '13055550101', email: 'maria@example.com',
      contactPref: 'sms', smsConsentSource: 'kiosk', emailConsentAt: null, confirmedAt: null, sellerId: null,
    });
    expect(c.smsConsentText).toMatch(/^Acepto recibir mensajes de texto de Mi Óptica/);
    expect(c.smsConsentAt).not.toBeNull();
    expect(c.selfRegisteredAt).not.toBeNull();
    expect(c.birthDate?.toISOString().slice(0, 10)).toBe('1985-04-12');
    const reg = await lastRegistration();
    const device = await api.prisma.device.findFirstOrThrow();
    expect(reg).toMatchObject({ clientId: c.id, outcome: 'created', needsReview: false, deviceId: device.id, lang: 'es', pending: {} });
    const log = await api.prisma.auditLog.findFirstOrThrow({ where: { entityId: c.id, action: 'create' } });
    expect(log).toMatchObject({ actorId: null, changes: { via: 'kiosk', deviceId: device.id, smsConsent: true, emailConsent: false } });
  });

  it('el texto de consentimiento se guarda en el idioma del cliente', async () => {
    await ok({ firstName: 'John', lastName: 'Smith', phone: phone(), smsConsent: true }, 'en');
    const [c] = await clientsNamed('john smith');
    expect(c.smsConsentText).toMatch(/^I agree/);
    expect((await lastRegistration()).lang).toBe('en');
  });

  it('sin teléfono, el aviso preferido es el correo', async () => {
    await ok({ firstName: 'Solo', lastName: 'Correo', email: 'solo@example.com', emailConsent: true, source: ' Google ' });
    const [c] = await clientsNamed('solo correo');
    expect(c).toMatchObject({ contactPref: 'email', phone: null, emailConsentSource: 'kiosk', smsConsentAt: null, source: 'Google' });
  });

  it('la misma persona no crea otra ficha', async () => {
    await ok(body);
    await ok({ firstName: 'maria', lastName: ' gonzalez ', phone: '+1 305 555 0101' });
    expect(await clientsNamed('maria gonzalez')).toHaveLength(1);
    expect(await lastRegistration()).toMatchObject({ outcome: 'matched', needsReview: false, pending: {} });
  });

  it('rellena los datos que la ficha no tenía', async () => {
    const tel = phone();
    const made = (await reception.post('/clients', { firstName: 'Rosa', lastName: 'Relleno', phone: tel }).expect(201)).body;
    await ok({ firstName: 'Rosa', lastName: 'Relleno', phone: tel, email: 'rosa@example.com', birthDate: '1970-01-02', emailConsent: true });
    const c = await api.prisma.client.findUniqueOrThrow({ where: { id: made.id } });
    expect(c).toMatchObject({ email: 'rosa@example.com', emailConsentSource: 'kiosk', selfRegisteredAt: null });
    expect(c.birthDate?.toISOString().slice(0, 10)).toBe('1970-01-02');
    expect(await lastRegistration()).toMatchObject({ clientId: made.id, outcome: 'matched', needsReview: false });
    const log = await api.prisma.auditLog.findFirstOrThrow({ where: { entityId: made.id, action: 'update' } });
    expect(log).toMatchObject({ actorId: null, changes: { via: 'kiosk', email: { from: null, to: 'rosa@example.com' } } });
  });

  it('un teléfono distinto queda pendiente con su consentimiento', async () => {
    const a = phone();
    const b = phone();
    const made = (await reception.post('/clients', { firstName: 'Pedro', lastName: 'Pendiente', phone: a, email: 'pedro@example.com' }).expect(201)).body;
    await ok({ firstName: 'Pedro', lastName: 'Pendiente', phone: b, email: 'pedro@example.com', smsConsent: true });
    const c = await api.prisma.client.findUniqueOrThrow({ where: { id: made.id } });
    expect(c).toMatchObject({ phone: `1${a}`, smsConsentAt: null });
    const reg = await lastRegistration();
    expect(reg).toMatchObject({ clientId: made.id, outcome: 'matched', needsReview: true });
    expect(reg.pending).toEqual({
      phone: `1${b}`,
      smsConsent: { at: expect.any(String), text: expect.stringMatching(/^Acepto recibir mensajes de texto/) },
    });
    // Nada cambió en la ficha: sin auditoría de edición.
    expect(await api.prisma.auditLog.count({ where: { entityId: made.id, action: 'update' } })).toBe(0);
  });

  it('un teléfono distinto lleva su consentimiento aunque la ficha ya tuviera uno', async () => {
    const a = phone();
    const b = phone();
    const made = (await reception.post('/clients', { firstName: 'Teo', lastName: 'Traslado', phone: a, email: 'teo@example.com', smsConsent: true }).expect(201)).body;
    const before = await api.prisma.client.findUniqueOrThrow({ where: { id: made.id } });
    await ok({ firstName: 'Teo', lastName: 'Traslado', phone: b, email: 'teo@example.com', smsConsent: true });
    const c = await api.prisma.client.findUniqueOrThrow({ where: { id: made.id } });
    expect(c).toMatchObject({ phone: `1${a}`, smsConsentAt: before.smsConsentAt, smsConsentSource: 'checkin' });
    const reg = await lastRegistration();
    expect(reg).toMatchObject({ clientId: made.id, outcome: 'matched', needsReview: true });
    expect(reg.pending).toEqual({
      phone: `1${b}`,
      smsConsent: { at: expect.any(String), text: expect.stringMatching(/^Acepto recibir mensajes de texto/) },
    });
  });

  it('dejar una casilla sin marcar no retira el consentimiento', async () => {
    const tel = phone();
    const made = (await reception.post('/clients', { firstName: 'Clara', lastName: 'Casilla', phone: tel, smsConsent: true }).expect(201)).body;
    const before = await api.prisma.client.findUniqueOrThrow({ where: { id: made.id } });
    await ok({ firstName: 'Clara', lastName: 'Casilla', phone: tel, smsConsent: false });
    const after = await api.prisma.client.findUniqueOrThrow({ where: { id: made.id } });
    expect(after.smsConsentAt).toEqual(before.smsConsentAt);
    expect(after.smsConsentSource).toBe('checkin');
  });

  it('no revierte una baja', async () => {
    const tel = phone();
    const made = (await reception.post('/clients', { firstName: 'Bea', lastName: 'Baja', phone: tel }).expect(201)).body;
    const at = new Date('2026-01-01T12:00:00Z');
    await api.prisma.client.update({ where: { id: made.id }, data: { unsubscribedAt: at } });
    await ok({ firstName: 'Bea', lastName: 'Baja', phone: tel, smsConsent: true });
    const c = await api.prisma.client.findUniqueOrThrow({ where: { id: made.id } });
    expect(c).toMatchObject({ unsubscribedAt: at, smsConsentAt: null });
    const reg = await lastRegistration();
    expect(reg).toMatchObject({ outcome: 'matched', needsReview: true });
    expect((reg.pending as Body).resubscribe).toBe(true);
  });

  it('un teléfono dado de baja no recibe consentimiento aunque sea otra persona', async () => {
    const tel = phone();
    const ana = (await reception.post('/clients', { firstName: 'Ana', lastName: 'Ruiz', phone: tel }).expect(201)).body;
    await api.prisma.client.update({ where: { id: ana.id }, data: { unsubscribedAt: new Date() } });
    await ok({ firstName: 'Luis', lastName: 'Ruiz', phone: tel, smsConsent: true });
    const [luis] = await clientsNamed('luis ruiz');
    expect(luis.smsConsentAt).toBeNull();
    const reg = await lastRegistration();
    expect(reg).toMatchObject({ clientId: luis.id, needsReview: true });
    expect((reg.pending as Body).resubscribe).toBe(true);
  });

  it('un correo dado de baja tampoco recibe consentimiento', async () => {
    const made = (await reception.post('/clients', { firstName: 'Eva', lastName: 'Correo', email: 'eva@example.com' }).expect(201)).body;
    await api.prisma.client.update({ where: { id: made.id }, data: { unsubscribedAt: new Date() } });
    await ok({ firstName: 'Otro', lastName: 'Correo', email: 'eva@example.com', emailConsent: true });
    const [otro] = await clientsNamed('otro correo');
    expect(otro.emailConsentAt).toBeNull();
    expect((await lastRegistration()).pending).toEqual({ resubscribe: true });
  });

  it('mismo teléfono y otro nombre crea ficha con aviso de duplicado', async () => {
    const tel = phone();
    await ok({ firstName: 'Primera', lastName: 'Persona', phone: tel });
    const [first] = await clientsNamed('primera persona');
    await ok({ firstName: 'Segunda', lastName: 'Persona', phone: tel });
    const [second] = await clientsNamed('segunda persona');
    expect(await api.prisma.client.count({ where: { phone: `1${tel}` } })).toBe(2);
    expect(await lastRegistration()).toMatchObject({
      clientId: second.id, outcome: 'possible_duplicate', duplicateOfId: first.id, needsReview: true,
    });
  });

  it('la respuesta es idéntica en los tres casos', async () => {
    const tel = phone();
    const data = { firstName: 'Igual', lastName: 'Respuesta', phone: tel };
    const created = await register(data);
    const matched = await register(data);
    const duplicate = await register({ ...data, firstName: 'Distinta' });
    const outcomes = await api.prisma.selfRegistration.findMany({ orderBy: { createdAt: 'desc' }, take: 3 });
    expect(outcomes.map((r) => r.outcome).reverse()).toEqual(['created', 'matched', 'possible_duplicate']);
    for (const res of [matched, duplicate]) {
      expect(res.status).toBe(created.status);
      expect(res.body).toEqual(created.body);
    }
    expect(created.body).toEqual({ ok: true });
  });

  it('valida lo que escribe el cliente', async () => {
    const count = await api.prisma.client.count();
    const none = await register({ firstName: 'Sin', lastName: 'Contacto' }).expect(400);
    expect(none.body.message).toBe('Escriba un teléfono o un correo');
    const short = await register({ firstName: 'Corto', lastName: 'Tel', phone: '555-0101' }).expect(400);
    expect(short.body.message).toBe('Teléfono no válido');
    const sms = await register({ firstName: 'Sin', lastName: 'Tel', email: 'x@example.com', smsConsent: true }).expect(400);
    expect(sms.body.message).toBe('Falta el dato para ese aviso');
    const en = await register({ firstName: 'Sin', lastName: 'Correo', phone: phone(), emailConsent: true }, 'en').expect(400);
    expect(en.body.message).toBe('That notice needs the matching contact detail');
    await register({ firstName: 'Sin apellido', phone: phone() }).expect(400);
    const first = await register({ firstName: '   ', lastName: 'Blanco', phone: phone() }).expect(400);
    expect(first.body.message).toBe('Escriba su nombre');
    const last = await register({ firstName: 'Blanco', lastName: ' \t ', phone: phone() }).expect(400);
    expect(last.body.message).toBe('Escriba sus apellidos');
    const lastEn = await register({ firstName: 'Blanco', lastName: '  ', phone: phone() }, 'en').expect(400);
    expect(lastEn.body.message).toBe('Enter your last name');
    await register({ firstName: 'Mal', lastName: 'Fecha', phone: phone(), birthDate: '12/04/1985' }).expect(400);
    expect(await api.prisma.client.count()).toBe(count);
  });

  it('dos envíos a la vez dejan una sola ficha', async () => {
    const data = { firstName: 'Doble', lastName: 'Toque', phone: phone(), smsConsent: true };
    const [a, b] = await Promise.all([register(data), register(data)]);
    expect([a.status, b.status]).toEqual([201, 201]);
    const clients = await clientsNamed('doble toque');
    expect(clients).toHaveLength(1);
    const regs = await api.prisma.selfRegistration.findMany({ where: { clientId: clients[0].id } });
    expect(regs.map((r) => r.outcome).sort()).toEqual(['created', 'matched']);
  });

  it('corta tras 30 registros en 10 minutos', async () => {
    const device = await api.prisma.device.findFirstOrThrow();
    const c = await api.prisma.client.create({ data: { firstName: 'Límite', lastName: 'Prueba', searchKey: 'limite prueba' } });
    await api.prisma.selfRegistration.createMany({
      data: Array.from({ length: 30 }, () => ({ clientId: c.id, deviceId: device.id, outcome: 'created' as const })),
    });
    const count = await api.prisma.client.count();
    const res = await register({ firstName: 'Uno', lastName: 'Más', phone: phone() }).expect(429);
    expect(res.body.message).toBe('Demasiados registros seguidos. Avise al personal.');
    const en = await register({ firstName: 'Uno', lastName: 'Más', phone: phone() }, 'en').expect(429);
    expect(en.body.message).toBe('Too many sign-ups in a row. Please ask the staff.');
    expect(await api.prisma.client.count()).toBe(count);
    // Los registros de hace más de 10 minutos no cuentan.
    await api.prisma.selfRegistration.updateMany({
      where: { deviceId: device.id },
      data: { createdAt: new Date(Date.now() - 11 * 60_000) },
    });
    await ok({ firstName: 'Uno', lastName: 'Más', phone: phone() });
  });
});
