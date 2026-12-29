import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { shopDate } from '../src/common/tz.js';
import { type Api, type Session, startApi, TEAM } from './setup/api.js';

let api: Api;
let owner: Session, reception: Session, doctor: Session, ana: Session, luz: Session;
let n = 0;
const phone = () => `305556${String(1000 + n++)}`;
const HOUR = 3_600_000;
const inHours = (h: number) => new Date(Date.now() + h * HOUR).toISOString();
const today = () => shopDate();
const shift = (days: number) => shopDate(new Date(Date.now() + days * 24 * HOUR));

type Body = Record<string, unknown>;
const client = async (data: Body) => (await owner.post('/clients', { lastName: 'Recorrido', phone: phone(), ...data }).expect(201)).body;
const titles = async (s: Session, id: string) => (await s.get(`/clients/${id}/timeline`).expect(200)).body.map((i: { title: string }) => i.title) as string[];
const messages = (clientId: string, kind: string) => api.prisma.message.findMany({ where: { clientId, kind: kind as never }, orderBy: { createdAt: 'asc' } });

beforeAll(async () => {
  api = await startApi();
  owner = await api.as('owner');
  reception = await api.as('reception');
  doctor = await api.as('doctor');
  ana = await api.as('ana');
  luz = await api.as('luz');
  // Los avisos salen a cualquier hora: las pruebas no dependen del reloj.
  await owner.put('/settings', { messages: { sendFromHour: 0, sendToHour: 24 } }).expect(200);
});
afterAll(() => api.close());

