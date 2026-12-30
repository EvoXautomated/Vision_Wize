import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toDate } from '../src/common/normalize.js';
import { shopDate } from '../src/common/tz.js';
import { type Api, type Session, startApi, TEAM } from './setup/api.js';

let api: Api;
let owner: Session, reception: Session, ana: Session;
const DAY = 86_400_000;

beforeAll(async () => {
  api = await startApi();
  owner = await api.as('owner');
  reception = await api.as('reception');
  ana = await api.as('ana');
});
afterAll(() => api.close());

describe('ajustes', () => {
  it('todos los leen, con sus valores por defecto', async () => {
    const s = (await reception.get('/settings').expect(200)).body;
    expect(s).toMatchObject({
      business: { name: 'Mi Óptica', googleReviewUrl: '' }, examReminderMonths: 12, secondReminderDays: 15, appointmentMinutes: 30,
      messages: { sendFromHour: 9, sendToHour: 20, smsPlainText: true, enabled: { review: true } }, permissions: {},
    });
    expect(Object.keys(s.messages.templates)).toHaveLength(8);
    // Cada texto tiene su versión en inglés, con las mismas claves.
    expect(Object.keys(s.messages.templatesEn).sort()).toEqual(Object.keys(s.messages.templates).sort());
    expect(s.business).toMatchObject({ privacyUrl: '', termsUrl: '' });
  });

  it('solo el dueño los cambia, y queda registrado', async () => {
    await reception.put('/settings', { examReminderMonths: 6 }).expect(403);
    const s = (await owner.put('/settings', { business: { name: 'Óptica Central', phone: '305-555-0100' }, secondReminderDays: 0, messages: { signature: 'Óptica Central' } }).expect(200)).body;
    expect(s.business).toMatchObject({ name: 'Óptica Central', phone: '305-555-0100', address: '' });
    expect(s.secondReminderDays).toBe(0);
    expect((await ana.get('/settings').expect(200)).body.business.name).toBe('Óptica Central');
    const logs = await api.prisma.auditLog.findMany({ where: { entity: 'setting' } });
    expect(logs.map((l) => l.entityId).sort()).toEqual(['business', 'messages', 'secondReminderDays']);
    expect(logs.every((l) => l.actorId === api.ids.owner)).toBe(true);
    // La firma nueva sale en el texto de consentimiento.
    expect((await reception.get('/clients/consent-texts').expect(200)).body.email).toContain('Óptica Central');
  });

  it('los enlaces de privacidad y términos llegan a donde se pide el consentimiento', async () => {
    const business = { name: 'Óptica Central', phone: '305-555-0100' };
    const legal = { privacyUrl: 'https://legal.example.com/privacidad', termsUrl: 'https://legal.example.com/terminos' };
    await owner.put('/settings', { business: { ...business, ...legal } }).expect(200);
    const shown = (await reception.get('/clients/consent-texts').expect(200)).body;
    expect(shown.legal).toEqual(legal);
    // Sin firma propia, el consentimiento lleva el nombre de la óptica; con ella, el mismo que firma los mensajes.
    await owner.put('/settings', { messages: { signature: '' } }).expect(200);
    expect((await reception.get('/clients/consent-texts').expect(200)).body.smsPromo).toMatch(/^Acepto recibir mensajes de texto de Óptica Central con promociones/);
    await owner.put('/settings', { messages: { signature: 'Central' } }).expect(200);
    expect((await reception.get('/clients/consent-texts').expect(200)).body.smsPromo).toMatch(/^Acepto recibir mensajes de texto de Central con promociones/);
    expect((await api.kiosk('get', '/kiosk/config').expect(200)).body.legal).toEqual(legal);
    await owner.put('/settings', { messages: { templatesEn: { inventada: 'x' } } }).expect(400);
    await owner.put('/settings', { business }).expect(200);
  });

  it('rechaza valores que no valen, sin guardar nada a medias', async () => {
    const cases: [object, string][] = [
      [{ colorFavorito: 'azul' }, 'Ajuste desconocido: colorFavorito'],
      [{ examReminderMonths: 0 }, 'Los meses de revisión deben ser un número entero entre 1 y 60'],
      [{ examReminderMonths: '12' }, 'Los meses de revisión deben ser un número entero entre 1 y 60'],
      [{ secondReminderDays: 400 }, 'Los días del segundo aviso deben ser un número entero entre 0 y 365'],
      [{ appointmentMinutes: 2 }, 'La duración de la cita debe estar entre 5 y 240 minutos'],
      [{ business: 'Mi Óptica' }, 'business debe ser un objeto'],
      [{ business: { nombre: 'x' } }, 'Dato de la óptica desconocido: nombre'],
      [{ business: { name: 'x'.repeat(201) } }, 'Los datos de la óptica deben ser textos de hasta 200 caracteres'],
      [{ messages: { color: 1 } }, 'Ajuste de mensajes desconocido: color'],
      [{ messages: { enabled: { promo: true } } }, 'Los mensajes activos no son válidos'],
      [{ messages: { sendToHour: 25 } }, 'El horario de envío debe ir de 0 a 24 horas'],
      [{ messages: { smsPlainText: 'sí' } }, 'smsPlainText debe ser verdadero o falso'],
      [{ messages: { signature: 'x'.repeat(61) } }, 'La firma debe ser un texto de hasta 60 caracteres'],
      [{ messages: { templates: { ready: 'x'.repeat(1001) } } }, 'Las plantillas deben ser textos de hasta 1000 caracteres'],
      [{ permissions: { 'users.manage': ['reception'] } }, 'Permiso no válido: users.manage'],
      [{ permissions: { 'clients.export': ['jefa'] } }, 'Permiso no válido: clients.export'],
    ];
    for (const [body, message] of cases) {
      const res = await owner.put('/settings', body).expect(400);
      expect(res.body.message).toBe(message);
    }
    const mixed = await owner.put('/settings', { appointmentMinutes: 60, examReminderMonths: 99 }).expect(400);
    expect(mixed.body.message).toMatch(/meses de revisión/);
    expect((await owner.get('/settings').expect(200)).body.appointmentMinutes).toBe(30);
  });

  it('los mensajes de error salen en el idioma de la app', async () => {
    const res = await owner.put('/settings', { appointmentMinutes: 2 }).set('accept-language', 'en').expect(400);
    expect(res.body.message).not.toMatch(/duración/);
    expect(res.body.message).toMatch(/5.*240/);
  });
});

