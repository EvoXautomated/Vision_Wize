import { createHmac } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { toDate } from '../src/common/normalize.js';
import { shopDate } from '../src/common/tz.js';
import { type Api, type Session, startApi } from './setup/api.js';

let api: Api;
let owner: Session, reception: Session;
let n = 0;
const phone = () => `1305557${String(1000 + n++)}`;
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
/** Fecha de calendario (columna de fecha) de hace `days` días en la tienda. */
const dateAgo = (days: number) => toDate(shopDate(ago(days)))!;

type Seed = Partial<Parameters<Api['prisma']['client']['create']>[0]['data']> & { firstName: string };
/** Cliente con teléfono y permiso de SMS, salvo que se diga otra cosa. */
const seed = (data: Seed) =>
  api.prisma.client.create({
    data: { lastName: 'Mensajes', searchKey: `${data.firstName} mensajes`.toLowerCase(), phone: phone(), smsConsentAt: new Date(), smsPromoConsentAt: new Date(), ...data } as never,
  });
/** Revisión vencida hace `days` días (examen de hace un año y esos días). */
const examDue = (days: number) => ({ lastExamAt: dateAgo(365 + days), priorExamAt: dateAgo(365 + days), nextExamDue: dateAgo(days) });
const of = (clientId: string, kind?: string) =>
  api.prisma.message.findMany({ where: { clientId, ...(kind ? { kind: kind as never } : {}) }, orderBy: { createdAt: 'asc' } });
const run = async () => (await owner.post('/messages/run').expect(201)).body as { created: number; reminders: number; sent: number };
/** El bloque de mensajes se guarda entero: siempre con envío a cualquier hora, salvo que se diga otra cosa. */
const setMessages = (messages: object = {}) => owner.put('/settings', { messages: { sendFromHour: 0, sendToHour: 24, ...messages } }).expect(200);
const readyVisit = async (clientId: string) => {
  const v = (await reception.post('/visits', { clientId }).expect(201)).body;
  await owner.post(`/visits/${v.id}/status`, { status: 'ready' }).expect(201);
};

beforeAll(async () => {
  api = await startApi();
  owner = await api.as('owner');
  reception = await api.as('reception');
  await setMessages();
});
afterAll(() => api.close());

