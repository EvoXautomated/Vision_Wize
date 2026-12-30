import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditService } from '../src/audit/audit.service.js';
import { type Api, type Session, startApi } from './setup/api.js';

let api: Api;
let reception: Session;
/** Estado de las rutas antes de que exista ningún dispositivo autorizado. */
let bootstrapStatus: number[] = [];
let n = 0;
/** Textos de consentimiento que muestra el quiosco, por idioma. */
const texts: Record<string, { sms: string; smsPromo: string; email: string }> = {};
/** Teléfono distinto en cada llamada (10 dígitos, se guarda con el 1 delante). */
const phone = () => `786555${String(1000 + n++)}`;

beforeAll(async () => {
  api = await startApi();
  bootstrapStatus = [
    (await api.anon('get', '/kiosk/config')).status,
    (await api.anon('post', '/kiosk/registrations').send({ firstName: 'A', lastName: 'B', phone: phone() })).status,
  ];
  reception = await api.as('reception');
  for (const lang of ['es', 'en']) {
    texts[lang] = (await api.kiosk('get', '/kiosk/config').set('accept-language', lang).expect(200)).body.consent;
  }
});
afterAll(() => api.close());
// El límite de envíos (30 por dispositivo cada 10 minutos) se cuenta sobre los
// registros del dispositivo: cada prueba empieza con el cupo entero.
beforeEach(async () => {
  await api.prisma.selfRegistration.updateMany({ where: { deviceId: { not: null } }, data: { deviceId: null } });
});

