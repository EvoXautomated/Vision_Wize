import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addMonths, toDate, ymd } from '../src/common/normalize.js';
import { shopDate } from '../src/common/tz.js';
import { type Api, type Session, startApi, TEAM } from './setup/api.js';

let api: Api;
let owner: Session, reception: Session, doctor: Session, ana: Session, luz: Session;
let n = 0;
/** Teléfono distinto en cada llamada. */
const phone = () => `305555${String(1000 + n++)}`;

beforeAll(async () => {
  api = await startApi();
  owner = await api.as('owner');
  reception = await api.as('reception');
  doctor = await api.as('doctor');
  ana = await api.as('ana');
  luz = await api.as('luz');
});
afterAll(() => api.close());

type Body = Record<string, unknown>;
const create = async (s: Session, data: Body) => (await s.post('/clients', { lastName: 'Prueba', ...data }).expect(201)).body;
const names = (body: { items: { fullName: string }[] }) => body.items.map((c) => c.fullName);

describe('alta de clientes', () => {
  it('guarda los datos limpios y el consentimiento con su texto', async () => {
    const res = await reception.post('/clients', {
      firstName: '  María ', lastName: ' González ', phone: '(305) 555-0101', email: ' Maria@Example.COM',
      birthDate: '1985-04-12', address: ' Calle 8 ', smsConsent: true, emailConsent: false, tags: ['VIP', ' vip ', 'Niño'], source: ' Vecina ',
    });
    // Un correo con espacios no pasa la validación.
    expect(res.status).toBe(400);
    const c = await create(reception, {
      firstName: '  María ', lastName: ' González ', phone: '(305) 555-0101', email: 'Maria@Example.COM',
      birthDate: '1985-04-12', address: ' Calle 8 ', smsConsent: true, emailConsent: false, tags: ['VIP', ' vip ', 'Niño'], source: ' Vecina ',
    });
    expect(c).toMatchObject({
      firstName: 'María', lastName: 'González', fullName: 'María González', phone: '13055550101', email: 'maria@example.com',
      birthDate: '1985-04-12', address: 'Calle 8', contactPref: 'sms', smsConsentSource: 'checkin', emailConsentAt: null,
      seller: null, source: 'Vecina', lastExamAt: null, nextExamDue: null,
    });
    expect(c.smsConsentAt).toEqual(expect.any(String));
    expect(c.smsConsentText).toMatch(/^Acepto recibir mensajes de texto de Visionwize Optical/);
    expect(c.tags.map((t: { name: string }) => t.name).sort()).toEqual(['Niño', 'VIP']);
    const log = await api.prisma.auditLog.findFirstOrThrow({ where: { entityId: c.id, action: 'create' } });
    expect(log).toMatchObject({ actorId: api.ids.reception, changes: { smsConsent: true, emailConsent: false } });
  });

  it('guarda el texto de consentimiento en el idioma de la app', async () => {
    const res = await reception.post('/clients', { firstName: 'John', lastName: 'Smith', emailConsent: true, email: 'john@example.com' }).set('accept-language', 'en').expect(201);
    expect(res.body.emailConsentText).toMatch(/^I agree to receive emails from Visionwize Optical/);
    const texts = await reception.get('/clients/consent-texts').expect(200);
    expect(texts.body.sms).toMatch(/Responda STOP para darse de baja, HELP para recibir ayuda\.\nTérminos: /);
    const en = await reception.get('/clients/consent-texts').set('accept-language', 'en-US,en;q=0.9').expect(200);
    expect(en.body.sms).toMatch(/Reply STOP to opt out, HELP for help\.\nTerms: /);
    // Junto a los textos van los enlaces legales que puso el dueño.
    expect(texts.body.legal).toEqual({ privacyUrl: '', termsUrl: '' });
  });

  it('el permiso de promociones por SMS se guarda aparte, y el idioma de los mensajes se elige', async () => {
    const c = await create(reception, { firstName: 'Promo', lastName: 'Aparte', phone: phone(), smsConsent: true });
    expect(c).toMatchObject({ smsPromoConsentAt: null, lang: 'es' });
    const on = (await reception.patch(`/clients/${c.id}`, { smsPromoConsent: true, lang: 'en' }).expect(200)).body;
    expect(on).toMatchObject({ smsPromoConsentSource: 'edit', lang: 'en', smsConsentSource: 'checkin' });
    expect(on.smsPromoConsentText).toMatch(/^Acepto recibir mensajes de texto de Visionwize Optical con promociones/);
    const off = (await reception.patch(`/clients/${c.id}`, { smsConsent: false }).expect(200)).body;
    expect(off).toMatchObject({ smsConsentAt: null, smsPromoConsentSource: 'edit' });
    await reception.patch(`/clients/${c.id}`, { lang: 'fr' }).expect(400);
  });

  it('valida nombre, correo, fecha y teléfono', async () => {
    await reception.post('/clients', { firstName: 'Sin apellido' }).expect(400);
    const mail = await reception.post('/clients', { firstName: 'A', lastName: 'B', email: 'no-es-correo' }).expect(400);
    expect(mail.body.message).toContain('Correo no válido');
    const date = await reception.post('/clients', { firstName: 'A', lastName: 'B', birthDate: '12/04/1985' }).expect(400);
    expect(date.body.message).toContain('Fecha con formato aaaa-mm-dd');
    const tel = await reception.post('/clients', { firstName: 'A', lastName: 'B', phone: '555' }).expect(400);
    expect(tel.body.message).toBe('Teléfono no válido');
    await reception.post('/clients', { firstName: 'A', lastName: 'B', contactPref: 'paloma' }).expect(400);
  });

  it('no guarda campos que no son de la ficha (graduaciones, diagnósticos)', async () => {
    const c = await create(reception, { firstName: 'Campos', lastName: 'Extraños', graduacion: '-2.50', diagnosis: 'miopía', lastExamAt: '2020-01-01' });
    expect(c).not.toHaveProperty('graduacion');
    expect(c.lastExamAt).toBeNull();
    const row = await api.prisma.client.findUniqueOrThrow({ where: { id: c.id } });
    expect(JSON.stringify(row)).not.toMatch(/-2\.50|miop/);
  });

  it('a una vendedora se le asigna su cliente; el doctor no da de alta', async () => {
    const c = await create(ana, { firstName: 'Cliente', lastName: 'De Ana', phone: phone() });
    expect(c.seller).toMatchObject({ id: api.ids.ana, fullName: TEAM.ana.fullName });
    await doctor.post('/clients', { firstName: 'No', lastName: 'Puede' }).expect(403);
  });

  it('la fecha de un examen anterior solo la pone quien puede', async () => {
    const denied = await reception.post('/clients', { firstName: 'Con', lastName: 'Examen', priorExamAt: '2026-01-15' }).expect(403);
    expect(denied.body.message).toBe('No puedes poner la fecha del examen');
    const c = await create(owner, { firstName: 'Con', lastName: 'Examen', priorExamAt: '2026-01-15' });
    expect(c).toMatchObject({ priorExamAt: '2026-01-15', lastExamAt: '2026-01-15', nextExamDue: '2027-01-15' });
  });

  it('un vendedor o médico que no existe da un error claro', async () => {
    const res = await reception.post('/clients', { firstName: 'Mal', lastName: 'Vendedor', sellerId: 'no-existe' }).expect(400);
    expect(res.body.message).toBe('La persona o el registro indicado no existe');
  });
});