describe('seguimiento automático', () => {
  it('avisa de la revisión vencida a quien se puede, una sola vez', async () => {
    const due = await seed({ firstName: 'Vencida', ...examDue(3) });
    const call = await seed({ firstName: 'Sin Permiso', smsConsentAt: null, ...examDue(3) });
    const quiet = await seed({ firstName: 'No Quiere', contactPref: 'none', ...examDue(3) });
    const unsub = await seed({ firstName: 'De Baja', unsubscribedAt: new Date(), ...examDue(3) });
    const booked = await seed({ firstName: 'Con Cita', ...examDue(3) });
    await api.prisma.appointment.create({ data: { clientId: booked.id, startsAt: new Date(Date.now() + 5 * DAY), durationMin: 30, createdById: api.ids.owner } });
    const old = await seed({ firstName: 'Antigua', ...examDue(100) });
    const notYet = await seed({ firstName: 'Todavía No', lastExamAt: dateAgo(100), nextExamDue: dateAgo(-265) });
    const deleted = await seed({ firstName: 'Borrada', deletedAt: new Date(), ...examDue(3) });

    const first = await run();
    expect(first.created).toBe(4);

    const [m] = await of(due.id);
    expect(m).toMatchObject({ kind: 'exam_reminder', channel: 'sms', to: due.phone, status: 'sent', subject: 'Es hora de su revisión de la vista' });
    expect(m.body).toBe('Hola Vencida, ya le toca su revision de la vista en Mi Optica. ¿Le damos cita? Llame al . Resp. STOP para darse de baja.');
    expect((await of(call.id))[0]).toMatchObject({ channel: 'call', status: 'queued', to: call.phone });
    expect((await of(quiet.id))[0]).toMatchObject({ status: 'skipped', error: 'No quiere avisos' });
    expect((await of(unsub.id))[0]).toMatchObject({ status: 'skipped', error: 'El cliente se dio de baja' });
    for (const c of [booked, old, notYet, deleted]) expect(await of(c.id)).toEqual([]);

    expect((await run()).created).toBe(0);
    expect(await of(due.id)).toHaveLength(1);
  });

  it('manda un segundo aviso si pasan los días y sigue sin cita', async () => {
    const c = await seed({ firstName: 'Segundo', ...examDue(20) });
    const changed = await seed({ firstName: 'Ya Vino', ...examDue(20) });
    await run();
    await api.prisma.message.updateMany({ where: { clientId: { in: [c.id, changed.id] } }, data: { createdAt: ago(16) } });
    // Ya se hizo otro examen: el aviso antiguo no arrastra un segundo.
    await api.prisma.client.update({ where: { id: changed.id }, data: { lastExamAt: dateAgo(366), nextExamDue: dateAgo(1) } });
    await api.prisma.message.create({ data: { clientId: changed.id, kind: 'exam_reminder', channel: 'sms', body: 'x', status: 'sent', dedupeKey: `exam:${changed.id}:${shopDate(dateAgo(366))}` } });

    await owner.put('/settings', { secondReminderDays: 0 }).expect(200);
    await run();
    expect(await of(c.id, 'exam_reminder_2')).toEqual([]);

    await owner.put('/settings', { secondReminderDays: 15 }).expect(200);
    await run();
    const [second] = await of(c.id, 'exam_reminder_2');
    expect(second).toMatchObject({ status: 'sent', subject: 'Su revisión de la vista sigue pendiente' });
    expect(second.body).toMatch(/sigue pendiente/);
    expect(await of(changed.id, 'exam_reminder_2')).toEqual([]);
    await run();
    expect(await of(c.id, 'exam_reminder_2')).toHaveLength(1);
  });

  it('da la bienvenida tras la primera visita y felicita el cumpleaños', async () => {
    const [, mm, dd] = shopDate().split('-');
    const c = await seed({ firstName: 'Nueva', firstVisitAt: new Date(Date.now() - 2 * 3_600_000), birthDate: toDate(`1990-${mm}-${dd}`) });
    const justIn = await seed({ firstName: 'Recién', firstVisitAt: new Date() });
    const longAgo = await seed({ firstName: 'Veterana', firstVisitAt: ago(10) });
    await run();
    expect((await of(c.id)).map((m) => m.kind).sort()).toEqual(['birthday', 'welcome']);
    expect((await of(c.id, 'birthday'))[0].body).toMatch(/^¡Feliz cumpleaños, Nueva!/);
    expect(await of(justIn.id)).toEqual([]);
    expect(await of(longAgo.id)).toEqual([]);
    await run();
    expect(await of(c.id)).toHaveLength(2);
  });

  it('no envía los tipos de mensaje que el dueño apagó', async () => {
    const [, mm, dd] = shopDate().split('-');
    await setMessages({ enabled: { birthday: false, welcome: false, exam_reminder: false, ready: false, appt_confirmation: false } });
    const c = await seed({ firstName: 'Apagado', firstVisitAt: new Date(Date.now() - 2 * 3_600_000), birthDate: toDate(`1980-${mm}-${dd}`), ...examDue(2) });
    await run();
    await readyVisit(c.id);
    await reception.post('/appointments', { clientId: c.id, startsAt: new Date(Date.now() + 10 * DAY).toISOString() }).expect(201);
    expect(await of(c.id)).toEqual([]);
    await setMessages();
    await api.prisma.client.update({ where: { id: c.id }, data: { deletedAt: new Date() } });
  });

  it('las promociones por SMS piden su propio permiso; los avisos de la óptica, el suyo', async () => {
    const [, mm, dd] = shopDate().split('-');
    const birthDate = toDate(`1988-${mm}-${dd}`);
    const notices = await seed({ firstName: 'Avisos', smsPromoConsentAt: null, birthDate });
    const promos = await seed({ firstName: 'Promos', smsConsentAt: null, birthDate });
    await run();
    await readyVisit(notices.id);
    await readyVisit(promos.id);
    expect((await of(notices.id, 'birthday'))[0]).toMatchObject({ status: 'skipped', error: 'Sin teléfono o correo con permiso' });
    expect((await of(notices.id, 'ready'))[0]).toMatchObject({ channel: 'sms', status: 'sent' });
    expect((await of(promos.id, 'birthday'))[0]).toMatchObject({ channel: 'sms', status: 'sent' });
    // Sin permiso para avisos por SMS, «lentes listos» no sale por SMS: queda para llamarle.
    expect((await of(promos.id, 'ready'))[0]).toMatchObject({ channel: 'call', status: 'queued' });
  });

  it('quien tiene la ficha en inglés recibe los mensajes en inglés', async () => {
    const sms = await seed({ firstName: 'Mary', lang: 'en', ...examDue(1) });
    const mail = await seed({ firstName: 'John', lang: 'en', contactPref: 'email', email: 'john.en@example.com', emailConsentAt: new Date(), ...examDue(1) });
    await run();
    const [m] = await of(sms.id, 'exam_reminder');
    expect(m.body).toBe('Hi Mary, it\'s time for your eye exam at Mi Optica. Shall we book you in? Call . Reply STOP to unsubscribe.');
    expect((await of(mail.id, 'exam_reminder'))[0]).toMatchObject({ channel: 'email', subject: 'It’s time for your eye exam' });

    // La fecha y la hora de la cita, también en su idioma.
    const startsAt = new Date(Date.now() + 5 * 86_400_000);
    await reception.post('/appointments', { clientId: sms.id, startsAt: startsAt.toISOString() }).expect(201);
    const [appt] = await of(sms.id, 'appt_confirmation');
    const weekday = startsAt.toLocaleDateString('en-US', { weekday: 'long', timeZone: process.env.SHOP_TZ });
    expect(appt.body).toMatch(new RegExp(`^Hi Mary, your appointment at Mi Optica is on ${weekday}, \\w+ \\d+ at \\d+:\\d\\d [AP]M\\.`));

    // El dueño cambia el texto en inglés sin tocar el español.
    await setMessages({ templatesEn: { ready: 'Hi {nombre}, come get your glasses.' } });
    await readyVisit(sms.id);
    expect((await of(sms.id, 'ready'))[0].body).toBe('Hi Mary, come get your glasses.');
    const es = await seed({ firstName: 'Lista' });
    await readyVisit(es.id);
    expect((await of(es.id, 'ready'))[0].body).toMatch(/^Hola Lista, /);
  });

  it('pide la reseña al día siguiente de la entrega, como mucho una al año', async () => {
    const c = await seed({ firstName: 'Reseña' });
    const recent = await seed({ firstName: 'Recién Entregada' });
    const visit = (clientId: string, hoursAgo: number) =>
      api.prisma.visit.create({ data: { clientId, status: 'delivered', deliveredAt: new Date(Date.now() - hoursAgo * 3_600_000) } });
    await visit(c.id, 20);
    await visit(recent.id, 2);
    await run();
    expect(await of(c.id, 'review')).toEqual([]); // sin enlace de Google no se pide

    await owner.put('/settings', { business: { name: 'Mi Óptica', googleReviewUrl: 'https://g.page/r/optica/review' } }).expect(200);
    await run();
    const [m] = await of(c.id, 'review');
    expect(m.body).toContain('https://g.page/r/optica/review');
    expect(await of(recent.id, 'review')).toEqual([]);
    await visit(c.id, 19);
    await run();
    expect(await of(c.id, 'review')).toHaveLength(1);
  });
});