describe('permisos por rol', () => {
  it('el dueño abre y cierra permisos, salvo los que son solo suyos', async () => {
    await reception.get('/clients/export.csv').expect(403);
    await owner.put('/settings', { permissions: { 'clients.export': ['reception'], 'clients.merge': ['reception'], 'appointments.write': [] } }).expect(200);
    await reception.get('/clients/export.csv').expect(200);
    const grants = (await reception.get('/auth/me').expect(200)).body.grants;
    expect(grants).toEqual(expect.arrayContaining(['clients.export', 'clients.merge']));
    expect(grants).not.toContain('appointments.write');
    await reception.post('/appointments', { clientId: 'x', startsAt: new Date().toISOString() }).expect(403);
    // Ni con todos los permisos abiertos llega a lo que es solo del dueño.
    await reception.get('/dashboard').expect(403);
    await reception.post('/clients/import', { rows: [] }).expect(403);
    await reception.post('/tags', { name: 'x' }).expect(403);
    await reception.get('/devices').expect(403);

    await owner.put('/settings', { permissions: {} }).expect(200);
    await reception.get('/clients/export.csv').expect(403);
    expect((await owner.get('/auth/me').expect(200)).body.grants).toHaveLength(13);
  });
});

describe('etiquetas', () => {
  it('se crean, se renombran y se borran quitándolas de los clientes', async () => {
    await ana.post('/tags', { name: 'Deportistas' }).expect(403);
    const tag = (await owner.post('/tags', { name: '  Deportistas ', color: 'blue' }).expect(201)).body;
    expect(tag).toMatchObject({ name: 'Deportistas', color: 'blue' });
    const dup = await owner.post('/tags', { name: 'Deportistas' }).expect(409);
    expect(dup.body.message).toBe('Ese valor ya existe');
    await owner.post('/tags', { name: '' }).expect(400);
    await owner.post('/tags', { name: 'x'.repeat(41) }).expect(400);

    const c = (await ana.post('/clients', { firstName: 'Con', lastName: 'Etiqueta', tags: ['deportistas', 'Progresivos'] }).expect(201)).body;
    expect(c.tags.map((t: { name: string }) => t.name).sort()).toEqual(['Deportistas', 'Progresivos']);
    expect((await ana.get('/tags').expect(200)).body).toEqual([
      { id: tag.id, name: 'Deportistas', color: 'blue', clients: 1 },
      expect.objectContaining({ name: 'Progresivos', clients: 1 }),
    ]);

    const renamed = (await owner.patch(`/tags/${tag.id}`, { name: 'Deporte', color: 'green' }).expect(200)).body;
    expect(renamed).toMatchObject({ name: 'Deporte', color: 'green' });
    const missing = await owner.patch('/tags/no-existe', { name: 'x' }).expect(404);
    expect(missing.body.message).toBe('No encontrado');

    await owner.delete(`/tags/${tag.id}`).expect(204);
    await owner.delete(`/tags/${tag.id}`).expect(404);
    const after = (await ana.get(`/clients/${c.id}`).expect(200)).body;
    expect(after.tags.map((t: { name: string }) => t.name)).toEqual(['Progresivos']);
  });
});