describe('duplicados', () => {
  it('avisa por teléfono, correo o nombre y deja forzar el alta', async () => {
    const tel = phone();
    const first = await create(reception, { firstName: 'Dúplica', lastName: 'Primera', phone: tel, email: 'dup@example.com' });
    const byPhone = await reception.post('/clients', { firstName: 'Otra', lastName: 'Persona', phone: `+1 ${tel}` }).expect(409);
    expect(byPhone.body.message).toBe('Puede que este cliente ya exista');
    expect(byPhone.body.duplicates).toHaveLength(1);
    expect(byPhone.body.duplicates[0]).toMatchObject({ id: first.id, matches: ['phone'] });
    const byMail = await reception.post('/clients', { firstName: 'Otra', lastName: 'Persona', email: 'DUP@example.com' }).expect(409);
    expect(byMail.body.duplicates[0].matches).toEqual(['email']);
    // Por nombre, sin importar mayúsculas ni tildes.
    const byName = await reception.post('/clients', { firstName: ' duplica', lastName: 'PRIMERA ' }).expect(409);
    expect(byName.body.duplicates[0].matches).toEqual(['name']);
    const accent = await reception.get('/clients/duplicates?firstName=D%C3%9APLICA&lastName=primera').expect(200);
    expect(accent.body.map((d: { id: string }) => d.id)).toEqual([first.id]);
    expect(byName.body.duplicates.map((d: { id: string }) => d.id)).toEqual([first.id]);

    const check = await reception.get(`/clients/duplicates?phone=${tel}&firstName=Dúplica&lastName=Primera`).expect(200);
    expect(check.body[0].matches).toEqual(['phone', 'name']);
    expect((await reception.get('/clients/duplicates').expect(200)).body).toEqual([]);
    expect((await reception.get(`/clients/duplicates?phone=${tel}&excludeId=${first.id}`).expect(200)).body).toEqual([]);

    const forced = await create(reception, { firstName: 'Dúplica', lastName: 'Primera', force: true });
    expect(forced.id).not.toBe(first.id);
  });

  it('de la ficha de otra vendedora solo dice que existe y de quién es', async () => {
    const tel = phone();
    const mine = await create(ana, { firstName: 'Reservada', lastName: 'De Ana', phone: tel, email: 'reservada@example.com', address: 'Su casa' });
    const res = await luz.post('/clients', { firstName: 'Nueva', lastName: 'De Luz', phone: tel }).expect(409);
    expect(res.body.duplicates[0]).toMatchObject({
      id: mine.id, fullName: 'Reservada De Ana', restricted: true, phone: null, email: null, address: null, matches: ['phone'],
      seller: { fullName: TEAM.ana.fullName },
    });
  });
});

