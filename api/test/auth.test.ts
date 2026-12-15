import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Api, startApi, TEAM } from './setup/api.js';

let api: Api;
beforeAll(async () => { api = await startApi(); });
afterAll(() => api.close());

describe('salud', () => {
  it('responde fuera del prefijo /v1', async () => {
    const res = await api.raw('get', '/health').expect(200);
    expect(res.body.status).toBe('ok');
    await api.raw('get', '/v1/health').expect(404);
  });

  it('la comprobación a fondo dice qué mira, sin cifras', async () => {
    const res = await api.raw('get', '/health/deep').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.checks).toEqual({ database: 'ok', clock: 'ok', queue: 'ok', sending: 'ok', errors: 'ok' });
  });

  it('avisa con 503 si hay mensajes atascados en la cola', async () => {
    const stuck = await api.prisma.message.create({
      data: { kind: 'test', channel: 'sms', to: '13055550000', body: 'x', createdAt: new Date(Date.now() - 27 * 3_600_000) },
    });
    const res = await api.raw('get', '/health/deep').expect(503);
    expect(res.body).toMatchObject({ status: 'degraded', checks: { queue: 'fail', database: 'ok' } });
    await api.prisma.message.delete({ where: { id: stuck.id } });
  });

  it('avisa con 503 si fallan los envíos de la última hora', async () => {
    await api.prisma.message.createMany({
      data: [1, 2, 3].map(() => ({ kind: 'test' as const, channel: 'sms' as const, to: '1', body: 'x', status: 'failed' as const, sentAt: new Date() })),
    });
    const res = await api.raw('get', '/health/deep').expect(503);
    expect(res.body.checks.sending).toBe('fail');
    await api.prisma.message.deleteMany({});
  });
});

describe('acceso con PIN', () => {
  it('en una instalación nueva muestra el equipo sin datos de contacto', async () => {
    const res = await api.anon('get', '/auth/team').expect(200);
    expect(res.body).toHaveLength(5);
    expect(Object.keys(res.body[0]).sort()).toEqual(['fullName', 'id', 'initials', 'role']);
  });

  it('el primer PIN correcto autoriza el dispositivo', async () => {
    const res = await api.anon('post', '/auth/login').send({ userId: api.ids.owner, pin: TEAM.owner.pin }).expect(201);
    expect(res.body.deviceToken).toEqual(expect.any(String));
    expect(res.body.weakPin).toBeUndefined();
    expect(res.body.user).toMatchObject({ role: 'owner', hasPin: true });
    expect(res.body.grants).toContain('users.manage');
    // Las pruebas siguen desde ese dispositivo.
    await api.prisma.device.deleteMany({});
    await api.as('owner');
    expect(api.device()).toEqual(expect.any(String));
  });

  it('otro dispositivo ya no puede ver el equipo ni probar PIN', async () => {
    const team = await api.anon('get', '/auth/team').expect(403);
    expect(team.body).toMatchObject({ code: 'device_not_trusted' });
    expect(team.body.message).toMatch(/no está autorizado/);
    const en = await api.anon('get', '/auth/team').set('accept-language', 'en-US').expect(403);
    expect(en.body.message).toMatch(/isn’t authorized/);
    await api.anon('post', '/auth/login').set('x-device-token', 'inventado').send({ userId: api.ids.owner, pin: TEAM.owner.pin }).expect(403);
  });

  it('rechaza un PIN incorrecto, mal escrito o de alguien que no existe', async () => {
    const bad = await api.login('reception', '0001').expect(401);
    expect(bad.body.message).toBe('Usuario o PIN incorrecto');
    const short = await api.login('reception', '12').expect(400);
    expect(short.body.message).toBe('El PIN son 4 dígitos');
    await api.anon('post', '/auth/login').set('x-device-token', api.device()!).send({ userId: 'no-existe', pin: '1234' }).expect(401);
    // Un acierto pone el contador a cero.
    await api.login('reception').expect(201);
    const user = await api.prisma.user.findUniqueOrThrow({ where: { id: api.ids.reception } });
    expect(user.failedPinCount).toBe(0);
  });

  it('bloquea cinco minutos tras cinco fallos, aunque luego se acierte', async () => {
    for (let i = 0; i < 5; i++) await api.login('luz', '0001').expect(401);
    const locked = await api.login('luz').expect(429);
    expect(locked.body.message).toMatch(/^Demasiados intentos\. Prueba de nuevo en 5 minutos$/);
    const en = await api.login('luz').set('accept-language', 'en');
    expect(en.status).toBe(429);
    // Pasado el bloqueo vuelve a entrar.
    await api.prisma.user.update({ where: { id: api.ids.luz }, data: { pinLockedUntil: new Date(Date.now() - 1000) } });
    await api.login('luz').expect(201);
    const user = await api.prisma.user.findUniqueOrThrow({ where: { id: api.ids.luz } });
    expect(user).toMatchObject({ failedPinCount: 0, pinLockedUntil: null });
  });

  it('señala los PIN demasiado fáciles', async () => {
    const owner = await api.as('owner');
    const created = await owner.post('/users', { fullName: 'Pin Fácil', role: 'seller', pin: '1234' }).expect(201);
    const res = await api.anon('post', '/auth/login').set('x-device-token', api.device()!).send({ userId: created.body.id, pin: '1234' }).expect(201);
    expect(res.body.weakPin).toBe(true);
    await owner.delete(`/users/${created.body.id}`).expect(204);
  });
});

