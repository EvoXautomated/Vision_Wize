import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { PrismaService } from '../../src/prisma/prisma.service.js';
import { admin, PREFIX, TEMPLATE, urlFor } from './db.js';

/** Equipo de las pruebas. Ningún PIN es de los «fáciles» que la API señala. */
export const TEAM = {
  owner: { fullName: 'Olga Dueña', pin: '2580' },
  reception: { fullName: 'Rosa Recepción', pin: '4821' },
  doctor: { fullName: 'Marco Médico', pin: '6193' },
  ana: { fullName: 'Ana Vendedora', pin: '7354' },
  luz: { fullName: 'Luz Vendedora', pin: '9046' },
} as const;
export type Who = keyof typeof TEAM;
const ROLE = { owner: 'owner', reception: 'reception', doctor: 'doctor', ana: 'seller', luz: 'seller' } as const;

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';

/** Cliente HTTP de una persona: mismas cabeceras que envía la app. */
export interface Session {
  token: string;
  get(path: string): request.Test;
  post(path: string, body?: object): request.Test;
  patch(path: string, body?: object): request.Test;
  put(path: string, body?: object): request.Test;
  delete(path: string): request.Test;
}

export interface Api {
  app: NestExpressApplication;
  prisma: PrismaService;
  /** Id de cada persona del equipo. */
  ids: Record<Who, string>;
  /** Token del primer dispositivo autorizado (lo crea el primer acceso). */
  device(): string | undefined;
  /** Petición sin sesión (rutas públicas). `path` va sin el prefijo /v1. */
  anon(method: Method, path: string): request.Test;
  /** Petición sin sesión del quiosco, con `X-Device-Token` (por defecto, el de `device()`). */
  kiosk(method: Method, path: string, deviceToken?: string): request.Test;
  /** Petición a una ruta fuera de /v1 (salud). */
  raw(method: Method, path: string): request.Test;
  login(who: Who, pin?: string): request.Test;
  /** Sesión de una persona del equipo (se reutiliza salvo que se pida una nueva). */
  as(who: Who, fresh?: boolean): Promise<Session>;
  /** Cliente HTTP con un token de sesión y de dispositivo cualesquiera. */
  session(token: string, deviceToken?: string): Session;
  close(): Promise<void>;
}

/**
 * Arranca la API completa (los mismos módulos, guardas y filtros que en
 * producción) sobre una base propia de este archivo de pruebas, con el equipo
 * ya creado y sin clientes.
 */
export async function startApi(): Promise<Api> {
  const name = `${PREFIX}_${randomUUID().slice(0, 8)}`;
  await admin(async (client) => {
    // Postgres no deja copiar la plantilla desde dos sesiones a la vez.
    await client.query('SELECT pg_advisory_lock(7310)');
    await client.query(`CREATE DATABASE "${name}" TEMPLATE "${TEMPLATE}"`);
  });
  process.env.DATABASE_URL = urlFor(name);
  // Se importan aquí: la configuración se lee al cargar el módulo.
  const { AppModule } = await import('../../src/app.module.js');
  const { configureApp } = await import('../../src/common/configure-app.js');
  const { PrismaService: Prisma } = await import('../../src/prisma/prisma.service.js');

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = configureApp(
    moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false, rawBody: true, logger: false }),
  );
  await app.init();
  const prisma = app.get(Prisma);

  const ids = {} as Record<Who, string>;
  for (const who of Object.keys(TEAM) as Who[]) {
    const { fullName, pin } = TEAM[who];
    const initials = fullName.split(' ').map((w) => w[0]).join('');
    const user = await prisma.user.create({ data: { fullName, initials, role: ROLE[who], pinHash: await bcrypt.hash(pin, 4) } });
    ids[who] = user.id;
  }

  const server = app.getHttpServer();
  let device: string | undefined;
  const withDevice = (t: request.Test) => (device ? t.set('x-device-token', device) : t);
  const anon = (method: Method, path: string) => request(server)[method](`/v1${path}`);
  const login = (who: Who, pin: string = TEAM[who].pin) =>
    withDevice(anon('post', '/auth/login')).send({ userId: ids[who], pin });

  const session = (token: string, deviceToken?: string): Session => {
    const call = (method: Method) => (path: string, body?: object) => {
      const t = anon(method, path).set('authorization', `Bearer ${token}`);
      const dev = deviceToken ?? device;
      if (dev) void t.set('x-device-token', dev);
      return body === undefined ? t : t.send(body);
    };
    return { token, get: call('get'), post: call('post'), patch: call('patch'), put: call('put'), delete: call('delete') };
  };

  const sessions = new Map<Who, Session>();
  const as = async (who: Who, fresh = false) => {
    const cached = sessions.get(who);
    if (cached && !fresh) return cached;
    const res = await login(who);
    if (res.status !== 201) throw new Error(`No se pudo entrar como ${who}: ${res.status} ${JSON.stringify(res.body)}`);
    device ??= res.body.deviceToken;
    const s = session(res.body.token);
    if (!fresh) sessions.set(who, s);
    return s;
  };

  return {
    app,
    prisma,
    ids,
    device: () => device,
    anon,
    kiosk: (method, path, deviceToken) => {
      const t = anon(method, path);
      const dev = deviceToken ?? device;
      return dev ? t.set('x-device-token', dev) : t;
    },
    raw: (method, path) => request(server)[method](path),
    login,
    as,
    session,
    close: async () => {
      await app.close();
      await admin((client) => client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
    },
  };
}