describe('visibilidad por vendedora', () => {
  it('la vendedora solo ve y toca sus clientes', async () => {
    const deAna = await create(ana, { firstName: 'Solo', lastName: 'Ana Ve', phone: phone() });
    const sinVendedora = await create(reception, { firstName: 'Sin', lastName: 'Vendedora', phone: phone() });
    await ana.get(`/clients/${deAna.id}`).expect(200);
    const hidden = await luz.get(`/clients/${deAna.id}`).expect(404);
    expect(hidden.body.message).toBe('Cliente no encontrado');
    await luz.get(`/clients/${sinVendedora.id}`).expect(404);
    await luz.patch(`/clients/${deAna.id}`, { address: 'x' }).expect(404);
    await luz.post(`/clients/${deAna.id}/notes`, { body: 'x' }).expect(404);
    await luz.get(`/clients/${deAna.id}/timeline`).expect(404);
    await luz.get(`/clients/${deAna.id}/visits`).expect(404);

    const forLuz = await luz.get('/clients?limit=200').expect(200);
    expect(forLuz.body.items.every((c: { seller: { id: string } | null }) => c.seller?.id === api.ids.luz)).toBe(true);
    const forReception = await reception.get('/clients?limit=200').expect(200);
    expect(names(forReception.body)).toEqual(expect.arrayContaining(['Solo Ana Ve', 'Sin Vendedora']));
    await doctor.get(`/clients/${deAna.id}`).expect(200);
  });

  it('el dueño puede dejar que las vendedoras lo vean todo', async () => {
    const c = await create(ana, { firstName: 'Compartida', lastName: 'Luego', phone: phone() });
    await luz.get(`/clients/${c.id}`).expect(404);
    await owner.put('/settings', { permissions: { 'clients.readAll': ['reception', 'doctor', 'seller'] } }).expect(200);
    await luz.get(`/clients/${c.id}`).expect(200);
    await owner.put('/settings', { permissions: {} }).expect(200);
    await luz.get(`/clients/${c.id}`).expect(404);
  });
});