describe('sesiones', () => {
  it('sin sesión no se entra a nada privado', async () => {
    const res = await api.anon('get', '/clients').expect(401);
    expect(res.body.message).toBe('Sesión caducada o no válida');
    await api.session('token-inventado').get('/auth/me').expect(401);
    await api.anon('get', '/auth/me').set('authorization', 'Basic abc').expect(401);
  });

  it('cada rol recibe sus permisos', async () => {
    const owner = (await (await api.as('owner')).get('/auth/me').expect(200)).body;
    expect(owner.grants).toEqual(expect.arrayContaining(['clients.export', 'settings.manage', 'clients.delete']));
    const reception = (await (await api.as('reception')).get('/auth/me').expect(200)).body;
    expect(reception.user.fullName).toBe(TEAM.reception.fullName);
    expect(reception.grants).toEqual(expect.arrayContaining(['clients.read', 'clients.write', 'appointments.write']));
    expect(reception.grants).not.toContain('clients.export');
    expect(reception.grants).not.toContain('users.manage');
    const doctor = (await (await api.as('doctor')).get('/auth/me').expect(200)).body;
    expect(doctor.grants).toContain('exam.write');
    expect(doctor.grants).not.toContain('sales.read');
  });

  it('cerrar sesión invalida el token', async () => {
    const s = await api.as('ana', true);
    await s.get('/auth/me').expect(200);
    await s.post('/auth/logout').expect(204);
    await s.get('/auth/me').expect(401);
  });

  it('una sesión caducada deja de valer', async () => {
    const s = await api.as('ana', true);
    await api.prisma.session.updateMany({ where: { userId: api.ids.ana, revokedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await s.get('/auth/me').expect(401);
  });

  it('solo se guarda la huella del token, no el token', async () => {
    const s = await api.as('ana', true);
    const rows = await api.prisma.session.findMany({ where: { userId: api.ids.ana } });
    expect(rows.some((r) => r.tokenHash === s.token)).toBe(false);
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.tokenHash))).toBe(true);
  });
});