describe('recorrido de una visita', () => {
  let c: { id: string };
  let visitId: string;

  it('recepción abre la visita, una sola a la vez', async () => {
    c = await client({ firstName: 'Visita', sellerId: api.ids.ana, smsConsent: true });
    const v = (await reception.post('/visits', { clientId: c.id, notes: 'Viene sin cita' }).expect(201)).body;
    visitId = v.id;
    expect(v).toMatchObject({ status: 'reception', notes: 'Viene sin cita', examDate: null, seller: { id: api.ids.ana }, doctor: null, client: { fullName: 'Visita Recorrido' } });
    expect((await owner.get(`/clients/${c.id}`).expect(200)).body.firstVisitAt).toEqual(expect.any(String));
    const again = await reception.post('/visits', { clientId: c.id }).expect(400);
    expect(again.body.message).toBe('Este cliente ya tiene una visita en curso');
    await reception.post('/visits', { clientId: 'no-existe' }).expect(404);
    await reception.post('/visits', {}).expect(400);
  });

  it('solo la ve quien puede ver al cliente', async () => {
    await luz.get(`/visits/${visitId}`).expect(404);
    await luz.post(`/visits/${visitId}/status`, { status: 'sale' }).expect(404);
    await luz.patch(`/visits/${visitId}`, { notes: 'x' }).expect(404);
    expect((await luz.get('/visits/active').expect(200)).body).toEqual([]);
    expect((await ana.get('/visits/active').expect(200)).body.map((v: { id: string }) => v.id)).toEqual([visitId]);
    expect((await ana.get(`/clients/${c.id}/visits`).expect(200)).body).toHaveLength(1);
    await ana.get('/visits/no-existe').expect(404);
    await ana.patch('/visits/no-existe', { notes: 'x' }).expect(404);
    await ana.post('/visits/no-existe/status', { status: 'sale' }).expect(404);
  });

  it('el médico pone la fecha del examen (solo la fecha) y mueve la revisión', async () => {
    await doctor.post(`/visits/${visitId}/status`, { status: 'exam' }).expect(201);
    const denied = await reception.patch(`/visits/${visitId}`, { examDate: today() }).expect(403);
    expect(denied.body.message).toBe('No puedes cambiar la fecha del examen');
    const future = await doctor.patch(`/visits/${visitId}`, { examDate: shift(2) }).expect(400);
    expect(future.body.message).toBe('La fecha del examen no puede ser futura');
    await doctor.patch(`/visits/${visitId}`, { examDate: 'ayer' }).expect(400);

    const v = (await doctor.patch(`/visits/${visitId}`, { examDate: today(), sphere: '-2.50', diagnosis: 'miopía' }).expect(200)).body;
    expect(v).toMatchObject({ examDate: today(), doctor: { id: api.ids.doctor, fullName: TEAM.doctor.fullName } });
    expect(JSON.stringify(await api.prisma.visit.findUniqueOrThrow({ where: { id: visitId } }))).not.toMatch(/-2\.50|miop/);
    const after = (await owner.get(`/clients/${c.id}`).expect(200)).body;
    expect(after.lastExamAt).toBe(today());
    expect(after.nextExamDue.slice(0, 4)).toBe(String(Number(today().slice(0, 4)) + 1));
  });

  it('el médico no ve ni registra la montura', async () => {
    const denied = await doctor.patch(`/visits/${visitId}`, { frame: 'Ray-Ban RB5154' }).expect(403);
    expect(denied.body.message).toBe('No puedes registrar la montura');
    const role = await doctor.post(`/visits/${visitId}/status`, { status: 'ready' }).expect(403);
    expect(role.body.message).toBe('Tu rol no puede pasar la visita a ese estado');
    await doctor.post(`/visits/${visitId}/status`, { status: 'sale' }).expect(201);
    const sold = (await ana.patch(`/visits/${visitId}`, { frame: 'Ray-Ban RB5154', notes: 'Antirreflejo' }).expect(200)).body;
    expect(sold).toMatchObject({ frame: 'Ray-Ban RB5154', notes: 'Antirreflejo' });
    expect((await doctor.get(`/visits/${visitId}`).expect(200)).body).not.toHaveProperty('frame');
    expect((await doctor.get('/visits/active').expect(200)).body[0]).not.toHaveProperty('frame');
  });

  it('la vendedora y la nota de la visita se ven en la ficha', async () => {
    // Una ficha sin vendedora pasa a ser de la que se pone en su visita; la que ya tiene una la conserva.
    const libre = await client({ firstName: 'Libre' });
    const v = (await reception.post('/visits', { clientId: libre.id }).expect(201)).body;
    await luz.get(`/clients/${libre.id}`).expect(404);
    await reception.patch(`/visits/${v.id}`, { sellerId: api.ids.luz, notes: 'Quiere progresivos' }).expect(200);
    expect((await luz.get(`/clients/${libre.id}`).expect(200)).body.seller).toMatchObject({ id: api.ids.luz });
    await reception.patch(`/visits/${v.id}`, { sellerId: api.ids.ana }).expect(200);
    expect((await owner.get(`/clients/${libre.id}`).expect(200)).body.seller).toMatchObject({ id: api.ids.luz });
    // La nota sale en el historial, bajo los datos de la visita.
    const timeline = (await owner.get(`/clients/${libre.id}/timeline`).expect(200)).body as { type: string; detail: string }[];
    expect(timeline.find((i) => i.type === 'visit')?.detail).toBe(`Vendedora: ${TEAM.ana.fullName}\nQuiere progresivos`);
    await owner.post(`/visits/${v.id}/status`, { status: 'cancelled' }).expect(201);
  });

  it('solo el dueño devuelve una visita a un paso anterior', async () => {
    const back = await reception.post(`/visits/${visitId}/status`, { status: 'exam' }).expect(403);
    expect(back.body.message).toBe('Solo el dueño puede devolver una visita a un paso anterior');
    await ana.post(`/visits/${visitId}/status`, { status: 'volando' }).expect(400);
  });

  it('los lentes van al laboratorio: sigue en «Hoy», no se avisa y el cliente puede volver', async () => {
    const denied = await doctor.post(`/visits/${visitId}/status`, { status: 'lab' }).expect(403);
    expect(denied.body.message).toBe('Tu rol no puede pasar la visita a ese estado');
    await reception.post(`/visits/${visitId}/status`, { status: 'lab' }).expect(403);
    const v = (await ana.post(`/visits/${visitId}/status`, { status: 'lab' }).expect(201)).body;
    expect(v).toMatchObject({ status: 'lab', readyAt: null });
    expect((await ana.get('/visits/active').expect(200)).body.map((x: { id: string }) => x.id)).toContain(visitId);
    expect(await messages(c.id, 'ready')).toHaveLength(0);
    expect(await titles(ana, c.id)).toContain('Visita: En laboratorio');
    // Ya no está en la tienda: se le puede abrir otra visita mientras tanto.
    const back = await client({ firstName: 'Vuelve' });
    const first = (await reception.post('/visits', { clientId: back.id }).expect(201)).body;
    await owner.post(`/visits/${first.id}/status`, { status: 'lab' }).expect(201);
    await reception.post('/visits', { clientId: back.id }).expect(201);
    // Solo el dueño la devuelve a venta.
    await ana.post(`/visits/${visitId}/status`, { status: 'sale' }).expect(403);
  });

  it('al estar listos los lentes se avisa al cliente, una sola vez', async () => {
    const v = (await ana.post(`/visits/${visitId}/status`, { status: 'ready' }).expect(201)).body;
    expect(v.readyAt).toEqual(expect.any(String));
    const sent = await messages(c.id, 'ready');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ channel: 'sms', status: 'sent', error: 'Modo prueba: sin proveedor configurado' });
    // SMS en GSM-7 (sin tildes; «¡» y «ñ» sí caben) y, al ser de servicio, sin pie de baja.
    expect(sent[0].body).toBe('Hola Visita, ¡sus lentes ya estan listos! Puede pasar a recogerlos en Mi Optica.');
    await ana.post(`/visits/${visitId}/status`, { status: 'ready' }).expect(201);
    await owner.post(`/visits/${visitId}/status`, { status: 'sale' }).expect(201);
    await ana.post(`/visits/${visitId}/status`, { status: 'ready' }).expect(201);
    expect(await messages(c.id, 'ready')).toHaveLength(1);
  });

  it('una visita entregada queda cerrada salvo para el dueño', async () => {
    const v = (await ana.post(`/visits/${visitId}/status`, { status: 'delivered' }).expect(201)).body;
    expect(v.deliveredAt).toEqual(expect.any(String));
    const closed = await ana.post(`/visits/${visitId}/status`, { status: 'cancelled' }).expect(403);
    expect(closed.body.message).toBe('Solo el dueño puede reabrir una visita cerrada');
    // Sigue en «Hoy» hasta mañana, y el cliente ya puede abrir otra visita.
    expect((await ana.get('/visits/active').expect(200)).body.map((x: { id: string }) => x.id)).toContain(visitId);
  });

  it('si se cancela la visita, su examen deja de contar', async () => {
    await owner.post(`/visits/${visitId}/status`, { status: 'cancelled' }).expect(201);
    expect((await owner.get(`/clients/${c.id}`).expect(200)).body).toMatchObject({ lastExamAt: null, nextExamDue: null });
    await owner.post(`/visits/${visitId}/status`, { status: 'delivered' }).expect(201);
    expect((await owner.get(`/clients/${c.id}`).expect(200)).body.lastExamAt).toBe(today());
    // Borrar la fecha también la quita de la ficha.
    await doctor.patch(`/visits/${visitId}`, { examDate: null }).expect(200);
    expect((await owner.get(`/clients/${c.id}`).expect(200)).body.lastExamAt).toBeNull();
    await doctor.patch(`/visits/${visitId}`, { examDate: today() }).expect(200);
  });

  it('el historial cuenta el recorrido, sin la montura para quien no la ve', async () => {
    const forAna = (await ana.get(`/clients/${c.id}/timeline`).expect(200)).body as { type: string; title: string; detail?: string }[];
    const all = forAna.map((i) => i.title);
    expect(all).toEqual(expect.arrayContaining(['Llegó a la tienda', 'Visita: Examen', 'Visita: Venta', 'Visita: Lentes listos', 'Visita: Entregado', 'Visita: Cancelada']));
    expect(forAna.find((i) => i.type === 'visit')?.detail).toBe(`Examen: ${today()} · Montura: Ray-Ban RB5154 · Vendedora: ${TEAM.ana.fullName}\nAntirreflejo`);
    expect(all.some((t) => t.startsWith('Visita: cambió') && t.includes('montura'))).toBe(true);
    expect(all.some((t) => t.startsWith('Lentes listos (sms) · modo prueba'))).toBe(true);

    const forDoctor = (await doctor.get(`/clients/${c.id}/timeline`).expect(200)).body as { type: string; title: string; detail?: string }[];
    expect(JSON.stringify(forDoctor.filter((i) => i.type !== 'message'))).not.toMatch(/montura|Ray-Ban/i);
  });
});