describe('búsqueda y filtros', () => {
  let ids: Record<string, string>;
  beforeAll(async () => {
    const today = toDate(shopDate())!;
    const months = (m: number) => ymd(addMonths(today, m))!;
    const a = await create(owner, { firstName: 'Zoé', lastName: 'Ñandú Búsqueda', phone: '7865550001', email: 'zoe.busca@example.com', tags: ['Lentes de contacto'], priorExamAt: months(-13) });
    const b = await create(owner, { firstName: 'Zacarías', lastName: 'Búsqueda', phone: '7865550002', sellerId: api.ids.luz, priorExamAt: `${months(-12).slice(0, 8)}28` > months(-12) ? months(-12) : months(-12) });
    const c = await create(owner, { firstName: 'Zulema', lastName: 'Búsqueda', email: 'zulema@otro.example', priorExamAt: ymd(new Date(addMonths(today, -12).getTime() + 10 * 86_400_000)) });
    ids = { a: a.id, b: b.id, c: c.id };
  });

  it('busca por nombre sin tildes, en cualquier orden', async () => {
    expect(names((await owner.get('/clients?q=nandu%20zoe').expect(200)).body)).toEqual(['Zoé Ñandú Búsqueda']);
    const all = (await owner.get('/clients?q=BUSQUEDA').expect(200)).body;
    expect(all.total).toBe(3);
    expect((await owner.get('/clients?q=nadie-se-llama-asi').expect(200)).body).toEqual({ items: [], total: 0 });
  });

  it('busca por teléfono, correo o etiqueta', async () => {
    expect(names((await owner.get('/clients?q=(786)%20555-0002').expect(200)).body)).toEqual(['Zacarías Búsqueda']);
    expect(names((await owner.get('/clients?q=786555').expect(200)).body).sort()).toEqual(['Zacarías Búsqueda', 'Zoé Ñandú Búsqueda']);
    expect(names((await owner.get('/clients?q=ZULEMA@otro').expect(200)).body)).toEqual(['Zulema Búsqueda']);
    expect(names((await owner.get('/clients?q=lentes%20de%20contacto').expect(200)).body)).toEqual(['Zoé Ñandú Búsqueda']);
    expect(names((await owner.get('/clients?q=busqueda&tag=LENTES%20DE%20CONTACTO').expect(200)).body)).toEqual(['Zoé Ñandú Búsqueda']);
  });

  it('filtra por vendedora y por revisión vencida o próxima', async () => {
    expect(names((await owner.get(`/clients?q=busqueda&sellerId=${api.ids.luz}`).expect(200)).body)).toEqual(['Zacarías Búsqueda']);
    expect(names((await owner.get('/clients?q=busqueda&sellerId=none').expect(200)).body).sort()).toEqual(['Zoé Ñandú Búsqueda', 'Zulema Búsqueda']);
    expect(names((await owner.get('/clients?q=busqueda&exam=overdue').expect(200)).body).sort()).toEqual(['Zacarías Búsqueda', 'Zoé Ñandú Búsqueda']);
    expect(names((await owner.get('/clients?q=busqueda&exam=due_soon').expect(200)).body)).toEqual(['Zulema Búsqueda']);
  });

  it('pagina y ordena por apellido', async () => {
    const page1 = (await owner.get('/clients?limit=2').expect(200)).body;
    const page2 = (await owner.get('/clients?limit=2&offset=2').expect(200)).body;
    expect(page1.items).toHaveLength(2);
    expect(page1.total).toBe(page2.total);
    expect(page1.total).toBeGreaterThan(4);
    const lastNames = [...page1.items, ...page2.items].map((c: { lastName: string }) => c.lastName);
    expect(lastNames).toEqual([...lastNames].sort((x, y) => x.localeCompare(y, 'en')));
    await owner.get('/clients?limit=0').expect(400);
    await owner.get('/clients?limit=500').expect(400);
    expect(ids.a).toBeTruthy();
  });
});

