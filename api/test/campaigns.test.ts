import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { shopDate } from '../src/common/tz.js';
import { type Api, type Session, startApi } from './setup/api.js';

let api: Api;
let owner: Session, reception: Session;
const id: Record<string, string> = {};
const DAY = 86_400_000;

type Body = Record<string, unknown>;
const client = async (key: string, data: Body) => {
  // Las campañas por SMS salen con el permiso de promociones: quien da el de SMS aquí da los dos, salvo que se diga otra cosa.
  id[key] = (await owner.post('/clients', { firstName: key, lastName: 'Campaña', ...(data.smsConsent ? { smsPromoConsent: true } : {}), ...data }).expect(201)).body.id;
};
const preview = async (segment: Body, channel = 'sms') => (await owner.post('/campaigns/preview', { channel, segment }).expect(200)).body;
/**
 * El envío sigue en segundo plano: espera a que no quede nada en cola ni a medio enviar.
 * `flush` reserva cada mensaje marcándolo «sent» antes de entregarlo, y solo al terminar
 * le pone el texto definitivo y el resultado (aquí, el aviso de modo prueba): entre medias
 * ya no está en cola, pero aún no lleva ni proveedor ni aviso.
 */
const drained = async (campaignId: string) => {
  for (let i = 0; i < 100; i++) {
    const pending = await api.prisma.message.count({
      where: { campaignId, OR: [{ status: 'queued' }, { status: 'sent', providerId: null, error: null }] },
    });
    if (!pending) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('La campaña no terminó de enviarse');
};

beforeAll(async () => {
  api = await startApi();
  owner = await api.as('owner');
  reception = await api.as('reception');
  await owner.put('/settings', { messages: { sendFromHour: 0, sendToHour: 24 } }).expect(200);
  const month = shopDate().slice(5, 7);
  const otherMonth = month === '06' ? '07' : '06';
  await client('Alba', { phone: '3055558001', smsConsent: true, tags: ['VIP'], sellerId: api.ids.ana, birthDate: `1990-${month}-10`, email: 'alba@example.com', emailConsent: true });
  await client('Berta', { phone: '3055558002', smsConsent: true, tags: ['VIP'], sellerId: api.ids.luz, unsubscribed: undefined, birthDate: `1991-${otherMonth}-10` });
  await owner.patch(`/clients/${id.Berta}`, { unsubscribed: true }).expect(200);
  await client('Carla', { phone: '3055558003', tags: ['VIP'] });
  await client('Dora', { phone: '3055558004', smsConsent: true, contactPref: 'none' });
  await client('Elsa', { phone: '3055558005', smsConsent: true, priorExamAt: '2024-01-15' });
  await client('Flor', { phone: '3055558006', smsConsent: true });
  await api.prisma.client.update({ where: { id: id.Flor }, data: { createdAt: new Date(Date.now() - 240 * DAY) } });
  await client('Gema', { phone: '3055558007', smsConsent: true });
  await owner.delete(`/clients/${id.Gema}`).expect(204);
});
afterAll(() => api.close());

describe('a quién llega', () => {
  it('cuenta el grupo, a cuántos se puede escribir y por qué no al resto', async () => {
    expect(await preview({})).toEqual({ matched: 6, reachable: 3, unsubscribed: 1, noConsent: 2, sample: ['Alba Campaña', 'Elsa Campaña', 'Flor Campaña'] });
    expect(await preview({}, 'email')).toMatchObject({ matched: 6, reachable: 1, sample: ['Alba Campaña'] });
    expect((await owner.post('/campaigns/preview', { channel: 'sms' }).expect(200)).body.matched).toBe(6);
  });

  it('filtra por etiqueta, vendedora, cumpleaños, revisión vencida e inactividad', async () => {
    expect(await preview({ tags: ['vip'] })).toMatchObject({ matched: 3, reachable: 1, unsubscribed: 1, noConsent: 1 });
    expect(await preview({ sellerId: api.ids.ana })).toMatchObject({ matched: 1, reachable: 1 });
    expect(await preview({ sellerId: 'none' })).toMatchObject({ matched: 4, reachable: 2 });
    expect(await preview({ birthdayMonth: true })).toMatchObject({ matched: 1, sample: ['Alba Campaña'] });
    expect(await preview({ examOverdue: true })).toMatchObject({ matched: 1, sample: ['Elsa Campaña'] });
    expect(await preview({ inactiveMonths: 6 })).toMatchObject({ matched: 1, sample: ['Flor Campaña'] });
    // Los filtros se combinan.
    expect(await preview({ tags: ['VIP'], sellerId: api.ids.luz })).toMatchObject({ matched: 1, reachable: 0 });
    expect(await preview({ tags: ['VIP'], examOverdue: true })).toMatchObject({ matched: 0, reachable: 0, sample: [] });

    // Con una visita reciente deja de estar inactiva.
    await api.prisma.visit.create({ data: { clientId: id.Flor } });
    expect((await preview({ inactiveMonths: 6 })).matched).toBe(0);
  });

  it('valida el canal y el grupo', async () => {
    await owner.post('/campaigns/preview', { channel: 'call', segment: {} }).expect(400);
    await owner.post('/campaigns/preview', { channel: 'sms', segment: { inactiveMonths: 0 } }).expect(400);
    await owner.post('/campaigns/preview', { channel: 'sms', segment: { tags: 'VIP' } }).expect(400);
  });
});

describe('campañas', () => {
  let sms: { id: string };

  it('solo las prepara quien tiene permiso', async () => {
    await reception.get('/campaigns').expect(403);
    await reception.post('/campaigns', { name: 'x', channel: 'sms', body: 'x' }).expect(403);
    await owner.put('/settings', { permissions: { 'campaigns.send': ['reception'] } }).expect(200);
    expect((await reception.get('/campaigns').expect(200)).body).toEqual([]);
    await owner.put('/settings', { permissions: {} }).expect(200);
    await reception.get('/campaigns').expect(403);
  });

  it('guarda, corrige y borra borradores', async () => {
    const noSubject = await owner.post('/campaigns', { name: 'Correo', channel: 'email', body: 'Hola' }).expect(400);
    expect(noSubject.body.message).toBe('El correo necesita un asunto');
    await owner.post('/campaigns', { name: 'Llamadas', channel: 'call', body: 'Hola' }).expect(400);
    await owner.post('/campaigns', { name: '', channel: 'sms', body: 'Hola' }).expect(400);
    await owner.post('/campaigns', { name: 'Larga', channel: 'sms', body: 'x'.repeat(2001) }).expect(400);

    sms = (await owner.post('/campaigns', { name: '  Promo de invierno ', channel: 'sms', body: ' Hola {nombre}, 2x1 en {optica}. ', segment: { tags: ['Nadie'] } }).expect(201)).body;
    expect(sms).toMatchObject({ name: 'Promo de invierno', body: 'Hola {nombre}, 2x1 en {optica}.', status: 'draft', subject: null, sentAt: null, segment: { tags: ['Nadie'] } });

    const empty = await owner.post(`/campaigns/${sms.id}/send`).expect(400);
    expect(empty.body.message).toBe('No hay nadie a quien enviar en este grupo');
    const updated = (await owner.patch(`/campaigns/${sms.id}`, { name: 'Promo de invierno', channel: 'sms', body: 'Hola {nombre}, 2x1 en {optica}.', segment: { tags: ['VIP'] } }).expect(200)).body;
    expect(updated.segment).toEqual({ tags: ['VIP'] });

    const trash = (await owner.post('/campaigns', { name: 'Para borrar', channel: 'sms', body: 'x' }).expect(201)).body;
    await owner.delete(`/campaigns/${trash.id}`).expect(204);
    await owner.delete(`/campaigns/${trash.id}`).expect(404);
    await owner.patch('/campaigns/no-existe', { name: 'x', channel: 'sms', body: 'x' }).expect(404);
    await owner.post('/campaigns/no-existe/send').expect(404);
    expect((await owner.get('/campaigns').expect(200)).body.map((c: { name: string }) => c.name)).toEqual(['Promo de invierno']);
    expect(await api.prisma.auditLog.count({ where: { entity: 'campaign', actorId: api.ids.owner } })).toBe(4);
  });

  it('el envío de prueba no cuenta en los resultados', async () => {
    const ok = (await owner.post(`/campaigns/${sms.id}/test`, { to: '(305) 555-0000' }).expect(200)).body;
    expect(ok).toEqual({ ok: true, dryRun: true });
    const bad = await owner.post(`/campaigns/${sms.id}/test`, { to: '5550000' }).expect(400);
    expect(bad.body.message).toBe('Teléfono no válido');
    await owner.post(`/campaigns/${sms.id}/test`, { to: 'x' }).expect(400);
    expect(await api.prisma.message.count({ where: { campaignId: sms.id } })).toBe(0);
  });

  it('envía un mensaje a cada cliente alcanzable, una sola vez', async () => {
    const [first, second] = await Promise.all([owner.post(`/campaigns/${sms.id}/send`), owner.post(`/campaigns/${sms.id}/send`)]);
    // Un doble clic no la envía dos veces.
    expect([first.status, second.status].sort((a, b) => a - b)).toEqual([200, 400]);
    expect([first.body, second.body]).toContainEqual({ recipients: 1 });
    await drained(sms.id);

    const messages = await api.prisma.message.findMany({ where: { campaignId: sms.id } });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      clientId: id.Alba, kind: 'campaign', channel: 'sms', to: '13055558001', status: 'sent',
      body: 'Hola Alba, 2x1 en Mi Optica. Resp. STOP para darse de baja.',
    });

    for (const attempt of [
      owner.post(`/campaigns/${sms.id}/send`),
      owner.patch(`/campaigns/${sms.id}`, { name: 'Otra', channel: 'sms', body: 'x' }),
      owner.delete(`/campaigns/${sms.id}`),
    ]) {
      const res = await attempt;
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/ya se envió|enviada no se puede/);
    }
  });

  it('la campaña por correo lleva asunto y respeta el permiso de correo', async () => {
    const mail = (await owner.post('/campaigns', { name: 'Boletín', channel: 'email', subject: ' Novedades de diciembre ', body: 'Estimado/a {nombre}: ya llegó la nueva colección.' }).expect(201)).body;
    expect(mail.subject).toBe('Novedades de diciembre');
    const bad = await owner.post(`/campaigns/${mail.id}/test`, { to: 'no-es-correo' }).expect(400);
    expect(bad.body.message).toBe('Correo no válido');
    expect((await owner.post(`/campaigns/${mail.id}/test`, { to: 'Prueba@Example.com' }).expect(200)).body.ok).toBe(true);

    expect((await owner.post(`/campaigns/${mail.id}/send`).expect(200)).body).toEqual({ recipients: 1 });
    await drained(mail.id);
    const [m] = await api.prisma.message.findMany({ where: { campaignId: mail.id } });
    expect(m).toMatchObject({ channel: 'email', to: 'alba@example.com', subject: 'Novedades de diciembre', status: 'sent', body: 'Estimado/a Alba: ya llegó la nueva colección.' });
  });

  it('la lista muestra los resultados de cada campaña, bajas incluidas', async () => {
    await api.prisma.message.updateMany({ where: { campaignId: sms.id }, data: { status: 'delivered' } });
    await owner.patch(`/clients/${id.Alba}`, { unsubscribed: true }).expect(200);
    const list = (await owner.get('/campaigns').expect(200)).body;
    expect(list.map((c: { name: string }) => c.name)).toEqual(['Boletín', 'Promo de invierno']);
    expect(list[1]).toMatchObject({ status: 'sent', recipients: 1, stats: { queued: 0, sent: 1, delivered: 1, failed: 0, unsubscribed: 1 } });
    expect(list[1].sentAt).toEqual(expect.any(String));
    expect(list[0].stats).toMatchObject({ sent: 1, delivered: 0, unsubscribed: 1 });
    const titles = (await owner.get(`/clients/${id.Alba}/timeline`).expect(200)).body.map((i: { title: string }) => i.title);
    expect(titles).toEqual(expect.arrayContaining([expect.stringMatching(/^Campaña \(sms\)/), expect.stringMatching(/^Campaña \(email\)/)]));
  });
});