describe('panel del dueño', () => {
  it('cuenta clientes, visitas, revisiones, citas y mensajes', async () => {
    const p = api.prisma;
    await p.clientTag.deleteMany({});
    await p.client.deleteMany({});
    await p.tag.deleteMany({});
    const today = toDate(shopDate())!;
    const mk = (firstName: string, data: object = {}) =>
      p.client.create({ data: { firstName, lastName: 'Panel', searchKey: `${firstName} panel`.toLowerCase(), ...data } as never });
    const overdue = await mk('Vencida', { nextExamDue: new Date(today.getTime() - 5 * DAY), sellerId: api.ids.ana });
    const soon = await mk('Pronto', { nextExamDue: new Date(today.getTime() + 10 * DAY), sellerId: api.ids.ana });
    const old = await mk('Antigua', { createdAt: new Date(Date.now() - 70 * DAY), unsubscribedAt: new Date(), sellerId: api.ids.luz });
    await mk('Borrada', { deletedAt: new Date(), nextExamDue: new Date(today.getTime() - 5 * DAY) });
    const vip = await p.tag.create({ data: { name: 'VIP', color: 'amber' } });
    await p.tag.create({ data: { name: 'Sin usar' } });
    await p.clientTag.createMany({ data: [overdue, soon].map((c) => ({ clientId: c.id, tagId: vip.id })) });

    const now = Date.now();
    await p.visit.createMany({
      data: [
        { clientId: overdue.id, status: 'delivered', deliveredAt: new Date(now), sellerId: api.ids.ana },
        { clientId: soon.id, status: 'sale', sellerId: api.ids.ana },
        { clientId: old.id, status: 'cancelled' },
        { clientId: old.id, status: 'delivered', createdAt: new Date(now - 65 * DAY), deliveredAt: new Date(now - 64 * DAY), sellerId: api.ids.luz },
      ],
    });
    const appt = (clientId: string, days: number, status: string) => ({ clientId, startsAt: new Date(now + days * DAY), durationMin: 30, status: status as never, createdById: api.ids.owner });
    await p.appointment.createMany({
      data: [appt(soon.id, 2, 'scheduled'), appt(soon.id, 3, 'confirmed'), appt(soon.id, 4, 'cancelled'), appt(soon.id, 20, 'scheduled'), appt(old.id, -3, 'arrived'), appt(old.id, -4, 'arrived'), appt(old.id, -5, 'arrived'), appt(old.id, -6, 'no_show')],
    });
    const msg = (status: string, channel = 'sms', createdAt = new Date()) => ({ clientId: soon.id, kind: 'ready' as const, channel: channel as never, status: status as never, body: 'x', createdAt });
    await p.message.deleteMany({});
    await p.message.createMany({
      data: [msg('sent'), msg('delivered'), msg('delivered', 'email'), msg('failed'), msg('queued'), msg('queued', 'call'), msg('queued', 'call'), msg('sent', 'sms', new Date(now - 40 * DAY))],
    });

    const d = (await owner.get('/dashboard').expect(200)).body;
    expect(d.date).toBe(shopDate());
    expect(d.clients.total).toBe(3);
    expect(d.exams).toEqual({ overdue: 1, dueNextMonth: 1 });
    expect(d.appointments).toEqual({ next7Days: 2, noShowRate30: 0.25 });
    expect(d.messages).toEqual({ sent30: 3, delivered30: 2, failed30: 1, pending: 1, pendingCalls: 2, unsubscribed30: 1 });
    expect(d.tags).toEqual([{ name: 'VIP', color: 'amber', clients: 2 }, { name: 'Sin usar', color: 'slate', clients: 0 }]);
    expect(d.visits.weekly).toHaveLength(8);
    expect(d.visits.weekly.at(-1).visits).toBeGreaterThanOrEqual(1);
    expect(d.visits.weekly.reduce((sum: number, w: { visits: number }) => sum + w.visits, 0)).toBe(2);
    expect(d.sellers.map((s: { fullName: string }) => s.fullName)).toEqual([TEAM.ana.fullName, TEAM.luz.fullName]);

    // Lo que depende de «este mes» se cuenta aparte: a principios de mes cambia.
    const monthStart = new Date(`${shopDate().slice(0, 8)}01T00:00:00Z`).getTime();
    const expectNew = [overdue, soon, old].filter((c) => c.createdAt.getTime() >= monthStart + DAY).length;
    if (new Date(today).getUTCDate() > 2) {
      expect(d.clients.newThisMonth).toBe(expectNew);
      expect(d.visits).toMatchObject({ thisMonth: 2, deliveredThisMonth: 1 });
      expect(d.sellers[0]).toMatchObject({ deliveredThisMonth: 1, newClientsThisMonth: 2 });
      expect(d.sellers[1]).toMatchObject({ deliveredThisMonth: 0, newClientsThisMonth: 0 });
    }
  });

  it('sin citas pasadas no inventa una tasa de ausencias', async () => {
    await api.prisma.appointment.deleteMany({});
    const d = (await owner.get('/dashboard').expect(200)).body;
    expect(d.appointments).toEqual({ next7Days: 0, noShowRate30: null });
  });

  it('solo lo ve el dueño', async () => {
    await reception.get('/dashboard').expect(403);
    await ana.get('/dashboard').expect(403);
  });
});