describe('equipo', () => {
  it('todos ven la lista, solo el dueño la cambia', async () => {
    const reception = await api.as('reception');
    const list = await reception.get('/users').expect(200);
    expect(list.body.map((u: { fullName: string }) => u.fullName)).toContain(TEAM.doctor.fullName);
    expect(list.body[0]).not.toHaveProperty('pinHash');
    await reception.post('/users', { fullName: 'Nueva Persona', role: 'seller', pin: '5731' }).expect(403);
    await reception.patch(`/users/${api.ids.ana}`, { fullName: 'Otra' }).expect(403);
    await reception.delete(`/users/${api.ids.ana}`).expect(403);
  });

  it('da de alta a alguien que ya puede entrar', async () => {
    const owner = await api.as('owner');
    const res = await owner.post('/users', { fullName: '  pedro  óptico ', role: 'doctor', pin: '5731', email: ' PEDRO@Example.com ', phone: '(305) 555-0199' });
    // El correo con espacios no pasa la validación: se envía limpio.
    expect(res.status).toBe(400);
    const ok = await owner.post('/users', { fullName: '  pedro  óptico ', role: 'doctor', pin: '5731', email: 'PEDRO@Example.com', phone: '(305) 555-0199' }).expect(201);
    expect(ok.body).toMatchObject({ fullName: 'pedro  óptico', initials: 'PÓ', role: 'doctor', email: 'pedro@example.com', phone: '13055550199', active: true, hasPin: true });
    await api.anon('post', '/auth/login').set('x-device-token', api.device()!).send({ userId: ok.body.id, pin: '5731' }).expect(201);
    const log = await api.prisma.auditLog.findFirst({ where: { entity: 'user', entityId: ok.body.id, action: 'create' } });
    expect(log?.actorId).toBe(api.ids.owner);
    await owner.delete(`/users/${ok.body.id}`).expect(204);
  });

  it('valida los datos del alta', async () => {
    const owner = await api.as('owner');
    await owner.post('/users', { fullName: 'A', role: 'seller', pin: '5731' }).expect(400);
    await owner.post('/users', { fullName: 'Nombre Bien', role: 'jefe', pin: '5731' }).expect(400);
    const pin = await owner.post('/users', { fullName: 'Nombre Bien', role: 'seller', pin: 'abcd' }).expect(400);
    expect(pin.body.message).toBe('El PIN son 4 dígitos');
    await owner.patch('/users/no-existe', { fullName: 'Nombre Bien' }).expect(404);
    await owner.delete('/users/no-existe').expect(404);
  });

  it('cambiar el PIN cierra las sesiones abiertas y quita el bloqueo', async () => {
    const owner = await api.as('owner');
    const luz = await api.as('luz', true);
    await api.prisma.user.update({ where: { id: api.ids.luz }, data: { failedPinCount: 3 } });
    await owner.patch(`/users/${api.ids.luz}`, { pin: '3162' }).expect(200);
    await luz.get('/auth/me').expect(401);
    await api.login('luz').expect(401); // el PIN antiguo
    await api.login('luz', '3162').expect(201);
    const log = await api.prisma.auditLog.findFirst({ where: { entity: 'user', entityId: api.ids.luz, action: 'update' }, orderBy: { createdAt: 'desc' } });
    expect(JSON.stringify(log?.changes)).not.toContain('3162');
    await owner.patch(`/users/${api.ids.luz}`, { pin: TEAM.luz.pin }).expect(200);
  });

  it('desactivar a alguien le cierra la sesión y lo quita de la pantalla de PIN', async () => {
    const owner = await api.as('owner');
    const luz = await api.as('luz', true);
    const res = await owner.patch(`/users/${api.ids.luz}`, { active: false }).expect(200);
    expect(res.body.active).toBe(false);
    await luz.get('/auth/me').expect(401);
    await api.login('luz').expect(401);
    const team = await api.anon('get', '/auth/team').set('x-device-token', api.device()!).expect(200);
    expect(team.body.map((u: { id: string }) => u.id)).not.toContain(api.ids.luz);
    await owner.patch(`/users/${api.ids.luz}`, { active: true }).expect(200);
    await api.login('luz').expect(201);
  });

  it('cambiar el rol cambia los permisos al volver a entrar', async () => {
    const owner = await api.as('owner');
    const created = await owner.post('/users', { fullName: 'Rol Cambiante', role: 'seller', pin: '5731' }).expect(201);
    const enter = () => api.anon('post', '/auth/login').set('x-device-token', api.device()!).send({ userId: created.body.id, pin: '5731' });
    const before = await enter().expect(201);
    expect(before.body.grants).not.toContain('appointments.write');
    await owner.patch(`/users/${created.body.id}`, { role: 'reception', fullName: 'Rol Cambiado' }).expect(200);
    await api.session(before.body.token).get('/auth/me').expect(401);
    const after = await enter().expect(201);
    expect(after.body.grants).toContain('appointments.write');
    expect(after.body.user).toMatchObject({ initials: 'RC', role: 'reception' });
    await owner.delete(`/users/${created.body.id}`).expect(204);
  });

  it('siempre queda un dueño activo', async () => {
    const owner = await api.as('owner');
    const demote = await owner.patch(`/users/${api.ids.owner}`, { role: 'seller' }).expect(400);
    expect(demote.body.message).toBe('Debe quedar al menos un dueño activo');
    await owner.patch(`/users/${api.ids.owner}`, { active: false }).expect(400);
    const self = await owner.delete(`/users/${api.ids.owner}`).expect(400);
    expect(self.body.message).toBe('No puedes darte de baja a ti mismo');

    // Con un segundo dueño, se puede dar de baja a uno de los dos.
    const second = await owner.post('/users', { fullName: 'Segunda Dueña', role: 'owner', pin: '5731' }).expect(201);
    const s2 = await api.anon('post', '/auth/login').set('x-device-token', api.device()!).send({ userId: second.body.id, pin: '5731' }).expect(201);
    await owner.delete(`/users/${second.body.id}`).expect(204);
    await api.session(s2.body.token).get('/auth/me').expect(401);
    const list = await owner.get('/users').expect(200);
    expect(list.body.map((u: { id: string }) => u.id)).not.toContain(second.body.id);
    await owner.delete(`/users/${second.body.id}`).expect(404);
  });
});