describe('horario y textos', () => {
  it('fuera del horario de envío los mensajes esperan en cola', async () => {
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: process.env.SHOP_TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    await setMessages(hour < 12 ? { sendFromHour: hour + 1, sendToHour: 24 } : { sendFromHour: 0, sendToHour: hour });
    const c = await seed({ firstName: 'En Cola' });
    await readyVisit(c.id);
    expect((await of(c.id, 'ready'))[0]).toMatchObject({ status: 'queued', sentAt: null });
    // «Revisar y enviar ahora» no espera al horario.
    expect((await run()).sent).toBeGreaterThan(0);
    expect((await of(c.id, 'ready'))[0].status).toBe('sent');

    const bad = await owner.put('/settings', { messages: { sendFromHour: 20, sendToHour: 9 } }).expect(400);
    expect(bad.body.message).toBe('El horario de envío debe empezar antes de terminar');
    await setMessages();
  });

  it('si retira el permiso con mensajes en cola, no salen; «lentes listos» queda para llamarle', async () => {
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: process.env.SHOP_TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    await setMessages(hour < 12 ? { sendFromHour: hour + 1, sendToHour: 24 } : { sendFromHour: 0, sendToHour: hour });
    const queue = (clientId: string, kind: string, channel: string, to: string) =>
      api.prisma.message.create({ data: { clientId, kind, channel, to, body: 'En cola', status: 'queued' } as never });
    const notices = await seed({ firstName: 'Retira Avisos' });
    const promos = await seed({ firstName: 'Retira Promos' });
    const mail = await seed({ firstName: 'Retira Correo', email: 'retira@example.com', emailConsentAt: new Date() });
    for (const c of [notices, promos]) for (const kind of ['campaign', 'appt_confirmation', 'ready']) await queue(c.id, kind, 'sms', c.phone!);
    for (const kind of ['campaign', 'ready']) await queue(mail.id, kind, 'email', mail.email!);
    await reception.patch(`/clients/${notices.id}`, { smsConsent: false }).expect(200);
    await reception.patch(`/clients/${promos.id}`, { smsPromoConsent: false }).expect(200);
    await reception.patch(`/clients/${mail.id}`, { emailConsent: false }).expect(200);

    await run();
    const gone = { status: 'skipped', sentAt: null, error: 'Retiró el permiso antes del envío' };
    expect((await of(notices.id, 'campaign'))[0].status).toBe('sent');
    expect((await of(notices.id, 'appt_confirmation'))[0]).toMatchObject(gone);
    expect((await of(notices.id, 'ready'))[0]).toMatchObject({ channel: 'call', status: 'queued', to: notices.phone, sentAt: null });
    expect((await of(promos.id, 'campaign'))[0]).toMatchObject(gone);
    expect((await of(promos.id, 'appt_confirmation'))[0].status).toBe('sent');
    expect((await of(mail.id, 'campaign'))[0]).toMatchObject(gone);
    expect((await of(mail.id, 'ready'))[0].status).toBe('sent'); // el correo de servicio no pide permiso
    await setMessages();
  });

  it('si la cita se cancela o se mueve, su aviso en cola ya no sale', async () => {
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: process.env.SHOP_TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    await setMessages(hour < 12 ? { sendFromHour: hour + 1, sendToHour: 24 } : { sendFromHour: 0, sendToHour: hour });
    const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

    const cancelled = await seed({ firstName: 'Cancela' });
    const a = (await reception.post('/appointments', { clientId: cancelled.id, startsAt: inHours(72) }).expect(201)).body;
    expect((await of(cancelled.id, 'appt_confirmation'))[0].status).toBe('queued');
    await reception.post(`/appointments/${a.id}/status`, { status: 'cancelled' }).expect(201);

    const moved = await seed({ firstName: 'Mueve' });
    const b = (await reception.post('/appointments', { clientId: moved.id, startsAt: inHours(72) }).expect(201)).body;
    await reception.patch(`/appointments/${b.id}`, { startsAt: inHours(96) }).expect(200);

    await run(); // «Revisar y enviar ahora» vacía la cola
    expect(await of(cancelled.id, 'appt_confirmation')).toMatchObject([{ status: 'skipped', sentAt: null, error: 'La cita se canceló' }]);
    expect(await of(moved.id, 'appt_confirmation')).toMatchObject([
      { status: 'skipped', sentAt: null, error: 'La cita cambió de hora' },
      { status: 'sent' },
    ]);
    await setMessages();
  });

  it('usa los textos, la firma y el teléfono de los ajustes', async () => {
    await owner.put('/settings', {
      business: { name: 'Mi Óptica', phone: '305-555-0000' },
      messages: { sendFromHour: 0, sendToHour: 24, signature: 'Óptica Ñandú', smsPlainText: false, templates: { ready: 'Señor/a {nombre}: listo en {optica}. Tel. {telefono} {desconocida}' } },
    }).expect(200);
    const c = await seed({ firstName: 'Ángela' });
    await readyVisit(c.id);
    expect((await of(c.id, 'ready'))[0].body).toBe('Señor/a Ángela: listo en Óptica Ñandú. Tel. 305-555-0000 {desconocida}');
    // Las demás plantillas siguen con su texto por defecto.
    expect((await owner.get('/settings').expect(200)).body.messages.templates.welcome).toMatch(/^Hola \{nombre\}, gracias/);
    await setMessages();
  });
});