describe('lista «Por llamar»', () => {
  it('quien no dio permiso para mensajes pasa a la lista de llamadas', async () => {
    const c = await client({ firstName: 'Llamar', sellerId: api.ids.luz });
    const v = (await reception.post('/visits', { clientId: c.id }).expect(201)).body;
    await owner.post(`/visits/${v.id}/status`, { status: 'ready' }).expect(201);

    const list = (await reception.get('/calls').expect(200)).body;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'ready', client: { id: c.id, firstName: 'Llamar', phone: c.phone } });
    expect((await luz.get('/calls').expect(200)).body).toHaveLength(1);
    expect((await ana.get('/calls').expect(200)).body).toEqual([]);
    expect((await reception.get('/today').expect(200)).body.pendingCalls).toBe(1);

    await ana.post(`/calls/${list[0].id}/done`, { outcome: 'x' }).expect(404);
    await reception.post(`/calls/${list[0].id}/done`, { outcome: 'x'.repeat(201) }).expect(400);
    await reception.post(`/calls/${list[0].id}/done`, { outcome: 'Avisada, pasa el viernes' }).expect(204);
    const again = await reception.post(`/calls/${list[0].id}/done`, {}).expect(404);
    expect(again.body.message).toBe('Llamada no encontrada');
    expect((await reception.get('/calls').expect(200)).body).toEqual([]);
    const [m] = await messages(c.id, 'ready');
    expect(m).toMatchObject({ channel: 'call', status: 'done', error: 'Avisada, pasa el viernes' });
    expect(await titles(reception, c.id)).toContain('Lentes listos (llamada) · hecho');
  });

  it('quien no quiere avisos no recibe mensaje ni llamada', async () => {
    const c = await client({ firstName: 'Silencio', contactPref: 'none', smsConsent: true });
    const v = (await reception.post('/visits', { clientId: c.id }).expect(201)).body;
    await owner.post(`/visits/${v.id}/status`, { status: 'ready' }).expect(201);
    const [m] = await messages(c.id, 'ready');
    expect(m).toMatchObject({ status: 'skipped', error: 'No quiere avisos' });
    expect((await reception.get('/calls').expect(200)).body).toEqual([]);
  });
});