describe('edición', () => {
  it('cambia datos, consentimiento, baja y etiquetas, y lo deja en el historial', async () => {
    const c = await create(reception, { firstName: 'Edita', lastName: 'Antes', phone: phone(), smsConsent: true });
    const res = await reception.patch(`/clients/${c.id}`, {
      lastName: 'Después', address: '', email: 'Edita@Example.com', emailConsent: true, smsConsent: false, contactPref: 'email', tags: ['Nueva etiqueta'], unsubscribed: true,
    }).expect(200);
    expect(res.body).toMatchObject({
      fullName: 'Edita Después', address: null, email: 'edita@example.com', smsConsentAt: null, smsConsentText: null, emailConsentSource: 'edit', contactPref: 'email',
    });
    expect(res.body.unsubscribedAt).toEqual(expect.any(String));
    expect(res.body.tags.map((t: { name: string }) => t.name)).toEqual(['Nueva etiqueta']);
    expect(names((await reception.get('/clients?q=despues').expect(200)).body)).toContain('Edita Después');
    expect(names((await reception.get('/clients?q=antes').expect(200)).body)).not.toContain('Edita Después');

    // Volver a marcar un consentimiento ya dado no cambia su fecha.
    const again = await reception.patch(`/clients/${c.id}`, { emailConsent: true, unsubscribed: false }).expect(200);
    expect(again.body.emailConsentAt).toBe(res.body.emailConsentAt);
    expect(again.body.unsubscribedAt).toBeNull();

    const timeline = (await reception.get(`/clients/${c.id}/timeline`).expect(200)).body;
    const titles = timeline.map((i: { title: string }) => i.title);
    expect(titles).toContain('Ficha creada');
    const change = titles.find((t: string) => t.startsWith('Cambió ') && t.includes('apellido'));
    for (const field of ['correo', 'preferencia de aviso', 'consentimiento SMS', 'consentimiento de correo', 'baja de mensajes', 'etiquetas']) {
      expect(change).toContain(field);
    }
    expect(titles.join()).not.toMatch(/ConsentText|searchKey/);
    expect(timeline.find((i: { title: string }) => i.title === 'Ficha creada').by).toBe(TEAM.reception.fullName);
  });

  it('no deja poner el teléfono o el correo de otro cliente, salvo forzando', async () => {
    const tel = phone();
    await create(reception, { firstName: 'Dueño', lastName: 'Del Teléfono', phone: tel });
    const c = await create(reception, { firstName: 'Quiere', lastName: 'Ese Teléfono' });
    const res = await reception.patch(`/clients/${c.id}`, { phone: tel }).expect(409);
    expect(res.body.message).toBe('Ese teléfono o correo ya es de otro cliente');
    await reception.patch(`/clients/${c.id}`, { phone: '12' }).expect(400);
    const forced = await reception.patch(`/clients/${c.id}`, { phone: tel, force: true }).expect(200);
    expect(forced.body.phone).toBe(`1${tel}`);
    // Guardar su propio teléfono no es un duplicado de sí mismo… pero sí del otro.
    await reception.patch(`/clients/${c.id}`, { phone: '' }).expect(200);
  });

  it('la fecha del examen anterior mueve la próxima revisión', async () => {
    const c = await create(reception, { firstName: 'Examen', lastName: 'Anterior' });
    const denied = await reception.patch(`/clients/${c.id}`, { priorExamAt: '2026-03-31' }).expect(403);
    expect(denied.body.message).toBe('No puedes cambiar la fecha del examen');
    const set = await owner.patch(`/clients/${c.id}`, { priorExamAt: '2025-08-31' }).expect(200);
    expect(set.body).toMatchObject({ lastExamAt: '2025-08-31', nextExamDue: '2026-08-31' });
    const cleared = await owner.patch(`/clients/${c.id}`, { priorExamAt: null }).expect(200);
    expect(cleared.body).toMatchObject({ priorExamAt: null, lastExamAt: null, nextExamDue: null });
    const titles = (await owner.get(`/clients/${c.id}/timeline`).expect(200)).body.map((i: { title: string }) => i.title);
    expect(titles).toContain('Cambió fecha del examen anterior');
  });

  it('cambiar los meses de revisión mueve la de todos', async () => {
    const c = await create(owner, { firstName: 'Meses', lastName: 'Revisión', priorExamAt: '2026-01-31' });
    await owner.put('/settings', { examReminderMonths: 6 }).expect(200);
    expect((await owner.get(`/clients/${c.id}`).expect(200)).body.nextExamDue).toBe('2026-07-31');
    await owner.put('/settings', { examReminderMonths: 12 }).expect(200);
    expect((await owner.get(`/clients/${c.id}`).expect(200)).body.nextExamDue).toBe('2027-01-31');
  });
});

describe('notas', () => {
  it('se añaden a la ficha con su autor', async () => {
    const c = await create(ana, { firstName: 'Con', lastName: 'Notas' });
    const note = await ana.post(`/clients/${c.id}/notes`, { body: '  Prefiere que la llamen por la tarde  ' }).expect(201);
    expect(note.body).toMatchObject({ body: 'Prefiere que la llamen por la tarde', author: { fullName: TEAM.ana.fullName } });
    await ana.post(`/clients/${c.id}/notes`, { body: '' }).expect(400);
    await ana.post(`/clients/${c.id}/notes`, { body: 'x'.repeat(2001) }).expect(400);
    const timeline = (await doctor.get(`/clients/${c.id}/timeline`).expect(200)).body;
    expect(timeline[0]).toMatchObject({ type: 'note', title: 'Nota', detail: 'Prefiere que la llamen por la tarde', by: TEAM.ana.fullName });
  });
});

