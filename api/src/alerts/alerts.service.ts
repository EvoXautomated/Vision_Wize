import { Injectable, Logger } from '@nestjs/common';
import { sendEmail } from '../messages/transports.js';

const HOUR = 3_600_000;
/** Un aviso por causa y hora: una avería no debe llenar el buzón. */
const THROTTLE_MS = HOUR;
/** Ventana y umbral de errores internos para dar la API por degradada. */
const ERROR_WINDOW_MS = 15 * 60_000;
const ERROR_LIMIT = 5;
/** El reloj de los mensajes corre cada 10 minutos: dos vueltas perdidas y media. */
const CLOCK_STALE_MS = 25 * 60_000;

/** Quién recibe los avisos técnicos (`ALERT_EMAIL`, varias separadas por comas). */
export function alertRecipients(raw = process.env.ALERT_EMAIL) {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.includes('@'));
}

/** Primera línea de un error, sin volcados largos (pueden traer datos de clientes). */
export function errorLine(err: unknown) {
  const e = err as { name?: string; message?: string } | null;
  const text = typeof e?.message === 'string' ? e.message : String(err);
  const first = text.split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  return `${e?.name ?? 'Error'}: ${first}`.slice(0, 200);
}

type Sender = (to: string, subject: string, body: string) => Promise<unknown>;

/**
 * Avisos técnicos por correo a quien mantiene el sistema: errores internos,
 * envíos que fallan y el reloj de los mensajes. Además lleva la cuenta que
 * usa `/health/deep`, que un monitor externo consulta (así una avería del
 * propio correo también se detecta).
 */
@Injectable()
export class AlertsService {
  private readonly log = new Logger(AlertsService.name);
  private readonly startedAt = Date.now();
  private readonly last = new Map<string, { at: number; muted: number }>();
  private errors: number[] = [];
  private clockAt: number | null = null;
  /** Se puede sustituir en las pruebas. */
  send: Sender = (to, subject, body) =>
    sendEmail(to, subject, body, 'Aviso automático del sistema de la óptica.');

  /**
   * Envía un aviso, como mucho uno por `key` y hora; los repetidos se cuentan
   * y se mencionan en el siguiente. Nunca lanza: un aviso no debe romper nada.
   */
  async notify(key: string, subject: string, body: string, now = Date.now()) {
    const prev = this.last.get(key);
    if (prev && now - prev.at < THROTTLE_MS) {
      prev.muted++;
      return false;
    }
    this.last.set(key, { at: now, muted: 0 });
    const text = prev?.muted ? `${body}\n\nOtras ${prev.muted} veces desde el aviso anterior.` : body;
    this.log.warn(`${subject} — ${body.replaceAll('\n', ' · ')}`);
    const to = alertRecipients();
    await Promise.all(
      to.map((address) =>
        this.send(address, `[Vision Wize] ${subject}`, text).catch((e) =>
          this.log.error(`No se pudo enviar el aviso a ${address}: ${errorLine(e)}`),
        ),
      ),
    );
    return true;
  }

  /** Error interno (500) en una petición. Sin cadena de consulta: puede llevar búsquedas. */
  serverError(method: string, path: string, err: unknown, now = Date.now()) {
    this.errors.push(now);
    this.errors = this.errors.filter((t) => now - t < ERROR_WINDOW_MS);
    const route = `${method} ${path.split('?')[0]}`;
    void this.notify('error', 'Error interno en la API', `${route}\n${errorLine(err)}`, now);
  }

  /** El reloj de los mensajes terminó una vuelta sin errores. */
  clockBeat(now = Date.now()) {
    this.clockAt = now;
  }

  recentErrors(now = Date.now()) {
    return this.errors.filter((t) => now - t < ERROR_WINDOW_MS).length;
  }

  errorsOk(now = Date.now()) {
    return this.recentErrors(now) < ERROR_LIMIT;
  }

  /** ¿Late el reloj? Con el reloj desactivado (pruebas) no se comprueba. */
  clockOk(now = Date.now()) {
    if (process.env.DISABLE_CRON === 'true') return true;
    return now - (this.clockAt ?? this.startedAt) < CLOCK_STALE_MS;
  }
}