describe('dispositivos', () => {
  it('solo el dueño los gestiona', async () => {
    const reception = await api.as('reception');
    await reception.get('/devices').expect(403);
    await reception.post('/devices/pairing-code').expect(403);
  });

  it('autoriza un segundo dispositivo con un código de un solo uso', async () => {
    const owner = await api.as('owner');
    const before = await owner.get('/devices').expect(200);
    expect(before.body).toHaveLength(1);
    expect(before.body[0]).toMatchObject({ name: 'Primer dispositivo', current: true });

    const { body: pairing } = await owner.post('/devices/pairing-code').expect(201);
    expect(pairing.code).toMatch(/^\d{8}$/);
    expect(new Date(pairing.expiresAt).getTime()).toBeGreaterThan(Date.now() + 9 * 60_000);

    const bad = await api.anon('post', '/auth/devices/enroll').send({ code: '1234567', name: 'iPad' }).expect(400);
    expect(bad.body.message).toBe('El código son 8 dígitos');
    const wrong = pairing.code === '00000000' ? '00000001' : '00000000';
    const denied = await api.anon('post', '/auth/devices/enroll').send({ code: wrong, name: 'iPad' }).expect(403);
    expect(denied.body.message).toMatch(/Código incorrecto o caducado/);

    const enrolled = await api.anon('post', '/auth/devices/enroll').send({ code: pairing.code, name: '  iPad del taller ' }).expect(201);
    expect(enrolled.body.device.name).toBe('iPad del taller');
    const token: string = enrolled.body.deviceToken;
    // El código ya no sirve para otro.
    await api.anon('post', '/auth/devices/enroll').send({ code: pairing.code, name: 'Otro' }).expect(403);

    // Desde el nuevo dispositivo se ve el equipo y se entra.
    await api.anon('get', '/auth/team').set('x-device-token', token).expect(200);
    const login = await api.anon('post', '/auth/login').set('x-device-token', token).send({ userId: api.ids.ana, pin: TEAM.ana.pin }).expect(201);
    expect(login.body.deviceToken).toBeUndefined();
    const ana = api.session(login.body.token, token);
    await ana.get('/auth/me').expect(200);

    const list = await owner.get('/devices').expect(200);
    expect(list.body.map((d: { name: string; current: boolean }) => [d.name, d.current])).toEqual([
      ['Primer dispositivo', true],
      ['iPad del taller', false],
    ]);

    // Quitarlo cierra sus sesiones y le cierra la puerta.
    const current = await owner.delete(`/devices/${before.body[0].id}`).expect(400);
    expect(current.body.message).toBe('No puedes quitar el dispositivo que estás usando');
    await owner.delete(`/devices/${enrolled.body.device.id}`).expect(204);
    await ana.get('/auth/me').expect(401);
    await api.anon('get', '/auth/team').set('x-device-token', token).expect(403);
    await owner.delete(`/devices/${enrolled.body.device.id}`).expect(404);
    expect(await owner.get('/devices').then((r) => r.body)).toHaveLength(1);
  });

  it('cinco códigos fallados anulan el código', async () => {
    const owner = await api.as('owner');
    const { body: pairing } = await owner.post('/devices/pairing-code').expect(201);
    const wrong = pairing.code === '00000000' ? '00000001' : '00000000';
    for (let i = 0; i < 5; i++) await api.anon('post', '/auth/devices/enroll').send({ code: wrong, name: 'x' }).expect(403);
    await api.anon('post', '/auth/devices/enroll').send({ code: pairing.code, name: 'x' }).expect(403);
  });

  it('un código nuevo anula el anterior, y caduca a los diez minutos', async () => {
    const owner = await api.as('owner');
    const first = (await owner.post('/devices/pairing-code').expect(201)).body.code as string;
    let second = (await owner.post('/devices/pairing-code').expect(201)).body.code as string;
    while (second === first) second = (await owner.post('/devices/pairing-code').expect(201)).body.code;
    await api.anon('post', '/auth/devices/enroll').send({ code: first, name: 'x' }).expect(403);
    await api.prisma.devicePairing.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await api.anon('post', '/auth/devices/enroll').send({ code: second, name: 'x' }).expect(403);
    expect(await api.prisma.device.count({ where: { revokedAt: null } })).toBe(1);
  });
});