describe('correo y baja', () => {
  const sig = (id: string) => createHmac('sha256', 'integration-secret').update(id).digest('base64url').slice(0, 22);

  it('escribe por correo a quien lo prefiere, con tildes', async () => {
    const c = await seed({ firstName: 'Correo', contactPref: 'email', email: 'correo@example.com', emailConsentAt: new Date(), smsConsentAt: null, ...examDue(1) });
    // Sin permiso de marketing, el correo de servicio (lentes listos) sí sale.
    const service = await seed({ firstName: 'Servicio', contactPref: 'email', email: 'servicio@example.com', smsConsentAt: null, phone: null, ...examDue(1) });
    await run();
    await readyVisit(service.id);
    const [m] = await of(c.id, 'exam_reminder');
    expect(m).toMatchObject({ channel: 'email', to: 'correo@example.com', status: 'sent', subject: 'Es hora de su revisión de la vista' });
    expect(m.body).toMatch(/^Hola Correo, ya le toca su revisión de la vista/);
    expect(m.body).not.toMatch(/STOP/);
    expect((await of(service.id, 'exam_reminder'))[0]).toMatchObject({ status: 'skipped', error: 'Sin teléfono o correo con permiso' });
    expect((await of(service.id, 'ready'))[0]).toMatchObject({ channel: 'email', status: 'sent', subject: 'Sus lentes están listos' });
  });

  it('el enlace de baja pide confirmar y solo vale con su firma', async () => {
    const c = await seed({ firstName: 'Enlace', email: 'enlace@example.com', emailConsentAt: new Date() });
    const url = `/public/unsubscribe/${c.id}/${sig(c.id)}`;
    await api.anon('get', `/public/unsubscribe/${c.id}/firma-falsa-firma-falsa`).expect(404);
    await api.anon('post', `/public/unsubscribe/${c.id}/${sig(c.id).slice(0, -1)}x`).expect(404);
    await api.anon('get', `/public/unsubscribe/otro-cliente/${sig(c.id)}`).expect(404);

    const page = await api.anon('get', url).expect(200);
    expect(page.headers['content-type']).toMatch(/text\/html/);
    expect(page.text).toContain('Sí, darme de baja');
    // Abrir el enlace (un antivirus, una vista previa) no da de baja.
    expect((await api.prisma.client.findUniqueOrThrow({ where: { id: c.id } })).unsubscribedAt).toBeNull();

    const queued = await api.prisma.message.create({ data: { clientId: c.id, kind: 'birthday', channel: 'sms', to: c.phone, body: 'Felicidades' } });
    const done = await api.anon('post', url).expect(200);
    expect(done.text).toContain('No volverá a recibir mensajes promocionales');
    await api.anon('post', url).expect(200);
    expect((await api.prisma.client.findUniqueOrThrow({ where: { id: c.id } })).unsubscribedAt).toBeInstanceOf(Date);
    const logs = await api.prisma.auditLog.findMany({ where: { entityId: c.id, action: 'update' } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ actorId: null, changes: { unsubscribedAt: { to: 'enlace del correo' } } });

    // Lo que estaba en cola ya no sale; un aviso de servicio sí.
    await run();
    expect(await api.prisma.message.findUniqueOrThrow({ where: { id: queued.id } })).toMatchObject({ status: 'skipped', sentAt: null, error: 'Se dio de baja antes del envío' });
    await readyVisit(c.id);
    expect((await of(c.id, 'ready'))[0].status).toBe('sent');
  });
});