describe('errores de la API', () => {
  it('siempre responde { message }, también ante peticiones mal formadas', async () => {
    const missing = await owner.get('/no-existe').expect(404);
    expect(missing.body).toEqual({ message: expect.any(String) });
    const broken = await api.anon('post', '/auth/login').set('content-type', 'application/json').send('{"userId": ');
    expect(broken.status).toBe(400);
    expect(broken.body).toEqual({ message: expect.any(String) });
    const big = await owner.post('/clients/import', { rows: [{ Nombre: 'x'.repeat(6 * 1024 * 1024) }] });
    expect(big.status).toBe(413);
    // Los campos de más se descartan en silencio (lista blanca).
    const extra = await owner.post('/tags', { name: 'Con extra', admin: true }).expect(201);
    expect(extra.body).not.toHaveProperty('admin');
  });

  it('un fallo inesperado no filtra detalles y cuenta para la salud', async () => {
    const original = api.prisma.tag.findMany.bind(api.prisma.tag);
    (api.prisma.tag as { findMany: unknown }).findMany = () => Promise.reject(new Error('conexión perdida con 10.0.0.5:5432'));
    try {
      const res = await owner.get('/tags').expect(500);
      expect(res.body).toEqual({ message: 'Error interno del servidor' });
      const en = await owner.get('/tags').set('accept-language', 'en').expect(500);
      expect(JSON.stringify(en.body)).not.toMatch(/10\.0\.0\.5|conexión/);
    } finally {
      (api.prisma.tag as { findMany: unknown }).findMany = original;
    }
    await owner.get('/tags').expect(200);
    expect((await api.raw('get', '/health/deep')).body.checks.errors).toBe('ok');
  });

  it('las cabeceras de seguridad van en todas las respuestas', async () => {
    const res = await api.raw('get', '/health').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