type Body = Record<string, unknown>;
const body = {
  firstName: 'María',
  lastName: 'González',
  phone: '(305) 555-0101',
  email: 'maria@example.com',
  birthDate: '1985-04-12',
  smsConsent: true,
};
/** Envío del quiosco; cada casilla marcada lleva el texto que mostró la pantalla, salvo que la prueba ponga otro. */
const register = (data: Body, lang?: string) => {
  const t = api.kiosk('post', '/kiosk/registrations');
  if (lang) void t.set('accept-language', lang);
  const shown = texts[lang ?? 'es'];
  return t.send({
    ...(data.smsConsent ? { smsConsentText: shown.sms } : {}),
    ...(data.smsPromoConsent ? { smsPromoConsentText: shown.smsPromo } : {}),
    ...(data.emailConsent ? { emailConsentText: shown.email } : {}),
    ...data,
  });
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
    expect(Object.keys(res.body).sort()).toEqual(['consent', 'legal', 'shop', 'sources']);
    expect(res.body.shop).toBe('Mi Óptica');
    expect(res.body.legal).toEqual({ privacyUrl: '', termsUrl: '' });
    // Tres permisos, cada uno con su texto: avisos de la óptica, promociones y correos.
    expect(Object.keys(res.body.consent).sort()).toEqual(['email', 'sms', 'smsPromo']);
    expect(res.body.consent.sms).toMatch(/^Acepto recibir mensajes de texto de Visionwize Optical sobre mis citas/);
    expect(res.body.consent.smsPromo).toMatch(/^Acepto recibir mensajes de texto de Visionwize Optical con promociones/);
    expect(res.body.consent.email).toMatch(/^Acepto recibir correos de Visionwize Optical/);
    // Twilio pide que cada texto de SMS diga cómo pedir ayuda y cómo darse de baja.
    for (const kind of ['sms', 'smsPromo']) {
      expect(res.body.consent[kind]).toMatch(/HELP para recibir ayuda/);
      expect(res.body.consent[kind]).toMatch(/STOP para darse de baja/);
    }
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
    expect(c.smsConsentText).toMatch(/^Acepto recibir mensajes de texto de Visionwize Optical/);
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

  it('los avisos y las promociones por SMS se aceptan por separado', async () => {
    await ok({ firstName: 'Solo', lastName: 'Avisos', phone: phone(), smsConsent: true });
    const [notices] = await clientsNamed('solo avisos');
    expect(notices).toMatchObject({ smsConsentText: texts.es.sms, smsConsentSource: 'kiosk', smsPromoConsentAt: null, smsPromoConsentText: null });
    await ok({ firstName: 'Solo', lastName: 'Promos', phone: phone(), smsPromoConsent: true }, 'en');
    const [promos] = await clientsNamed('solo promos');
    expect(promos).toMatchObject({ smsConsentAt: null, smsPromoConsentText: texts.en.smsPromo, smsPromoConsentSource: 'kiosk' });
    expect(promos.smsPromoConsentAt).toBeInstanceOf(Date);
    // Sin teléfono no hay permiso de promociones; y su texto también tiene que ser el vigente.
    await register({ firstName: 'Sin', lastName: 'Número', smsPromoConsent: true }).expect(400);
    const stale = await register({ firstName: 'Promo', lastName: 'Vieja', phone: phone(), smsPromoConsent: true, smsPromoConsentText: texts.es.sms }).expect(409);
    expect(stale.body.code).toBe('consent_changed');
  });

  it('la ficha queda con el idioma en que se registró el cliente', async () => {
    await ok({ firstName: 'Idioma', lastName: 'Ingles', phone: phone() }, 'en');
    await ok({ firstName: 'Idioma', lastName: 'Espanol', phone: phone() });
    expect((await clientsNamed('idioma ingles'))[0].lang).toBe('en');
    expect((await clientsNamed('idioma espanol'))[0].lang).toBe('es');
  });

  it('un teléfono distinto lleva también el permiso de promociones, que se guarda al aplicar', async () => {
    const first = phone();
    await ok({ firstName: 'Cambia', lastName: 'Promos', phone: first, email: 'cambia.promos@example.com' });
    const next = phone();
    await ok({ firstName: 'Cambia', lastName: 'Promos', phone: next, email: 'cambia.promos@example.com', smsPromoConsent: true });
    const [c] = await clientsNamed('cambia promos');
    expect(c).toMatchObject({ smsPromoConsentAt: null });
    const reg = await lastRegistration();
    expect(reg.pending).toMatchObject({ smsPromoConsent: { text: texts.es.smsPromo } });
    await reception.post(`/self-registrations/${reg.id}/apply`).expect(204);
    const [applied] = await clientsNamed('cambia promos');
    expect(applied).toMatchObject({ smsConsentAt: null, smsPromoConsentText: texts.es.smsPromo, smsPromoConsentSource: 'kiosk' });
    expect(applied.smsPromoConsentAt).toBeInstanceOf(Date);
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
    // En la línea de tiempo dice que vino del autorregistro, sin las claves internas.
    const titles = (await reception.get(`/clients/${made.id}/timeline`).expect(200)).body.map((i: { title: string }) => i.title);
    const fill = titles.find((t: string) => t.startsWith('Autorregistro: '));
    expect(fill).toBe('Autorregistro: cambió correo, cumpleaños, consentimiento de correo');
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
    for (const birthDate of ['1985-13-01', '1985-02-30', '1985-00-10']) {
      const bad = await register({ firstName: 'Mal', lastName: 'Fecha', phone: phone(), birthDate }).expect(400);
      expect(bad.body.message).toBe('Fecha con formato aaaa-mm-dd');
    }
    expect(await api.prisma.client.count()).toBe(count);
  });

  it('guarda el texto de consentimiento que se mostró, si es el vigente', async () => {
    await ok({ firstName: 'Texto', lastName: 'Vigente', phone: phone(), email: 'vigente@example.com', smsConsent: true, emailConsent: true }, 'en');
    const [c] = await clientsNamed('texto vigente');
    expect(c).toMatchObject({ smsConsentText: texts.en.sms, emailConsentText: texts.en.email });
  });

  it('si el texto mostrado ya no es el vigente, da 409 y no guarda nada', async () => {
    const count = await api.prisma.client.count();
    const regs = await api.prisma.selfRegistration.count();
    const stale = await register({ firstName: 'Texto', lastName: 'Viejo', phone: phone(), smsConsent: true, smsConsentText: 'Acepto lo que sea' }).expect(409);
    expect(stale.body).toMatchObject({ message: 'El texto del consentimiento cambió. Revíselo y vuelva a aceptar.', code: 'consent_changed' });
    // El texto de otro idioma tampoco vale.
    await register({ firstName: 'Texto', lastName: 'Viejo', email: 'viejo@example.com', emailConsent: true, emailConsentText: texts.en.email }).expect(409);
    // Una casilla marcada sin su texto tampoco.
    const none = { firstName: 'Texto', lastName: 'Viejo', phone: phone(), smsConsent: true };
    await api.kiosk('post', '/kiosk/registrations').send(none).expect(409);
    const en = await register({ ...none, smsConsentText: texts.es.sms }, 'en').expect(409);
    expect(en.body.message).toBe('The consent text changed. Please review it and agree again.');
    expect(await api.prisma.client.count()).toBe(count);
    expect(await api.prisma.selfRegistration.count()).toBe(regs);
    // Sin casilla marcada, el texto no se mira y nunca se guarda uno que la API no generó.
    await ok({ firstName: 'Texto', lastName: 'Ignorado', phone: phone(), smsConsent: false, smsConsentText: 'Inventado' });
    const [c] = await clientsNamed('texto ignorado');
    expect(c).toMatchObject({ smsConsentAt: null, smsConsentText: null });
  });

  it('valida el largo y los caracteres del teléfono', async () => {
    const bad = await register({ firstName: 'Tel', lastName: 'Letras', phone: '305abc5550101' }).expect(400);
    expect(bad.body.message).toBe('Teléfono no válido');
    await register({ firstName: 'x'.repeat(81), lastName: 'Largo', phone: phone() }).expect(400);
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

describe('el equipo y los registros', () => {
  let ana: Session, luz: Session, doctor: Session;
  beforeAll(async () => {
    ana = await api.as('ana');
    luz = await api.as('luz');
    doctor = await api.as('doctor');
  });

  type Reg = { id: string; outcome: string; needsReview: boolean; client: { id: string; fullName: string }; duplicateOf: unknown };
  const ficha = async (id: string, who: Session = reception) => (await who.get(`/clients/${id}`).expect(200)).body;
  const reg = (id: string) => api.prisma.selfRegistration.findUniqueOrThrow({ where: { id } });
  const titles = async (id: string) =>
    (await reception.get(`/clients/${id}/timeline`).expect(200)).body.map((i: { title: string }) => i.title);
  /** Ficha creada por recepción y el aviso de un cambio de teléfono pendiente sobre ella. */
  const pendingPhone = async (name: string, extra: Body = {}, kiosk: Body = {}) => {
    const [firstName, lastName] = name.split(' ');
    const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`;
    const a = phone();
    const b = phone();
    const made = (await reception.post('/clients', { firstName, lastName, phone: a, email, ...extra }).expect(201)).body;
    await ok({ firstName, lastName, phone: b, email, ...kiosk });
    const r = await lastRegistration();
    expect(r).toMatchObject({ clientId: made.id, outcome: 'matched', needsReview: true });
    return { made, a, b, reg: r };
  };
  /** Ficha antigua y una nueva del quiosco con el mismo teléfono y otro nombre. */
  const duplicatePair = async (lastName: string) => {
    const tel = phone();
    const old = (await reception.post('/clients', { firstName: 'Antigua', lastName, phone: tel }).expect(201)).body;
    await ok({ firstName: 'Nueva', lastName, phone: tel });
    const r = await lastRegistration();
    expect(r).toMatchObject({ outcome: 'possible_duplicate', duplicateOfId: old.id, needsReview: true });
    return { old, fresh: { id: r.clientId }, reg: r };
  };

  it('Hoy lista los registros del día con su caso', async () => {
    const tel = phone();
    await ok({ firstName: 'Hoy', lastName: 'Nueva', phone: tel });
    const [first] = await clientsNamed('hoy nueva');
    await ok({ firstName: 'Hoy', lastName: 'Duplicada', phone: tel });
    const [second] = await clientsNamed('hoy duplicada');
    const res = await reception.get('/today').expect(200);
    const ours = (res.body.registrations as Reg[]).filter((x) => [first.id, second.id].includes(x.client.id));
    expect(ours).toEqual([
      {
        id: expect.any(String), createdAt: expect.any(String), outcome: 'created', needsReview: false, pending: {},
        duplicateOf: null, client: { id: first.id, fullName: 'Hoy Nueva' },
      },
      {
        id: expect.any(String), createdAt: expect.any(String), outcome: 'possible_duplicate', needsReview: true, pending: {},
        duplicateOf: { id: first.id, fullName: 'Hoy Nueva' }, client: { id: second.id, fullName: 'Hoy Duplicada' },
      },
    ]);
  });

  it('la ficha dice que está sin confirmar hasta que el equipo la toca', async () => {
    await ok({ firstName: 'Sin', lastName: 'Confirmar', phone: phone() });
    const [c] = await clientsNamed('sin confirmar');
    expect((await ficha(c.id)).selfRegistered).toBe(true);
    await reception.patch(`/clients/${c.id}`, { address: 'Calle 1' }).expect(200);
    expect((await ficha(c.id)).selfRegistered).toBe(false);
    const log = await api.prisma.auditLog.findFirstOrThrow({ where: { entityId: c.id, action: 'update' } });
    expect(Object.keys(log.changes as Body)).toEqual(['address']);

    await ok({ firstName: 'Con', lastName: 'Visita', phone: phone() });
    const [v] = await clientsNamed('con visita');
    expect((await ficha(v.id)).selfRegistered).toBe(true);
    // La visita que abrió el quiosco no confirma la ficha; atenderla, sí.
    const visit = await api.prisma.visit.findFirstOrThrow({ where: { clientId: v.id } });
    await reception.post(`/visits/${visit.id}/status`, { status: 'exam' }).expect(201);
    expect((await ficha(v.id)).selfRegistered).toBe(false);
    // Una ficha hecha por el equipo nunca está «sin confirmar».
    const made = (await reception.post('/clients', { firstName: 'Del', lastName: 'Equipo', phone: phone() }).expect(201)).body;
    expect(made.selfRegistered).toBe(false);
  });

  it('aplicar los cambios cambia el teléfono y guarda el consentimiento con su fecha original', async () => {
    const { made, b, reg: r } = await pendingPhone('Aplica Cambio', {}, { smsConsent: true });
    const pending = r.pending as { smsConsent: { at: string; text: string } };
    expect((await ficha(made.id)).registration).toEqual({
      id: r.id, createdAt: r.createdAt.toISOString(), outcome: 'matched', needsReview: true,
      pending: { phone: `1${b}`, smsConsent: true }, duplicateOf: null,
    });
    await reception.post(`/self-registrations/${r.id}/apply`).expect(204);
    const after = await ficha(made.id);
    expect(after).toMatchObject({
      phone: `1${b}`, smsConsentSource: 'kiosk', smsConsentAt: pending.smsConsent.at, smsConsentText: pending.smsConsent.text,
      registration: null, selfRegistered: false,
    });
    expect(await reg(r.id)).toMatchObject({ needsReview: false, resolution: 'applied', resolvedById: api.ids.reception });
    expect((await reg(r.id)).resolvedAt).not.toBeNull();
    const log = await api.prisma.auditLog.findFirstOrThrow({ where: { entityId: made.id, action: 'registration' } });
    expect(log).toMatchObject({ actorId: api.ids.reception, changes: { resolution: 'applied', smsConsentSource: { from: null, to: 'kiosk' } } });
    expect(await titles(made.id)).toContain('Se aplicaron los cambios del autorregistro');
    // Ya está cerrado: otra vez no se puede.
    const again = await reception.post(`/self-registrations/${r.id}/apply`).expect(404);
    expect(again.body.message).toBe('Aviso no encontrado');
    await reception.post('/self-registrations/no-existe/apply').expect(404);
  });

  it('aplicar un teléfono que ya es de otro cliente da 409 y deja el aviso abierto', async () => {
    const { made, b, reg: r } = await pendingPhone('Quiere Numero');
    // Entretanto, el número pasa a ser de otro cliente.
    await reception.post('/clients', { firstName: 'Ocupa', lastName: 'Numero', phone: b, force: true }).expect(201);
    const res = await reception.post(`/self-registrations/${r.id}/apply`).expect(409);
    expect(res.body.message).toBe('Ese teléfono o correo ya es de otro cliente');
    expect(res.body.duplicates).toHaveLength(1);
    expect((await ficha(made.id)).registration).toMatchObject({ id: r.id, needsReview: true });
    await reception.post(`/self-registrations/${r.id}/apply`, { force: true }).expect(204);
    expect(await ficha(made.id)).toMatchObject({ phone: `1${b}`, registration: null });
    await reception.post(`/self-registrations/${r.id}/apply`, { force: 'sí' }).expect(400);
  });

  it('si el equipo ya puso el teléfono nuevo, aplicar guarda el consentimiento que viajaba con él', async () => {
    const { made, b, reg: r } = await pendingPhone('Ya Puesto', { smsConsent: true }, { smsConsent: true });
    const pending = r.pending as { smsConsent: { at: string; text: string } };
    await api.prisma.client.update({ where: { id: made.id }, data: { phone: `1${b}` } });
    await reception.post(`/self-registrations/${r.id}/apply`).expect(204);
    expect(await ficha(made.id)).toMatchObject({
      phone: `1${b}`, smsConsentSource: 'kiosk', smsConsentAt: pending.smsConsent.at, smsConsentText: pending.smsConsent.text,
    });
  });

  it('si el equipo ya puso el teléfono nuevo y no viajaba consentimiento, se retira el del anterior', async () => {
    const { made, b, reg: r } = await pendingPhone('Puesto Retirado', { smsConsent: true });
    await api.prisma.client.update({ where: { id: made.id }, data: { phone: `1${b}` } });
    await reception.post(`/self-registrations/${r.id}/apply`).expect(204);
    expect(await ficha(made.id)).toMatchObject({ phone: `1${b}`, smsConsentAt: null, smsConsentSource: null });
    // Pero si el equipo dio el consentimiento con el número nuevo ya puesto, se queda.
    const other = await pendingPhone('Puesto Conservado');
    await api.prisma.client.update({
      where: { id: other.made.id },
      data: { phone: `1${other.b}`, smsConsentAt: new Date(), smsConsentText: 'x', smsConsentSource: 'edit' },
    });
    await reception.post(`/self-registrations/${other.reg.id}/apply`).expect(204);
    expect(await ficha(other.made.id)).toMatchObject({ phone: `1${other.b}`, smsConsentSource: 'edit' });
  });

  it('si el aviso se resuelve a la vez que se aplica, el teléfono no cambia', async () => {
    const { made, a, reg: r } = await pendingPhone('Carrera Aviso', { smsConsent: true }, { smsConsent: true });
    const audit = api.app.get(AuditService);
    const log = audit.log.bind(audit);
    // Justo cuando la ficha se edita, otra persona descarta el aviso por su lado.
    const racing = async (...args: Parameters<AuditService['log']>) => {
      if (args[3] === 'update' && args[2] === made.id) {
        await api.prisma.selfRegistration.update({ where: { id: r.id }, data: { needsReview: false, resolution: 'dismissed' } });
      }
      return log(...args);
    };
    const spy = vi.spyOn(audit, 'log').mockImplementation(racing as unknown as AuditService['log']);
    try {
      await reception.post(`/self-registrations/${r.id}/apply`).expect(404);
    } finally {
      spy.mockRestore();
    }
    const after = await api.prisma.client.findUniqueOrThrow({ where: { id: made.id } });
    expect(after).toMatchObject({ phone: `1${a}`, smsConsentSource: 'checkin' });
    expect(await api.prisma.auditLog.count({ where: { entityId: made.id, action: { in: ['update', 'registration'] } } })).toBe(0);
  });

  it('aplicar un teléfono nuevo sin consentimiento retira el que había para el anterior', async () => {
    const { made, b, reg: r } = await pendingPhone('Retira Consentimiento', { smsConsent: true, emailConsent: true });
    expect(r.pending).toEqual({ phone: `1${b}` });
    await reception.post(`/self-registrations/${r.id}/apply`).expect(204);
    const after = await ficha(made.id);
    expect(after).toMatchObject({ phone: `1${b}`, smsConsentAt: null, smsConsentText: null, smsConsentSource: null, emailConsentSource: 'checkin' });
    const log = await api.prisma.auditLog.findFirstOrThrow({ where: { entityId: made.id, action: 'registration' } });
    expect(log.changes).toMatchObject({ resolution: 'applied', smsConsentAt: { to: null } });
  });

  it('descartar pierde el consentimiento que viajaba con el cambio', async () => {
    const { made, a, reg: r } = await pendingPhone('Descarta Consentimiento', {}, { smsConsent: true });
    await reception.post(`/self-registrations/${r.id}/dismiss`).expect(204);
    expect(await ficha(made.id)).toMatchObject({ phone: `1${a}`, smsConsentAt: null, registration: null });
  });

  it('registrarse deja al cliente en recepción, sin confirmar la ficha', async () => {
    await ok({ firstName: 'Entra', lastName: 'Sola', phone: phone() });
    const [c] = await clientsNamed('entra sola');
    const board = (await reception.get('/today').expect(200)).body.visits as { status: string; seller: unknown; client: { id: string } }[];
    expect(board.filter((v) => v.client.id === c.id)).toMatchObject([{ status: 'reception', seller: null }]);
    expect(await ficha(c.id)).toMatchObject({ selfRegistered: true, firstVisitAt: expect.any(String) });
    expect(await titles(c.id)).toContain('Llegó a la tienda');
    // Ya está en curso: el equipo no abre otra.
    await reception.post('/visits', { clientId: c.id }).expect(400);
  });

  it('quien ya era cliente también entra en recepción, con su vendedora', async () => {
    const tel = phone();
    const made = (await reception.post('/clients', { firstName: 'Vuelve', lastName: 'Hoy', phone: tel, sellerId: api.ids.luz }).expect(201)).body;
    await ok({ firstName: 'Vuelve', lastName: 'Hoy', phone: tel });
    const visits = await api.prisma.visit.findMany({ where: { clientId: made.id } });
    expect(visits).toMatchObject([{ status: 'reception', sellerId: api.ids.luz }]);
    // Registrarse otra vez con la visita en curso no abre una segunda.
    await ok({ firstName: 'Vuelve', lastName: 'Hoy', phone: tel });
    expect(await api.prisma.visit.count({ where: { clientId: made.id } })).toBe(1);
  });

  it('un posible duplicado entra en recepción con la ficha nueva', async () => {
    const { old, fresh } = await duplicatePair('Recepción');
    expect(await api.prisma.visit.count({ where: { clientId: fresh.id, status: 'reception' } })).toBe(1);
    expect(await api.prisma.visit.count({ where: { clientId: old.id } })).toBe(0);
  });

  it('cuando ana atiende la visita de un autorregistrado sin vendedora, la ficha pasa a ser suya', async () => {
    await ok({ firstName: 'Para', lastName: 'Ana', phone: phone() });
    const [c] = await clientsNamed('para ana');
    await luz.get(`/clients/${c.id}`).expect(200);
    const opened = await api.prisma.visit.findFirstOrThrow({ where: { clientId: c.id } });
    const visit = (await ana.post(`/visits/${opened.id}/status`, { status: 'sale' }).expect(201)).body;
    expect(visit.seller.id).toBe(api.ids.ana);
    expect(await ficha(c.id, ana)).toMatchObject({ seller: { id: api.ids.ana }, selfRegistered: false });
    await luz.get(`/clients/${c.id}`).expect(404);
    // Asignar la vendedora en la visita hace lo mismo.
    await ok({ firstName: 'Para', lastName: 'Luz', phone: phone() });
    const [d] = await clientsNamed('para luz');
    const other = await api.prisma.visit.findFirstOrThrow({ where: { clientId: d.id } });
    await reception.patch(`/visits/${other.id}`, { sellerId: api.ids.luz }).expect(200);
    expect((await ficha(d.id)).seller.id).toBe(api.ids.luz);
    await ana.get(`/clients/${d.id}`).expect(404);
    // Una ficha del equipo sin vendedora también pasa a ser de la de su visita.
    const made = (await reception.post('/clients', { firstName: 'Sin', lastName: 'Dueña', phone: phone() }).expect(201)).body;
    await reception.post('/visits', { clientId: made.id, sellerId: api.ids.luz }).expect(201);
    expect((await ficha(made.id)).seller.id).toBe(api.ids.luz);
  });

  it('descartar cierra el aviso sin tocar la ficha', async () => {
    const { made, a, reg: r } = await pendingPhone('Descarta Aviso');
    await doctor.post(`/self-registrations/${r.id}/dismiss`).expect(403);
    await reception.post(`/self-registrations/${r.id}/distinct`).expect(400);
    await reception.post(`/self-registrations/${r.id}/dismiss`).expect(204);
    expect(await ficha(made.id)).toMatchObject({ phone: `1${a}`, registration: null });
    expect(await reg(r.id)).toMatchObject({ needsReview: false, resolution: 'dismissed', resolvedById: api.ids.reception });
    expect(await titles(made.id)).toContain('Se descartaron los cambios del autorregistro');
  });

  it('son personas distintas cierra el aviso de duplicado', async () => {
    const { fresh, old, reg: r } = await duplicatePair('Distinta');
    expect((await ficha(fresh.id)).registration).toMatchObject({
      outcome: 'possible_duplicate', duplicateOf: { id: old.id, fullName: 'Antigua Distinta' },
    });
    const bad = await reception.post(`/self-registrations/${r.id}/dismiss`).expect(400);
    expect(bad.body.message).toBe('Este aviso no admite esa acción');
    const en = await reception.post(`/self-registrations/${r.id}/apply`).set('accept-language', 'en').expect(400);
    expect(en.body.message).toBe('This notice doesn’t allow that action');
    await reception.post(`/self-registrations/${r.id}/distinct`).expect(204);
    expect(await reg(r.id)).toMatchObject({ needsReview: false, resolution: 'distinct' });
    expect((await ficha(fresh.id)).registration).toBeNull();
    expect(await titles(fresh.id)).toContain('Se marcó como persona distinta');
  });

  it('unir las fichas cierra el aviso y mueve los registros', async () => {
    const { fresh, old, reg: r } = await duplicatePair('Unida');
    await doctor.post(`/clients/${old.id}/merge`, { sourceId: fresh.id }).expect(403);
    await reception.post(`/clients/${old.id}/merge`, { sourceId: fresh.id }).expect(201);
    const regs = await api.prisma.selfRegistration.findMany({ where: { clientId: old.id } });
    expect(regs.map((x) => x.id)).toEqual([r.id]);
    expect(regs[0]).toMatchObject({ needsReview: false, resolution: 'merged', resolvedById: api.ids.reception });
    expect(await api.prisma.selfRegistration.count({ where: { clientId: fresh.id } })).toBe(0);
    const after = await ficha(old.id);
    expect(after).toMatchObject({ registration: null, selfRegistered: false });
  });

  it('unir dos fichas que estaban en recepción deja una sola visita en curso, la de la ficha que queda', async () => {
    const { fresh, old } = await duplicatePair('Dosvisitas');
    const mine = (await reception.post('/visits', { clientId: old.id, notes: 'Trae la receta' }).expect(201)).body;
    const theirs = await api.prisma.visit.findFirstOrThrow({ where: { clientId: fresh.id } });
    await reception.post(`/clients/${old.id}/merge`, { sourceId: fresh.id }).expect(201);
    const visits = await api.prisma.visit.findMany({ where: { clientId: old.id }, orderBy: { createdAt: 'asc' } });
    expect(visits.map((v) => [v.id, v.status])).toEqual([[theirs.id, 'cancelled'], [mine.id, 'reception']]);
    const board = (await reception.get('/today').expect(200)).body.visits as { status: string; client: { id: string } }[];
    expect(board.filter((v) => v.client.id === old.id && v.status === 'reception')).toHaveLength(1);
    const log = await api.prisma.auditLog.findFirstOrThrow({ where: { entity: 'visit', entityId: theirs.id, action: 'status' } });
    expect(log.changes).toMatchObject({ from: 'reception', to: 'cancelled', mergedIntoVisitId: mine.id });
  });

  it('si la visita de la ficha que se va iba más avanzada, sigue esa y recoge lo apuntado en la otra', async () => {
    const { fresh, old } = await duplicatePair('Avanzada');
    const mine = (await reception.post('/visits', { clientId: old.id, notes: 'Trae la receta', sellerId: api.ids.luz }).expect(201)).body;
    const theirs = await api.prisma.visit.findFirstOrThrow({ where: { clientId: fresh.id } });
    await api.prisma.visit.update({ where: { id: theirs.id }, data: { status: 'exam', examDate: new Date('2026-12-01'), notes: 'Primera vez' } });
    await reception.post(`/clients/${old.id}/merge`, { sourceId: fresh.id }).expect(201);
    const kept = await api.prisma.visit.findUniqueOrThrow({ where: { id: theirs.id } });
    expect(kept).toMatchObject({ clientId: old.id, status: 'exam', sellerId: api.ids.luz, notes: 'Primera vez\nTrae la receta' });
    expect((await api.prisma.visit.findUniqueOrThrow({ where: { id: mine.id } })).status).toBe('cancelled');
    // El examen de la visita que sigue cuenta en la ficha, y no se le abre otra visita.
    expect((await ficha(old.id)).lastExamAt).toContain('2026-12-01');
    await reception.post('/visits', { clientId: old.id }).expect(400);
  });

  it('la cita, la montura y el médico de la visita que se cancela pasan a la que sigue', async () => {
    const { fresh, old } = await duplicatePair('Traspaso');
    const mine = (await reception.post('/visits', { clientId: old.id }).expect(201)).body;
    await api.prisma.visit.update({ where: { id: mine.id }, data: { status: 'exam' } });
    const startsAt = new Date(Date.now() + 72 * 3_600_000).toISOString();
    const appt = (await reception.post('/appointments', { clientId: fresh.id, startsAt }).expect(201)).body;
    const theirs = await api.prisma.visit.findFirstOrThrow({ where: { clientId: fresh.id } });
    await api.prisma.visit.update({
      where: { id: theirs.id },
      data: { appointmentId: appt.id, frame: 'Ray-Ban RB5154', doctorId: api.ids.doctor },
    });
    await reception.post(`/clients/${old.id}/merge`, { sourceId: fresh.id }).expect(201);
    // Sigue la de la ficha que queda (iba por examen) y recoge lo de la otra.
    expect(await api.prisma.visit.findUniqueOrThrow({ where: { id: mine.id } })).toMatchObject({
      status: 'exam', appointmentId: appt.id, frame: 'Ray-Ban RB5154', doctorId: api.ids.doctor,
    });
    // La cita es de una sola visita: la cancelada la suelta.
    expect(await api.prisma.visit.findUniqueOrThrow({ where: { id: theirs.id } })).toMatchObject({
      clientId: old.id, status: 'cancelled', appointmentId: null,
    });
    expect((await api.prisma.appointment.findUniqueOrThrow({ where: { id: appt.id } })).clientId).toBe(old.id);
    const log = await api.prisma.auditLog.findFirstOrThrow({ where: { entity: 'visit', entityId: mine.id, action: 'update' } });
    expect(Object.keys(log.changes as Body).sort()).toEqual(['appointmentId', 'doctorId', 'frame']);
  });

  it('con una sola visita en curso, unir no la toca', async () => {
    const { fresh, old } = await duplicatePair('Unavisita');
    const theirs = await api.prisma.visit.findFirstOrThrow({ where: { clientId: fresh.id } });
    await reception.post(`/clients/${old.id}/merge`, { sourceId: fresh.id }).expect(201);
    expect(await api.prisma.visit.findMany({ where: { clientId: old.id } })).toMatchObject([{ id: theirs.id, status: 'reception' }]);
  });

  describe('unir fichas con otro teléfono', () => {
    /** Ficha del equipo con el teléfono A y otra del quiosco con el teléfono B y consentimiento SMS. */
    const pair = async (lastName: string, extra: Body = {}) => {
      const a = phone();
      const b = phone();
      const target = (await reception.post('/clients', { firstName: 'Queda', lastName, phone: a, ...extra }).expect(201)).body;
      await ok({ firstName: 'Se Va', lastName, phone: b, smsConsent: true });
      const [source] = await clientsNamed(`se va ${lastName.toLowerCase()}`);
      return { a, b, target, source };
    };

    it('el consentimiento no pasa al teléfono que queda: el otro número queda por confirmar con él', async () => {
      const { a, b, target, source } = await pair('Otro Numero');
      await reception.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(201);
      const after = await api.prisma.client.findUniqueOrThrow({ where: { id: target.id } });
      expect(after).toMatchObject({ phone: `1${a}`, smsConsentAt: null, smsConsentText: null, smsConsentSource: null });
      const open = await api.prisma.selfRegistration.findFirstOrThrow({ where: { clientId: target.id, needsReview: true } });
      expect(open).toMatchObject({ outcome: 'matched', duplicateOfId: null, deviceId: null });
      expect(open.pending).toEqual({
        phone: `1${b}`,
        smsConsent: { at: source.smsConsentAt!.toISOString(), text: source.smsConsentText, source: 'kiosk' },
      });
      // El registro original de la ficha unida sigue diciendo lo que fue.
      expect(await api.prisma.selfRegistration.findFirstOrThrow({ where: { clientId: target.id, outcome: 'created' } })).toMatchObject({ needsReview: false });
      const card = await ficha(target.id);
      expect(card.registration).toMatchObject({ id: open.id, outcome: 'matched', needsReview: true, pending: { phone: `1${b}`, smsConsent: true } });
      const log = await api.prisma.auditLog.findFirstOrThrow({ where: { entityId: target.id, action: 'merge' } });
      expect(log.changes).toMatchObject({ pending: ['phone', 'smsConsent'], registrationId: open.id });

      await reception.post(`/self-registrations/${open.id}/apply`).expect(204);
      expect(await ficha(target.id)).toMatchObject({
        phone: `1${b}`, smsConsentAt: source.smsConsentAt!.toISOString(), smsConsentText: source.smsConsentText, smsConsentSource: 'kiosk',
        registration: null,
      });
    });

    it('un consentimiento del equipo conserva su origen al aplicarlo', async () => {
      const a = phone();
      const b = phone();
      const target = (await reception.post('/clients', { firstName: 'Queda', lastName: 'Origen', phone: a }).expect(201)).body;
      const source = (await reception.post('/clients', { firstName: 'Se Va', lastName: 'Origen', phone: b, smsConsent: true, force: true }).expect(201)).body;
      await reception.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(201);
      const open = await api.prisma.selfRegistration.findFirstOrThrow({ where: { clientId: target.id, needsReview: true } });
      await reception.post(`/self-registrations/${open.id}/apply`).expect(204);
      expect(await ficha(target.id)).toMatchObject({ phone: `1${b}`, smsConsentSource: 'checkin', smsConsentAt: source.smsConsentAt });
    });

    it('el otro número sin consentimiento también queda por confirmar, y se puede descartar', async () => {
      const a = phone();
      const b = phone();
      const target = (await reception.post('/clients', { firstName: 'Queda', lastName: 'Sin Aviso', phone: a, smsConsent: true }).expect(201)).body;
      await ok({ firstName: 'Se Va', lastName: 'Sin Aviso', phone: b });
      const [source] = await clientsNamed('se va sin aviso');
      await reception.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(201);
      const open = await api.prisma.selfRegistration.findFirstOrThrow({ where: { clientId: target.id, needsReview: true } });
      expect(open.pending).toEqual({ phone: `1${b}` });
      await reception.post(`/self-registrations/${open.id}/dismiss`).expect(204);
      expect(await ficha(target.id)).toMatchObject({ phone: `1${a}`, smsConsentSource: 'checkin', registration: null });
    });

    it('si el teléfono que queda está dado de baja, el consentimiento no viaja y se avisa', async () => {
      const { b, target, source } = await pair('Baja Unida');
      await api.prisma.client.update({ where: { id: target.id }, data: { unsubscribedAt: new Date() } });
      await reception.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(201);
      const open = await api.prisma.selfRegistration.findFirstOrThrow({ where: { clientId: target.id, needsReview: true } });
      expect(open.pending).toEqual({ phone: `1${b}`, resubscribe: true });
    });

    it('con el mismo teléfono el consentimiento pasa a la ficha que queda', async () => {
      const tel = phone();
      const target = (await reception.post('/clients', { firstName: 'Antigua', lastName: 'Mismo Numero', phone: tel }).expect(201)).body;
      await ok({ firstName: 'Nueva', lastName: 'Mismo Numero', phone: `+1 ${tel}`, smsConsent: true });
      const [source] = await clientsNamed('nueva mismo numero');
      await reception.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(201);
      const after = await api.prisma.client.findUniqueOrThrow({ where: { id: target.id } });
      expect(after).toMatchObject({ phone: `1${tel}`, smsConsentAt: source.smsConsentAt, smsConsentText: source.smsConsentText, smsConsentSource: 'kiosk' });
      expect(await api.prisma.selfRegistration.count({ where: { clientId: target.id, needsReview: true } })).toBe(0);
    });

    it('si la ficha que queda no tenía teléfono, recibe el otro con su consentimiento', async () => {
      const b = phone();
      const target = (await reception.post('/clients', { firstName: 'Queda', lastName: 'Sin Telefono', email: 'sin.telefono@example.com' }).expect(201)).body;
      await ok({ firstName: 'Se Va', lastName: 'Sin Telefono', phone: b, smsConsent: true });
      const [source] = await clientsNamed('se va sin telefono');
      await reception.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(201);
      const after = await api.prisma.client.findUniqueOrThrow({ where: { id: target.id } });
      expect(after).toMatchObject({ phone: `1${b}`, smsConsentAt: source.smsConsentAt, smsConsentSource: 'kiosk' });
      expect(await api.prisma.selfRegistration.count({ where: { clientId: target.id, needsReview: true } })).toBe(0);
    });
  });

  it('unir en una ficha autorregistrada la deja confirmada', async () => {
    await ok({ firstName: 'Auto', lastName: 'Queda', phone: phone() });
    const [target] = await clientsNamed('auto queda');
    const source = (await reception.post('/clients', { firstName: 'Equipo', lastName: 'Se Va', phone: phone() }).expect(201)).body;
    expect((await ficha(target.id)).selfRegistered).toBe(true);
    await reception.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(201);
    expect((await api.prisma.client.findUniqueOrThrow({ where: { id: target.id } })).confirmedAt).not.toBeNull();
    expect((await ficha(target.id)).selfRegistered).toBe(false);
  });

  it('eliminar la ficha candidata cierra el aviso de duplicado', async () => {
    const owner = await api.as('owner');
    const { fresh, old, reg: r } = await duplicatePair('Candidata Borrada');
    await owner.delete(`/clients/${old.id}`).expect(204);
    expect(await reg(r.id)).toMatchObject({ needsReview: false, resolution: 'distinct', resolvedById: api.ids.owner });
    expect((await ficha(fresh.id)).registration).toBeNull();
    expect(await titles(fresh.id)).toContain('Se cerró el aviso de duplicado porque se eliminó la otra ficha');
  });

  it('un aviso cuya ficha candidata ya no existe cuenta como resuelto', async () => {
    const { fresh, old, reg: r } = await duplicatePair('Candidata Perdida');
    // Datos de antes del arreglo: la candidata se borró sin cerrar el aviso.
    await api.prisma.client.update({ where: { id: old.id }, data: { deletedAt: new Date() } });
    expect((await ficha(fresh.id)).registration).toBeNull();
    const today = (await reception.get('/today').expect(200)).body.registrations as Reg[];
    expect(today.find((x) => x.id === r.id)).toMatchObject({ needsReview: false, duplicateOf: null });
    const review = (await reception.get('/clients?review=1&limit=200').expect(200)).body.items.map((c: { id: string }) => c.id);
    expect(review).not.toContain(fresh.id);
    // Si la candidata vuelve (p. ej. se restaura), el aviso sigue ahí.
    await api.prisma.client.update({ where: { id: old.id }, data: { deletedAt: null } });
    expect((await ficha(fresh.id)).registration).toMatchObject({ id: r.id, needsReview: true });
  });

  it('vincular como familia cierra el aviso', async () => {
    const { fresh, old, reg: r } = await duplicatePair('Familia');
    await reception.post(`/clients/${old.id}/family`, { memberId: fresh.id }).expect(201);
    expect(await reg(r.id)).toMatchObject({ needsReview: false, resolution: 'family', resolvedById: api.ids.reception });
    expect((await ficha(fresh.id)).registration).toBeNull();
  });

  it('review=1 lista solo las fichas con aviso abierto', async () => {
    const { fresh } = await duplicatePair('Revisar');
    const res = await reception.get('/clients?review=1&limit=200').expect(200);
    const open = await api.prisma.selfRegistration.findMany({ where: { needsReview: true }, select: { clientId: true } });
    const ids = res.body.items.map((c: { id: string }) => c.id);
    expect(ids).toContain(fresh.id);
    expect(ids.sort()).toEqual([...new Set(open.map((o) => o.clientId))].sort());
    expect(res.body.total).toBe(ids.length);
  });

  it('una vendedora ve en Hoy y en la ficha al cliente recién registrado sin vendedora', async () => {
    const { fresh, old } = await duplicatePair('Vendedora');
    const mine = (await ana.get('/today').expect(200)).body.registrations as Reg[];
    const seen = mine.find((x) => x.client.id === fresh.id);
    expect(seen).toMatchObject({ outcome: 'possible_duplicate', client: { fullName: 'Nueva Vendedora' } });
    // La ficha antigua no es suya: el aviso no dice cuál es.
    expect(seen?.duplicateOf).toBeNull();
    expect((await ficha(fresh.id, ana)).registration.duplicateOf).toBeNull();
    expect((await ficha(fresh.id)).registration.duplicateOf).toEqual({ id: old.id, fullName: 'Antigua Vendedora' });
    expect(mine.some((x) => x.client.id === old.id)).toBe(false);
    // Una ficha sin vendedora creada por recepción sigue sin verse.
    await ana.get(`/clients/${old.id}`).expect(404);
  });

  it('doctor no puede resolver avisos', async () => {
    const { reg: r } = await pendingPhone('Doctor Prohibido');
    await doctor.post(`/self-registrations/${r.id}/apply`).expect(403);
    await doctor.post(`/self-registrations/${r.id}/distinct`).expect(403);
    expect(await reg(r.id)).toMatchObject({ needsReview: true, resolution: null });
  });
});