describe('familia', () => {
  it('vincula, junta dos familias y deshace la familia de uno solo', async () => {
    const [a, b, c, d] = await Promise.all(['Uno', 'Dos', 'Tres', 'Cuatro'].map((f) => create(reception, { firstName: f, lastName: 'Familia' })));
    expect((await reception.get(`/clients/${a.id}/family`).expect(200)).body).toEqual({ members: [], hidden: 0 });
    await reception.post(`/clients/${a.id}/family`, { memberId: a.id }).expect(400);
    await reception.delete(`/clients/${a.id}/family`).expect(400);

    const ab = await reception.post(`/clients/${a.id}/family`, { memberId: b.id }).expect(201);
    expect(ab.body.members.map((m: { fullName: string }) => m.fullName)).toEqual(['Dos Familia']);
    const again = await reception.post(`/clients/${b.id}/family`, { memberId: a.id }).expect(409);
    expect(again.body.message).toBe('Ya son de la misma familia');
    await reception.post(`/clients/${c.id}/family`, { memberId: d.id }).expect(201);
    // Dos familias se juntan en una.
    const all = await reception.post(`/clients/${a.id}/family`, { memberId: c.id }).expect(201);
    expect(all.body.members.map((m: { fullName: string }) => m.fullName).sort()).toEqual(['Cuatro Familia', 'Dos Familia', 'Tres Familia']);
    expect((await reception.get(`/clients/${d.id}/family`).expect(200)).body.members).toHaveLength(3);

    for (const x of [d, c]) await reception.delete(`/clients/${x.id}/family`).expect(200);
    const last = await reception.delete(`/clients/${b.id}/family`).expect(200);
    expect(last.body).toEqual({ members: [], hidden: 0 });
    // Quedaba uno solo: su familia se deshace.
    expect((await api.prisma.client.findUniqueOrThrow({ where: { id: a.id } })).familyId).toBeNull();
    const titles = (await reception.get(`/clients/${a.id}/timeline`).expect(200)).body.map((i: { title: string }) => i.title);
    expect(titles).toContain('Vinculado en familia con Dos Familia');
  });

  it('de los familiares que no puede ver, la vendedora solo sabe cuántos son', async () => {
    const mine = await create(ana, { firstName: 'Madre', lastName: 'De Ana' });
    const other = await create(luz, { firstName: 'Hijo', lastName: 'De Luz' });
    await ana.post(`/clients/${mine.id}/family`, { memberId: other.id }).expect(404);
    await owner.post(`/clients/${mine.id}/family`, { memberId: other.id }).expect(201);
    expect((await ana.get(`/clients/${mine.id}/family`).expect(200)).body).toEqual({ members: [], hidden: 1 });
    expect((await reception.get(`/clients/${mine.id}/family`).expect(200)).body.members).toHaveLength(1);
  });
});

describe('unir fichas', () => {
  it('pasa historial, etiquetas y datos que faltaban a la ficha que queda', async () => {
    const tel = phone();
    const target = await create(owner, { firstName: 'Queda', lastName: 'Unida', phone: tel, tags: ['VIP'], priorExamAt: '2025-01-10', extra: { a: 1 } });
    const source = await create(owner, {
      firstName: 'Se Va', lastName: 'Unida', email: 'seva@example.com', emailConsent: true, birthDate: '1990-02-03', sellerId: api.ids.luz,
      tags: ['vip', 'Niño'], priorExamAt: '2026-02-20', extra: { a: 2, b: 3 }, unsubscribed: undefined,
    });
    await owner.patch(`/clients/${source.id}`, { unsubscribed: true }).expect(200);
    await owner.post(`/clients/${source.id}/notes`, { body: 'Nota de la ficha que se va' }).expect(201);
    const third = await create(owner, { firstName: 'Hermana', lastName: 'Unida' });
    await owner.post(`/clients/${source.id}/family`, { memberId: third.id }).expect(201);

    // Recepción puede unir por defecto; un rol sin el permiso, no.
    await doctor.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(403);
    const same = await owner.post(`/clients/${target.id}/merge`, { sourceId: target.id }).expect(400);
    expect(same.body.message).toBe('Elige dos fichas distintas');
    await owner.post(`/clients/${target.id}/merge`, { sourceId: 'no-existe' }).expect(404);

    const merged = (await owner.post(`/clients/${target.id}/merge`, { sourceId: source.id }).expect(201)).body;
    expect(merged).toMatchObject({
      fullName: 'Queda Unida', phone: `1${tel}`, email: 'seva@example.com', birthDate: '1990-02-03', emailConsentSource: 'checkin',
      seller: { id: api.ids.luz }, priorExamAt: '2026-02-20', lastExamAt: '2026-02-20', nextExamDue: '2027-02-20', extra: { a: 1, b: 3 },
    });
    expect(merged.unsubscribedAt).toEqual(expect.any(String)); // la baja se respeta
    expect(merged.tags.map((t: { name: string }) => t.name).sort()).toEqual(['Niño', 'VIP']);

    const timeline = (await owner.get(`/clients/${target.id}/timeline`).expect(200)).body;
    expect(timeline.map((i: { detail?: string }) => i.detail)).toContain('Nota de la ficha que se va');
    expect(timeline.map((i: { title: string }) => i.title)).toContain('Se unió la ficha de Se Va Unida');
    expect((await owner.get(`/clients/${target.id}/family`).expect(200)).body.members.map((m: { fullName: string }) => m.fullName)).toEqual(['Hermana Unida']);

    // La ficha unida redirige a la que queda y ya no sale en la lista.
    const gone = await owner.get(`/clients/${source.id}`).expect(409);
    expect(gone.body).toMatchObject({ message: 'Ficha unida a otra', mergedIntoId: target.id });
    expect(names((await owner.get('/clients?q=unida').expect(200)).body).sort()).toEqual(['Hermana Unida', 'Queda Unida']);
  });
});