describe('baja y fichas unidas', () => {
  it('la baja por un enlace enviado a una ficha que luego se unió vale para la ficha que queda', async () => {
    const sig = (id: string) => createHmac('sha256', 'integration-secret').update(id).digest('base64url').slice(0, 22);
    const source = await seed({ firstName: 'Duplicada', email: 'unida@example.com', emailConsentAt: new Date() });
    const target = await seed({ firstName: 'Buena', email: 'unida@example.com', emailConsentAt: new Date() });
    await owner.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(201);

    await api.anon('post', `/public/unsubscribe/${source.id}/${sig(source.id)}`).expect(200);
    expect((await api.prisma.client.findUniqueOrThrow({ where: { id: target.id } })).unsubscribedAt).toBeInstanceOf(Date);
    const logs = await api.prisma.auditLog.findMany({ where: { entityId: target.id, action: 'update' } });
    expect(logs).toMatchObject([{ actorId: null, changes: { unsubscribedAt: { to: 'enlace del correo' } } }]);
  });
});

describe('proveedores (simulados)', () => {
  const env = { ...process.env };
  const calls: { url: string; init: RequestInit }[] = [];
  const stub = (reply: () => Response | Promise<Response>) =>
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), init });
      return reply();
    }));
  const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
  afterEach(() => {
    vi.unstubAllGlobals();
    calls.length = 0;
    for (const k of ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM', 'RESEND_API_KEY', 'EMAIL_FROM', 'RESEND_WEBHOOK_SECRET', 'PUBLIC_API_URL']) process.env[k] = env[k];
  });

  const twilioSig = (path: string, params: Record<string, string>) =>
    createHmac('sha1', 'token-de-prueba')
      .update(`https://api.example.test/v1${path}` + Object.keys(params).sort().map((k) => k + params[k]).join(''))
      .digest('base64');
  const twilio = (path: string, params: Record<string, string>, signature = twilioSig(path, params)) =>
    api.anon('post', path).set('x-twilio-signature', signature).type('form').send(params);
  const useTwilio = (from = '+13055559999') =>
    Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACprueba', TWILIO_AUTH_TOKEN: 'token-de-prueba', TWILIO_FROM: from, PUBLIC_API_URL: 'https://api.example.test' });

  it('envía el SMS por Twilio y sigue su entrega', async () => {
    useTwilio();
    stub(() => json({ sid: 'SM-entregado' }, 201));
    const c = await seed({ firstName: 'Twilio' });
    await readyVisit(c.id);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.twilio.com/2010-04-01/Accounts/ACprueba/Messages.json');
    const sent = calls[0].init.body as URLSearchParams;
    expect(Object.fromEntries(sent)).toEqual({
      To: `+${c.phone}`, From: '+13055559999', Body: 'Hola Twilio, ¡sus lentes ya estan listos! Puede pasar a recogerlos en Mi Optica.',
      StatusCallback: 'https://api.example.test/v1/public/twilio/status',
    });
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from('ACprueba:token-de-prueba').toString('base64')}`);
    const id = (await of(c.id, 'ready'))[0].id;
    const row = () => api.prisma.message.findUniqueOrThrow({ where: { id } });
    expect(await row()).toMatchObject({ status: 'sent', providerId: 'SM-entregado', error: null });

    // Sin firma válida, el aviso de entrega no se acepta.
    const delivered = { MessageSid: 'SM-entregado', MessageStatus: 'delivered' };
    await api.anon('post', '/public/twilio/status').type('form').send(delivered).expect(403);
    await twilio('/public/twilio/status', delivered, 'firma-falsa').expect(403);
    expect((await row()).status).toBe('sent');

    await twilio('/public/twilio/status', { MessageSid: 'SM-entregado', MessageStatus: 'sent' }).expect(204);
    expect((await row()).status).toBe('sent');
    await twilio('/public/twilio/status', delivered).expect(204);
    expect((await row()).status).toBe('delivered');
    await twilio('/public/twilio/status', { MessageSid: 'SM-entregado', MessageStatus: 'undelivered', ErrorCode: '30003' }).expect(204);
    expect(await row()).toMatchObject({ status: 'failed', error: 'Twilio 30003' });
    await twilio('/public/twilio/status', { MessageStatus: 'delivered' }).expect(204);
  });

  it('con un Messaging Service usa su identificador', async () => {
    useTwilio('MG0123456789');
    stub(() => json({ sid: 'SM-servicio' }, 201));
    const c = await seed({ firstName: 'Servicio' });
    await readyVisit(c.id);
    const sent = Object.fromEntries(calls[0].init.body as URLSearchParams);
    expect(sent.MessagingServiceSid).toBe('MG0123456789');
    expect(sent.From).toBeUndefined();
  });

  it('si Twilio rechaza el envío o no hay red, el mensaje queda como fallido', async () => {
    useTwilio();
    stub(() => new Response('{"code":21211,"message":"Invalid To"}', { status: 400 }));
    const rejected = await seed({ firstName: 'Rechazado' });
    await readyVisit(rejected.id);
    const [m] = await of(rejected.id, 'ready');
    expect(m.status).toBe('failed');
    expect(m.error).toMatch(/^Twilio 400: /);

    stub(() => { throw new Error('getaddrinfo ENOTFOUND api.twilio.com'); });
    const offline = await seed({ firstName: 'Sin Red' });
    await readyVisit(offline.id);
    const [o] = await of(offline.id, 'ready');
    expect(o.status).toBe('failed');
    expect(o.error).toMatch(/^Sin conexión con el proveedor: /);
    expect(await api.raw('get', '/health').then((r) => r.status)).toBe(200);
  });

  it('STOP por SMS da de baja y START vuelve a dar de alta', async () => {
    useTwilio();
    const c = await seed({ firstName: 'Stop' });
    const from = { From: `+${c.phone}`, To: '+13055559999' };
    await twilio('/public/twilio/inbound', { ...from, Body: 'STOP' }, 'firma-falsa').expect(403);

    const hello = await twilio('/public/twilio/inbound', { ...from, Body: 'Hola, ¿a qué hora abren?' }).expect(201);
    expect(hello.headers['content-type']).toMatch(/text\/xml/);
    expect(hello.text).toBe('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    expect((await api.prisma.client.findUniqueOrThrow({ where: { id: c.id } })).unsubscribedAt).toBeNull();

    await twilio('/public/twilio/inbound', { ...from, Body: '  stop ' }).expect(201);
    const stopped = await api.prisma.client.findUniqueOrThrow({ where: { id: c.id } });
    expect(stopped.unsubscribedAt).toBeInstanceOf(Date);
    expect(stopped.smsConsentAt).toBeNull();
    expect(stopped.smsPromoConsentAt).toBeNull();
    await twilio('/public/twilio/inbound', { ...from, Body: 'BAJA' }).expect(201);
    const logs = await api.prisma.auditLog.findMany({ where: { entityId: c.id } });
    expect(logs).toHaveLength(1);
    expect(logs[0].changes).toMatchObject({ unsubscribedAt: { to: 'respondió STOP por SMS' } });

    await twilio('/public/twilio/inbound', { ...from, Body: 'Start' }).expect(201);
    const back = await api.prisma.client.findUniqueOrThrow({ where: { id: c.id } });
    expect(back.unsubscribedAt).toBeNull();
    expect(back.smsConsentAt).toBeInstanceOf(Date);
    expect(back.smsPromoConsentAt).toBeInstanceOf(Date);
    const after = await api.prisma.auditLog.findMany({ where: { entityId: c.id }, orderBy: { createdAt: 'asc' } });
    expect(after).toHaveLength(2);
    expect(after[1]).toMatchObject({ actorId: null, changes: { unsubscribedAt: { to: 'respondió START por SMS' } } });
  });

  it('START o YES solo deshacen un STOP: no crean consentimiento ni quitan otra baja', async () => {
    useTwilio();
    const inbound = (c: { phone: string | null }, Body: string) =>
      twilio('/public/twilio/inbound', { From: `+${c.phone}`, To: '+13055559999', Body }).expect(201);
    const get = (id: string) => api.prisma.client.findUniqueOrThrow({ where: { id } });

    // Responde «YES» a un recordatorio sin haber dado permiso: sigue sin él.
    const never = await seed({ firstName: 'Nunca', smsConsentAt: null });
    await inbound(never, 'YES');
    expect(await get(never.id)).toMatchObject({ smsConsentAt: null, unsubscribedAt: null });
    // Si además se había dado de baja con STOP, vuelve a como estaba: sin permiso de SMS.
    await inbound(never, 'STOP');
    await inbound(never, 'START');
    expect(await get(never.id)).toMatchObject({ smsConsentAt: null, unsubscribedAt: null });

    // La baja por el enlace del correo no se deshace por SMS.
    const link = await seed({ firstName: 'Por Enlace', email: 'porenlace@example.com', emailConsentAt: new Date() });
    const sig = createHmac('sha256', 'integration-secret').update(link.id).digest('base64url').slice(0, 22);
    await api.anon('post', `/public/unsubscribe/${link.id}/${sig}`).expect(200);
    await inbound(link, 'START');
    expect((await get(link.id)).unsubscribedAt).toBeInstanceOf(Date);

    // Una ficha borrada con el mismo teléfono no se toca.
    const live = await seed({ firstName: 'Viva' });
    const gone = await seed({ firstName: 'Borrada', phone: live.phone, smsConsentAt: null, deletedAt: new Date() });
    await inbound(live, 'STOP');
    await inbound(live, 'START');
    expect((await get(live.id)).smsConsentAt).toBeInstanceOf(Date);
    expect(await get(gone.id)).toMatchObject({ smsConsentAt: null });
    expect((await get(gone.id)).unsubscribedAt).toBeInstanceOf(Date);
  });

  const svix = (body: string, { id = 'msg_1', at = Math.floor(Date.now() / 1000), secret = 'c2VjcmV0by1kZS1wcnVlYmE=' } = {}) => ({
    'svix-id': id,
    'svix-timestamp': String(at),
    'svix-signature': `v1,${createHmac('sha256', Buffer.from(secret, 'base64')).update(`${id}.${at}.${body}`).digest('base64')}`,
  });
  const resend = (event: object, headers?: Record<string, string>) => {
    const body = JSON.stringify(event);
    return api.anon('post', '/public/resend/webhook').set('content-type', 'application/json').set(headers ?? svix(body)).send(body);
  };

  it('envía el correo por Resend con la baja de un clic y sigue su entrega', async () => {
    Object.assign(process.env, { RESEND_API_KEY: 're_prueba', EMAIL_FROM: 'Mi Óptica <hola@example.test>', RESEND_WEBHOOK_SECRET: 'whsec_c2VjcmV0by1kZS1wcnVlYmE=', PUBLIC_API_URL: 'https://api.example.test' });
    let next = 0;
    stub(() => json({ id: `re-${++next}` }));
    const c = await seed({ firstName: 'Resend', contactPref: 'email', email: 'resend@example.com', emailConsentAt: new Date(), ...examDue(1) });
    await run();
    await readyVisit(c.id);
    expect(calls.map((x) => x.url)).toEqual(['https://api.resend.com/emails', 'https://api.resend.com/emails']);
    const [marketing, service] = calls.map((x) => JSON.parse(x.init.body as string));
    expect(marketing).toMatchObject({ from: 'Mi Óptica <hola@example.test>', to: 'resend@example.com', subject: 'Es hora de su revisión de la vista' });
    const link = marketing.headers['List-Unsubscribe'].slice(1, -1) as string;
    expect(link).toMatch(new RegExp(`^https://api\\.example\\.test/v1/public/unsubscribe/${c.id}/[\\w-]{22}$`));
    expect(marketing.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(marketing.text).toContain(`Para no recibir más correos: ${link}`);
    await api.anon('get', link.replace('https://api.example.test/v1', '')).expect(200);
    expect(service.headers).toBeUndefined(); // el de servicio no lleva cabecera de baja
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer re_prueba');

    const [first, second] = await of(c.id);
    expect([first.providerId, second.providerId]).toEqual(['re-1', 're-2']);
    const status = async (id: string) => (await api.prisma.message.findUniqueOrThrow({ where: { id } })).status;

    // Firma ausente, falsa, de otro secreto o caducada: no se acepta.
    const delivered = { type: 'email.delivered', data: { email_id: 're-1' } };
    const raw = JSON.stringify(delivered);
    await api.anon('post', '/public/resend/webhook').send(delivered).expect(403);
    await resend(delivered, { ...svix(raw), 'svix-signature': 'v1,ZmFsc2E=' }).expect(403);
    await resend(delivered, svix(raw, { secret: 'b3Ryby1zZWNyZXRv' })).expect(403);
    await resend(delivered, svix(raw, { at: Math.floor(Date.now() / 1000) - 3600 })).expect(403);
    expect(await status(first.id)).toBe('sent');

    await resend(delivered).expect(204);
    expect(await status(first.id)).toBe('delivered');
    await resend({ type: 'email.bounced', data: { email_id: 're-2' } }).expect(204);
    expect(await api.prisma.message.findUniqueOrThrow({ where: { id: second.id } })).toMatchObject({
      status: 'failed', error: 'Correo rebotado: la dirección no existe o no admite mensajes',
    });
    await resend({ type: 'email.opened', data: { email_id: 're-1' } }).expect(204);
    await resend({ type: 'email.delivered' }).expect(204);
    await resend({ type: 'email.complained', data: { email_id: 'no-existe' } }).expect(204);

    // Marcarlo como spam da de baja, una sola vez.
    await resend({ type: 'email.complained', data: { email_id: 're-1' } }).expect(204);
    await resend({ type: 'email.complained', data: { email_id: 're-1' } }).expect(204);
    expect((await api.prisma.client.findUniqueOrThrow({ where: { id: c.id } })).unsubscribedAt).toBeInstanceOf(Date);
    const logs = await api.prisma.auditLog.findMany({ where: { entityId: c.id } });
    expect(logs.map((l) => l.changes)).toEqual([{ unsubscribedAt: { from: null, to: 'marcó un correo como spam' } }]);
  });

  it('si Resend rechaza el correo, queda como fallido', async () => {
    Object.assign(process.env, { RESEND_API_KEY: 're_prueba', EMAIL_FROM: 'hola@example.test' });
    stub(() => new Response('{"message":"Domain not verified"}', { status: 403 }));
    const c = await seed({ firstName: 'Dominio', contactPref: 'email', email: 'dominio@example.com', smsConsentAt: null });
    await readyVisit(c.id);
    const [m] = await of(c.id, 'ready');
    expect(m.status).toBe('failed');
    expect(m.error).toMatch(/^Resend 403: /);
  });
});