describe('citas', () => {
  let c: { id: string; phone: string };
  let apptId: string;

  it('recepción agenda y el cliente recibe la confirmación', async () => {
    c = await client({ firstName: 'Cita', sellerId: api.ids.luz, smsConsent: true });
    const startsAt = inHours(72);
    const a = (await reception.post('/appointments', { clientId: c.id, startsAt, notes: 'Primera vez' }).expect(201)).body;
    apptId = a.id;
    expect(a).toMatchObject({ startsAt, durationMin: 30, status: 'scheduled', notes: 'Primera vez', doctor: null, visit: null, client: { fullName: 'Cita Recorrido' } });
    expect(new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()).toBe(30 * 60_000);
    const [m] = await messages(c.id, 'appt_confirmation');
    expect(m.status).toBe('sent');
    expect(m.body).toMatch(/^Hola Cita, su cita en Mi Optica es el .+ a las \d{1,2}:\d{2}/);
    const [listed] = (await reception.get(`/clients/${c.id}/appointments`).expect(200)).body;
    expect(listed.confirmationSentAt).toEqual(expect.any(String));
    expect(await titles(reception, c.id)).toEqual(expect.arrayContaining([expect.stringMatching(/^Cita agendada para el /)]));
  });

  it('valida quién, cuándo y cuánto dura', async () => {
    await ana.post('/appointments', { clientId: c.id, startsAt: inHours(48) }).expect(403);
    await doctor.post('/appointments', { clientId: c.id, startsAt: inHours(48) }).expect(403);
    const past = await reception.post('/appointments', { clientId: c.id, startsAt: inHours(-1) }).expect(400);
    expect(past.body.message).toBe('La cita no puede ser en el pasado');
    // Una cita «para ahora mismo» sí se admite (margen de 15 minutos).
    await reception.post('/appointments', { clientId: c.id, startsAt: new Date(Date.now() - 5 * 60_000).toISOString(), durationMin: 5 }).expect(201);
    await reception.post('/appointments', { clientId: c.id, startsAt: 'mañana' }).expect(400);
    await reception.post('/appointments', { clientId: c.id, startsAt: inHours(48), durationMin: 3 }).expect(400);
    await reception.post('/appointments', { clientId: 'no-existe', startsAt: inHours(48) }).expect(404);
    const doc = await reception.post('/appointments', { clientId: c.id, startsAt: inHours(48), doctorId: 'no-existe' }).expect(400);
    expect(doc.body.message).toBe('La persona o el registro indicado no existe');
  });

  it('usa la duración por defecto de los ajustes', async () => {
    await owner.put('/settings', { appointmentMinutes: 45 }).expect(200);
    const other = await client({ firstName: 'Duración' });
    const a = (await reception.post('/appointments', { clientId: other.id, startsAt: inHours(30 * 24) }).expect(201)).body;
    expect(a.durationMin).toBe(45);
    await owner.put('/settings', { appointmentMinutes: 30 }).expect(200);
  });

  it('la agenda muestra el rango pedido, solo de los clientes visibles', async () => {
    const range = `/appointments?from=${shift(0)}&to=${shift(7)}`;
    const forReception = (await reception.get(range).expect(200)).body;
    expect(forReception.map((a: { id: string }) => a.id)).toContain(apptId);
    const starts: string[] = forReception.map((a: { startsAt: string }) => a.startsAt);
    expect(starts).toEqual([...starts].sort());
    expect((await luz.get(range).expect(200)).body.map((a: { id: string }) => a.id)).toContain(apptId);
    expect((await ana.get(range).expect(200)).body).toEqual([]);
    expect((await reception.get(`/appointments?from=${shift(10)}&to=${shift(12)}`).expect(200)).body).toEqual([]);
    await reception.get('/appointments?from=hoy&to=mañana').expect(400);
    await reception.get('/appointments').expect(400);
    const day = (await reception.get('/today').expect(200)).body;
    expect(day.date).toBe(today());
    expect(day.appointments.every((a: { startsAt: string }) => shopDate(new Date(a.startsAt)) === today())).toBe(true);
  });

  it('al mover la cita se confirma la nueva hora', async () => {
    const edited = (await reception.patch(`/appointments/${apptId}`, { notes: 'Trae lentes viejos', doctorId: api.ids.doctor, durationMin: 60 }).expect(200)).body;
    expect(edited).toMatchObject({ notes: 'Trae lentes viejos', durationMin: 60, doctor: { id: api.ids.doctor } });
    expect(await messages(c.id, 'appt_confirmation')).toHaveLength(2); // la de «ahora mismo» y esta
    await api.prisma.appointment.update({ where: { id: apptId }, data: { reminderSentAt: new Date() } });
    const moved = (await reception.patch(`/appointments/${apptId}`, { startsAt: inHours(96) }).expect(200)).body;
    expect(moved.reminderSentAt).toBeNull();
    expect(await messages(c.id, 'appt_confirmation')).toHaveLength(3);
    expect(await titles(reception, c.id)).toContain('Cita movida');
    await ana.patch(`/appointments/${apptId}`, { notes: 'x' }).expect(403);
    await reception.patch('/appointments/no-existe', { notes: 'x' }).expect(404);
  });

  it('confirma, marca que no vino y cancela', async () => {
    for (const status of ['confirmed', 'no_show', 'cancelled', 'scheduled']) {
      const a = (await reception.post(`/appointments/${apptId}/status`, { status }).expect(201)).body;
      expect(a.status).toBe(status);
    }
    await reception.post(`/appointments/${apptId}/status`, { status: 'arrived' }).expect(400);
    await reception.post('/appointments/no-existe/status', { status: 'confirmed' }).expect(404);
    await luz.post(`/appointments/${apptId}/status`, { status: 'confirmed' }).expect(403);
    expect(await titles(reception, c.id)).toEqual(expect.arrayContaining(['Cita confirmada', 'No vino a la cita', 'Cita cancelada']));
  });

  it('al llegar el cliente, la cita queda unida a su visita', async () => {
    const other = await client({ firstName: 'Otra', lastName: 'Persona' });
    const wrong = await reception.post('/visits', { clientId: other.id, appointmentId: apptId }).expect(400);
    expect(wrong.body.message).toBe('La cita no es de este cliente');
    expect(await api.prisma.visit.count({ where: { clientId: other.id } })).toBe(0);

    const v = (await reception.post('/visits', { clientId: c.id, appointmentId: apptId }).expect(201)).body;
    expect(v.appointmentId).toBe(apptId);
    const [a] = (await reception.get(`/clients/${c.id}/appointments`).expect(200)).body.filter((x: { id: string }) => x.id === apptId);
    expect(a).toMatchObject({ status: 'arrived', visit: { id: v.id, status: 'reception' } });
    const late = await reception.post(`/appointments/${apptId}/status`, { status: 'cancelled' }).expect(400);
    expect(late.body.message).toBe('El cliente ya llegó a esta cita');
    expect(await titles(reception, c.id)).toContain('Llegó a su cita');
  });

  it('recuerda la cita 24 horas antes, una vez, y otra si se mueve', async () => {
    const who = await client({ firstName: 'Recordada', smsConsent: true });
    const cancelled = await client({ firstName: 'Cancelada', smsConsent: true });
    const far = await client({ firstName: 'Lejana', smsConsent: true });
    const a = (await reception.post('/appointments', { clientId: who.id, startsAt: inHours(24) }).expect(201)).body;
    const b = (await reception.post('/appointments', { clientId: cancelled.id, startsAt: inHours(24) }).expect(201)).body;
    await reception.post(`/appointments/${b.id}/status`, { status: 'cancelled' }).expect(201);
    await reception.post('/appointments', { clientId: far.id, startsAt: inHours(40) }).expect(201);

    const run = (await owner.post('/messages/run').expect(201)).body;
    expect(run.reminders).toBe(1);
    const [m] = await messages(who.id, 'appt_reminder');
    expect(m.status).toBe('sent');
    expect(m.body).toMatch(/^Hola Recordada, le recordamos su cita mañana .+ en Mi Optica\.$/);
    expect(await messages(cancelled.id, 'appt_reminder')).toEqual([]);
    expect(await messages(far.id, 'appt_reminder')).toEqual([]);

    expect((await owner.post('/messages/run').expect(201)).body.reminders).toBe(0);
    await reception.patch(`/appointments/${a.id}`, { startsAt: inHours(26) }).expect(200);
    expect((await owner.post('/messages/run').expect(201)).body.reminders).toBe(1);
    expect(await messages(who.id, 'appt_reminder')).toHaveLength(2);
  });
});