describe('borrado', () => {
  it('solo el dueño borra, y la ficha deja de verse sin perderse', async () => {
    const c = await create(reception, { firstName: 'Para', lastName: 'Borrar', phone: phone(), tags: ['Borrables'] });
    await reception.delete(`/clients/${c.id}`).expect(403);
    await owner.delete(`/clients/${c.id}`).expect(204);
    await owner.get(`/clients/${c.id}`).expect(404);
    await owner.delete(`/clients/${c.id}`).expect(404);
    expect(names((await owner.get('/clients?q=borrar').expect(200)).body)).toEqual([]);
    const row = await api.prisma.client.findUniqueOrThrow({ where: { id: c.id } });
    expect(row.deletedAt).toBeInstanceOf(Date);
    expect(await api.prisma.auditLog.count({ where: { entityId: c.id, action: 'delete', actorId: api.ids.owner } })).toBe(1);
    // Su teléfono queda libre y su etiqueta ya no lo cuenta.
    await create(reception, { firstName: 'Mismo', lastName: 'Teléfono', phone: c.phone });
    const tag = (await owner.get('/tags').expect(200)).body.find((t: { name: string }) => t.name === 'Borrables');
    expect(tag.clients).toBe(0);
  });
});

describe('exportación', () => {
  it('el dueño descarga CSV y Excel; los demás no', async () => {
    const csv = await owner.get('/clients/export.csv').expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.headers['content-disposition']).toMatch(new RegExp(`clientes-${shopDate()}\\.csv`));
    expect(csv.text).toContain('María');
    expect(csv.text).not.toContain('Para,Borrar');
    const xlsx = await owner.get('/clients/export.xlsx').buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(xlsx.headers['content-type']).toMatch(/spreadsheetml/);
    expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK');
    await reception.get('/clients/export.csv').expect(403);
    await ana.get('/clients/export.xlsx').expect(403);
  });

  it('con permiso de exportar, la vendedora solo se lleva sus clientes', async () => {
    await owner.put('/settings', { permissions: { 'clients.export': ['seller'] } }).expect(200);
    const csv = await luz.get('/clients/export.csv').expect(200);
    expect(csv.text).toContain('Hijo');
    expect(csv.text).not.toContain('María');
    await owner.put('/settings', { permissions: {} }).expect(200);
    await luz.get('/clients/export.csv').expect(403);
  });
});