describe('registro y resumen semanal', () => {
  it('el dueño ve los últimos mensajes; los demás no', async () => {
    const list = (await owner.get('/messages').expect(200)).body;
    expect(list.length).toBeGreaterThan(10);
    expect(list.length).toBeLessThanOrEqual(100);
    expect(list[0]).toHaveProperty('client');
    const times: string[] = list.map((m: { createdAt: string }) => m.createdAt);
    expect(times).toEqual([...times].sort().reverse());
    await reception.get('/messages').expect(403);
    await reception.post('/messages/run').expect(403);
    await reception.get('/messages/weekly-summary').expect(403);
  });

  it('el resumen semanal va a los dueños con correo', async () => {
    const empty = (await owner.get('/messages/weekly-summary').expect(200)).body;
    expect(empty.recipients).toEqual([]);
    expect((await owner.post('/messages/weekly-summary').expect(201)).body.queued).toBe(0);

    await owner.patch(`/users/${api.ids.owner}`, { email: 'duena@example.com' }).expect(200);
    const preview = (await owner.get('/messages/weekly-summary').expect(200)).body;
    expect(preview.recipients).toEqual(['duena@example.com']);
    expect(preview.subject).toMatch(/^Resumen semanal de Mi Óptica: del \d+/);
    expect(preview.body).toMatch(/Clientes nuevos: \d+ \(semana anterior: \d+\)/);
    expect(preview.body).toMatch(/Llamadas pendientes en «Por llamar»: \d+/);
    expect(preview.monday).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const sent = (await owner.post('/messages/weekly-summary').expect(201)).body;
    expect(sent).toMatchObject({ queued: 1 });
    expect(sent.sent).toBeGreaterThanOrEqual(1);
    const [m] = await api.prisma.message.findMany({ where: { kind: 'weekly_summary' } });
    expect(m).toMatchObject({ channel: 'email', to: 'duena@example.com', status: 'sent', clientId: null, subject: preview.subject });
    // «Enviármelo ahora» lo manda otra vez aunque ya saliera.
    expect((await owner.post('/messages/weekly-summary').expect(201)).body.queued).toBe(1);
  });

  it('el reloj hace el seguimiento, envía y manda el resumen una vez por semana', async () => {
    const { MessagesService } = await import('../src/messages/messages.service.js');
    const clock = api.app.get(MessagesService);
    const c = await seed({ firstName: 'Reloj', ...examDue(4) });
    const waiting = await api.prisma.message.create({ data: { clientId: c.id, kind: 'ready', channel: 'sms', to: c.phone, body: 'Listos' } });
    await clock.tick();
    expect((await of(c.id, 'exam_reminder'))[0].status).toBe('sent');
    expect((await api.prisma.message.findUniqueOrThrow({ where: { id: waiting.id } })).status).toBe('sent');
    const weekly = () => api.prisma.message.count({ where: { kind: 'weekly_summary', dedupeKey: { startsWith: `weekly:${api.ids.owner}:` } } });
    expect(await weekly()).toBe(1);
    await clock.tick();
    expect(await weekly()).toBe(1);
    expect(await of(c.id, 'exam_reminder')).toHaveLength(1);
  });
});