describe('importación', () => {
  const rows = [
    { Nombre: 'Imelda', Apellidos: 'Importada', Teléfono: '(954) 555-0001', Correo: 'IMELDA@example.com', 'Fecha de nacimiento': '03/15/1980', 'Último examen': '2026-02-01', Etiquetas: 'VIP; Importados', Notas: 'Le gustan las monturas rojas', Graduación: '-1.25' },
    { 'Nombre completo': 'Ignacio Importado Ruiz', Celular: '9545550002', Notas: 'OD -2.50 OI -2.25 astigmatismo' },
    { Nombre: 'Repetida', Apellido: 'En Archivo', Tel: '954 555 0001' },
    { Nombre: 'María', Apellido: 'Ya Existe', Teléfono: '3055550101' },
    { Apellido: 'Sin Nombre', Teléfono: '12', Correo: 'malo', Nacimiento: '31/31/1990', Examen: 'ayer' },
    { Nombre: 'Iván', Apellido: 'Serie Excel', Nacimiento: 29221 },
  ];

  it('solo el dueño importa', async () => {
    await reception.post('/clients/import', { rows, dryRun: true }).expect(403);
    await owner.post('/clients/import', { rows: 'no-es-lista' }).expect(400);
  });

  it('la vista previa informa fila a fila sin guardar nada', async () => {
    const before = await api.prisma.client.count();
    const res = (await owner.post('/clients/import', { rows, dryRun: true, includeNotes: true }).expect(201)).body;
    expect(res.dryRun).toBe(true);
    expect(res.summary).toEqual({ total: 6, new: 3, duplicates: 2, errors: 1, notes: 1, notesSkipped: 1 });
    expect(res.unknownColumns).toEqual(['Graduación']);
    expect(res.rows.map((r: { row: number; status: string }) => [r.row, r.status])).toEqual([[2, 'new'], [3, 'new'], [4, 'duplicate'], [5, 'duplicate'], [6, 'error'], [7, 'new']]);
    expect(res.rows[1]).toMatchObject({ name: 'Ignacio Importado Ruiz', noteSkipped: true });
    expect(res.rows[2].duplicateOf).toBe('fila 2 del archivo');
    expect(res.rows[3].duplicateOf).toBe('María González');
    expect(res.rows[4].errors).toEqual(['Falta el nombre', 'Teléfono no válido', 'Correo no válido', 'Fecha de nacimiento no válida', 'Fecha de examen no válida']);
    expect(await api.prisma.client.count()).toBe(before);

    const en = (await owner.post('/clients/import', { rows, dryRun: true }).set('accept-language', 'en').expect(201)).body;
    expect(en.rows[4].errors[0]).not.toBe('Falta el nombre');
    expect(en.rows[2].duplicateOf).not.toBe('fila 2 del archivo');
    expect(en.summary.notes).toBe(0);
  });

  it('importa sin consentimiento, con etiquetas y examen, y nunca notas clínicas', async () => {
    const res = (await owner.post('/clients/import', { rows, includeNotes: true }).expect(201)).body;
    expect(res).toMatchObject({ dryRun: false, summary: { new: 3, notes: 1, notesSkipped: 1 } });
    const imelda = (await owner.get('/clients?q=imelda').expect(200)).body.items[0];
    expect(imelda).toMatchObject({
      fullName: 'Imelda Importada', phone: '19545550001', email: 'imelda@example.com', birthDate: '1980-03-15', source: 'Importación',
      smsConsentAt: null, emailConsentAt: null, lastExamAt: '2026-02-01', nextExamDue: '2027-02-01',
    });
    expect(imelda.tags.map((t: { name: string }) => t.name).sort()).toEqual(['Importados', 'VIP']);
    const notes = await api.prisma.note.findMany({ where: { client: { source: 'Importación' } } });
    expect(notes.map((x) => x.body)).toEqual(['Le gustan las monturas rojas']);
    expect(notes[0].authorId).toBe(api.ids.owner);
    const ignacio = (await owner.get('/clients?q=ignacio').expect(200)).body.items[0];
    expect(ignacio).toMatchObject({ firstName: 'Ignacio', lastName: 'Importado Ruiz' });
    expect((await owner.get('/clients?q=serie%20excel').expect(200)).body.items[0].birthDate).toBe('1980-01-01');
    expect(await api.prisma.auditLog.count({ where: { entity: 'import', actorId: api.ids.owner } })).toBe(1);

    // Volver a subir el mismo archivo no duplica a nadie.
    const again = (await owner.post('/clients/import', { rows }).expect(201)).body;
    expect(again.summary).toMatchObject({ new: 0, duplicates: 5, errors: 1 });
  });

  it('sin pedirlo, las notas no se importan', async () => {
    const res = (await owner.post('/clients/import', { rows: [{ Nombre: 'Nota', Apellido: 'No Pedida', Notas: 'Viene los sábados' }] }).expect(201)).body;
    expect(res.summary).toMatchObject({ new: 1, notes: 0 });
    expect(await api.prisma.note.count({ where: { client: { lastName: 'No Pedida' } } })).toBe(0);
  });
});
