import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AlertsService, errorLine } from '../alerts/alerts.service.js';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Lang } from '../common/error-i18n.js';
import { toDate, ymd } from '../common/normalize.js';
import { SHOP_TZ, shopDate } from '../common/tz.js';
import {
  AppointmentStatus,
  Channel,
  type Client,
  ContactPref,
  MessageKind,
  MessageStatus,
  Prisma,
  VisitStatus,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { toGsm } from '../common/gsm.js';
import { type SendResult, sendEmail, sendSms } from './transports.js';
import { WeeklySummaryService } from './weekly-summary.service.js';

/** Mensajes de seguimiento/marketing: se respeta la baja. */
const MARKETING: MessageKind[] = [
  MessageKind.exam_reminder,
  MessageKind.exam_reminder_2,
  MessageKind.welcome,
  MessageKind.birthday,
  MessageKind.review,
  MessageKind.campaign,
];

/**
 * SMS que no son avisos de su atención (citas, revisiones, lentes listos): piden
 * el consentimiento de promociones, que el cliente da aparte.
 */
const SMS_PROMO: MessageKind[] = [
  MessageKind.welcome,
  MessageKind.birthday,
  MessageKind.review,
  MessageKind.campaign,
];

/** Si no se le puede escribir, van a la lista «por llamar». */
const CALL_FALLBACK: MessageKind[] = [
  MessageKind.exam_reminder,
  MessageKind.exam_reminder_2,
  MessageKind.ready,
];

const SUBJECTS: Record<Lang, Partial<Record<MessageKind, string>>> = {
  es: {
    exam_reminder: 'Es hora de su revisión de la vista',
    exam_reminder_2: 'Su revisión de la vista sigue pendiente',
    appt_confirmation: 'Su cita está confirmada',
    appt_reminder: 'Recordatorio de su cita',
    ready: 'Sus lentes están listos',
    welcome: 'Gracias por su visita',
    birthday: '¡Feliz cumpleaños!',
    review: '¿Qué tal sus lentes nuevos?',
  },
  en: {
    exam_reminder: 'It’s time for your eye exam',
    exam_reminder_2: 'Your eye exam is still due',
    appt_confirmation: 'Your appointment is confirmed',
    appt_reminder: 'Appointment reminder',
    ready: 'Your glasses are ready',
    welcome: 'Thank you for your visit',
    birthday: 'Happy birthday!',
    review: 'How are your new glasses?',
  },
};

/** Idioma de los mensajes de un cliente (`Client.lang`); lo que no sea inglés es español. */
export const clientLang = (c: { lang?: string | null } | null | undefined): Lang => (c?.lang === 'en' ? 'en' : 'es');
const DATE_LOCALE: Record<Lang, string> = { es: 'es-US', en: 'en-US' };

/** Una petición de reseña como mucho cada tanto, aunque recoja varios pedidos. */
const REVIEW_EVERY_DAYS = 365;

const fmtDate = (d: Date, lang: Lang) =>
  d.toLocaleDateString(DATE_LOCALE[lang], { timeZone: SHOP_TZ, weekday: 'long', day: 'numeric', month: 'long' });
const fmtTime = (d: Date, lang: Lang) =>
  d.toLocaleTimeString(DATE_LOCALE[lang], { timeZone: SHOP_TZ, hour: 'numeric', minute: '2-digit' });

const shopHour = (d = new Date()) =>
  Number(new Intl.DateTimeFormat('en-US', { timeZone: SHOP_TZ, hour: 'numeric', hourCycle: 'h23' }).format(d));

/** Causa de un fallo sin el texto del proveedor, que puede traer el teléfono o el correo. */
export const failureCause = (error?: string) => (error ?? 'Error desconocido').split(':')[0].slice(0, 60);

type ConsentState = Pick<Client, 'unsubscribedAt' | 'smsConsentAt' | 'smsPromoConsentAt' | 'emailConsentAt'>;

export interface EnqueueInput {
  client: Client;
  kind: MessageKind;
  /** Evita repetir el mismo aviso (p. ej. `exam:<cliente>:<fecha examen>`). */
  dedupeKey?: string;
  vars?: Record<string, string>;
  /** Texto propio (campañas); si no, la plantilla del tipo. */
  body?: string;
  subject?: string;
  campaignId?: string;
}

@Injectable()
export class MessagesService {
  private readonly log = new Logger(MessagesService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly weekly: WeeklySummaryService,
    private readonly alerts: AlertsService,
  ) {}

  // ───────────── Canal y texto ─────────────

  /** Si hoy tiene dado el permiso que pide este tipo de mensaje por este canal. */
  private permitted(client: ConsentState, channel: Channel, kind: MessageKind) {
    if (MARKETING.includes(kind) && client.unsubscribedAt) return false;
    if (channel === Channel.sms) return !!(SMS_PROMO.includes(kind) ? client.smsPromoConsentAt : client.smsConsentAt);
    // El correo de servicio (cita, lentes listos) no necesita consentimiento de marketing.
    return !!client.emailConsentAt || !MARKETING.includes(kind);
  }

  /** Canal por el que se le puede escribir, o el motivo por el que no. */
  channelFor(client: Client, kind: MessageKind): { channel: Channel; to: string | null } | { skip: string } {
    if (MARKETING.includes(kind) && client.unsubscribedAt) return { skip: 'El cliente se dio de baja' };
    const sms = client.phone && this.permitted(client, Channel.sms, kind) ? client.phone : null;
    const email = client.email && this.permitted(client, Channel.email, kind) ? client.email : null;
    const order: Channel[] =
      client.contactPref === ContactPref.email ? [Channel.email, Channel.sms]
        : client.contactPref === ContactPref.sms ? [Channel.sms, Channel.email]
          : [];
    for (const ch of order) {
      if (ch === Channel.sms && sms) return { channel: ch, to: sms };
      if (ch === Channel.email && email) return { channel: ch, to: email };
    }
    if (CALL_FALLBACK.includes(kind) && client.phone && client.contactPref !== ContactPref.none) {
      return { channel: Channel.call, to: client.phone };
    }
    return { skip: client.contactPref === ContactPref.none ? 'No quiere avisos' : 'Sin teléfono o correo con permiso' };
  }

  async render(template: string, client: Client, vars: Record<string, string> = {}) {
    const { business, messages } = await this.settings.all();
    const all: Record<string, string> = {
      nombre: client.firstName,
      optica: messages.signature || business.name,
      telefono: business.phone,
      resena: business.googleReviewUrl,
      ...vars,
    };
    return template.replace(/\{(\w+)\}/g, (m, k: string) => all[k] ?? m);
  }

  /** Crea el mensaje (o lo marca como no enviado y por qué). Idempotente con `dedupeKey`. */
  async enqueue(input: EnqueueInput) {
    const { client, kind } = input;
    const { messages } = await this.settings.all();
    const target = this.channelFor(client, kind);
    // La plantilla y el asunto, en el idioma del cliente; el texto propio de una campaña va tal cual.
    const lang = clientLang(client);
    const template = input.body ?? (lang === 'en' ? messages.templatesEn : messages.templates)[kind] ?? '';
    const body = await this.render(template, client, input.vars);
    const subject = input.subject ?? SUBJECTS[lang][kind] ?? null;
    try {
      return await this.prisma.message.create({
        data: {
          clientId: client.id,
          kind,
          dedupeKey: input.dedupeKey,
          campaignId: input.campaignId,
          body,
          subject,
          ...('skip' in target
            ? { channel: Channel.sms, status: MessageStatus.skipped, error: target.skip }
            : { channel: target.channel, to: target.to }),
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null; // ya enviado
      throw e;
    }
  }

  private isEnabled(kind: string, enabled: Record<string, boolean>) {
    const k = kind === 'exam_reminder_2' ? 'exam_reminder' : kind;
    return enabled[k] !== false;
  }

  // ───────────── Disparadores ─────────────

  async readyNotice(visitId: string) {
    const { messages } = await this.settings.all();
    if (!this.isEnabled('ready', messages.enabled)) return;
    const visit = await this.prisma.visit.findUnique({ where: { id: visitId }, include: { client: true } });
    if (!visit) return;
    await this.enqueue({ client: visit.client, kind: MessageKind.ready, dedupeKey: `ready:${visit.id}` });
    await this.flush();
  }

  async appointmentConfirmation(appointmentId: string) {
    const { messages } = await this.settings.all();
    if (!this.isEnabled('appt_confirmation', messages.enabled)) return;
    const a = await this.prisma.appointment.findUnique({ where: { id: appointmentId }, include: { client: true } });
    if (!a) return;
    const m = await this.enqueue({
      client: a.client,
      kind: MessageKind.appt_confirmation,
      // Si se mueve la cita, se confirma la nueva hora.
      dedupeKey: `apptc:${a.id}:${a.startsAt.toISOString()}`,
      vars: { fecha: fmtDate(a.startsAt, clientLang(a.client)), hora: fmtTime(a.startsAt, clientLang(a.client)) },
    });
    if (m) await this.prisma.appointment.update({ where: { id: a.id }, data: { confirmationSentAt: new Date() } });
    await this.flush();
  }

  /** La cita se canceló o cambió de hora: sus avisos que seguían en cola ya no salen. */
  async dropAppointmentNotices(appointmentId: string, reason: string) {
    await this.prisma.message.updateMany({
      where: {
        status: MessageStatus.queued,
        OR: [{ dedupeKey: { startsWith: `apptc:${appointmentId}:` } }, { dedupeKey: { startsWith: `apptr:${appointmentId}:` } }],
      },
      data: { status: MessageStatus.skipped, error: reason },
    });
  }

  /** Recordatorio 24 h antes, para citas de entre 20 y 28 horas desde ahora. */
  async appointmentReminders() {
    const now = Date.now();
    const appts = await this.prisma.appointment.findMany({
      where: {
        status: { in: [AppointmentStatus.scheduled, AppointmentStatus.confirmed] },
        startsAt: { gte: new Date(now + 20 * 3_600_000), lte: new Date(now + 28 * 3_600_000) },
        reminderSentAt: null,
        client: { deletedAt: null, mergedIntoId: null },
      },
      include: { client: true },
    });
    for (const a of appts) {
      await this.enqueue({
        client: a.client,
        kind: MessageKind.appt_reminder,
        dedupeKey: `apptr:${a.id}:${a.startsAt.toISOString()}`,
        vars: { fecha: fmtDate(a.startsAt, clientLang(a.client)), hora: fmtTime(a.startsAt, clientLang(a.client)) },
      });
      await this.prisma.appointment.update({ where: { id: a.id }, data: { reminderSentAt: new Date() } });
    }
    return appts.length;
  }

  /** Clientes sin cita futura (si ya pidieron cita, no se les recuerda). */
  private noFutureAppointment(): Prisma.ClientWhereInput {
    return {
      appointments: {
        none: {
          startsAt: { gte: new Date() },
          status: { in: [AppointmentStatus.scheduled, AppointmentStatus.confirmed] },
        },
      },
    };
  }

  /** Revisión anual (y segundo aviso), bienvenida y cumpleaños. Idempotente. */
  async dailyFollowUps() {
    const { messages, secondReminderDays, business } = await this.settings.all();
    const todayYmd = shopDate();
    const today = toDate(todayYmd)!;
    const alive = { deletedAt: null, mergedIntoId: null };
    let count = 0;

    if (this.isEnabled('exam_reminder', messages.enabled)) {
      // Solo los vencidos en los últimos 60 días: una importación antigua no dispara cientos de avisos.
      const due = await this.prisma.client.findMany({
        where: {
          ...alive,
          ...this.noFutureAppointment(),
          nextExamDue: { lte: today, gte: new Date(today.getTime() - 60 * 86_400_000) },
        },
      });
      for (const c of due) {
        if (await this.enqueue({ client: c, kind: MessageKind.exam_reminder, dedupeKey: `exam:${c.id}:${ymd(c.lastExamAt)}` })) count++;
      }

      if (secondReminderDays > 0) {
        const firsts = await this.prisma.message.findMany({
          where: {
            kind: MessageKind.exam_reminder,
            status: { in: [MessageStatus.sent, MessageStatus.delivered, MessageStatus.done] },
            createdAt: { lte: new Date(Date.now() - secondReminderDays * 86_400_000) },
            client: { ...alive, ...this.noFutureAppointment(), nextExamDue: { lte: today } },
          },
          include: { client: true },
        });
        for (const m of firsts) {
          const c = m.client!;
          // Solo si sigue pendiente el mismo examen del primer aviso.
          if (m.dedupeKey !== `exam:${c.id}:${ymd(c.lastExamAt)}`) continue;
          if (await this.enqueue({ client: c, kind: MessageKind.exam_reminder_2, dedupeKey: `exam2:${c.id}:${ymd(c.lastExamAt)}` })) count++;
        }
      }
    }

    if (this.isEnabled('welcome', messages.enabled)) {
      const fresh = await this.prisma.client.findMany({
        where: { ...alive, firstVisitAt: { gte: new Date(Date.now() - 3 * 86_400_000), lte: new Date(Date.now() - 3_600_000) } },
      });
      for (const c of fresh) {
        if (await this.enqueue({ client: c, kind: MessageKind.welcome, dedupeKey: `welcome:${c.id}` })) count++;
      }
    }

    if (this.isEnabled('review', messages.enabled) && business.googleReviewUrl.trim()) {
      count += await this.reviewRequests();
    }

    if (this.isEnabled('birthday', messages.enabled)) {
      const [, mm, dd] = todayYmd.split('-').map(Number);
      const ids = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Client"
        WHERE "deletedAt" IS NULL AND "mergedIntoId" IS NULL AND "birthDate" IS NOT NULL
          AND EXTRACT(MONTH FROM "birthDate") = ${mm} AND EXTRACT(DAY FROM "birthDate") = ${dd}`;
      const people = await this.prisma.client.findMany({ where: { id: { in: ids.map((r) => r.id) } } });
      for (const c of people) {
        if (await this.enqueue({ client: c, kind: MessageKind.birthday, dedupeKey: `bday:${c.id}:${todayYmd.slice(0, 4)}` })) count++;
      }
    }
    return count;
  }

  /**
   * Petición de reseña en Google al día siguiente de entregar los lentes
   * (entregas de hace entre 18 horas y 7 días). Una por entrega, y no si ya
   * se le pidió en el último año.
   */
  async reviewRequests() {
    const now = Date.now();
    const visits = await this.prisma.visit.findMany({
      where: {
        status: VisitStatus.delivered,
        deliveredAt: { gte: new Date(now - 7 * 86_400_000), lte: new Date(now - 18 * 3_600_000) },
        client: { deletedAt: null, mergedIntoId: null },
      },
      include: { client: true },
      orderBy: { deliveredAt: 'asc' },
    });
    let count = 0;
    for (const v of visits) {
      const asked = await this.prisma.message.count({
        where: {
          clientId: v.clientId,
          kind: MessageKind.review,
          dedupeKey: { not: `review:${v.id}` },
          status: { not: MessageStatus.skipped },
          createdAt: { gte: new Date(now - REVIEW_EVERY_DAYS * 86_400_000) },
        },
      });
      if (asked) continue;
      if (await this.enqueue({ client: v.client, kind: MessageKind.review, dedupeKey: `review:${v.id}` })) count++;
    }
    return count;
  }

  // ───────────── Envío ─────────────

  /** Envía lo que está en cola, solo dentro del horario de envío de la tienda. */
  async flush(force = false) {
    const { messages, business } = await this.settings.all();
    const hour = shopHour();
    if (!force && (hour < messages.sendFromHour || hour >= messages.sendToHour)) return 0;
    const queued = await this.prisma.message.findMany({
      where: { status: MessageStatus.queued, channel: { in: [Channel.email, Channel.sms] } },
      include: {
        client: {
          select: {
            unsubscribedAt: true, deletedAt: true, lang: true, phone: true, contactPref: true,
            smsConsentAt: true, smsPromoConsentAt: true, emailConsentAt: true,
          },
        },
      },
      take: 100,
      orderBy: { createdAt: 'asc' },
    });
    const failures: string[] = [];
    for (const m of queued) {
      // Reserva atómica: si otro envío ya lo tomó, se salta (sin SMS duplicados).
      const claimed = await this.prisma.message.updateMany({
        where: { id: m.id, status: MessageStatus.queued },
        data: { status: MessageStatus.sent, sentAt: new Date() },
      });
      if (!claimed.count) continue;
      // Pudo darse de baja (o borrarse la ficha) mientras esperaba en cola.
      if (m.client && (m.client.deletedAt || (MARKETING.includes(m.kind) && m.client.unsubscribedAt))) {
        await this.prisma.message.update({
          where: { id: m.id },
          data: { status: MessageStatus.skipped, sentAt: null, error: 'Se dio de baja antes del envío' },
        });
        continue;
      }
      // O retiró el permiso de ese canal: no sale. Si era un aviso que no puede perderse, queda para llamarle.
      if (m.client && !this.permitted(m.client, m.channel, m.kind)) {
        const call = CALL_FALLBACK.includes(m.kind) && m.client.phone && m.client.contactPref !== ContactPref.none;
        await this.prisma.message.update({
          where: { id: m.id },
          data: call
            ? { status: MessageStatus.queued, sentAt: null, channel: Channel.call, to: m.client.phone }
            : { status: MessageStatus.skipped, sentAt: null, error: 'Retiró el permiso antes del envío' },
        });
        continue;
      }
      const lang = clientLang(m.client);
      const smsText = MARKETING.includes(m.kind) ? `${m.body} ${lang === 'en' ? 'Reply STOP to unsubscribe.' : 'Resp. STOP para darse de baja.'}` : m.body;
      const smsBody = messages.smsPlainText ? toGsm(smsText) : smsText;
      // Un corte de red no debe dejar el mensaje como enviado ni parar la tanda.
      const res: SendResult = await (m.channel === Channel.sms
        ? sendSms(m.to!, smsBody)
        : sendEmail(
            m.to!,
            m.subject ?? business.name,
            m.body,
            this.emailFooter(m.clientId, business.name, lang),
            m.clientId && MARKETING.includes(m.kind) ? this.unsubscribeUrl(m.clientId) : undefined,
          )
      ).catch((e) => ({ ok: false, error: `Sin conexión con el proveedor: ${errorLine(e)}` }));
      if (!res.ok) failures.push(`${m.channel === Channel.sms ? 'SMS' : 'Correo'}: ${failureCause(res.error)}`);
      await this.prisma.message.update({
        where: { id: m.id },
        data: res.ok
          ? {
              status: MessageStatus.sent,
              sentAt: new Date(),
              providerId: res.providerId ?? null,
              // Se guarda el texto tal como lo recibió el cliente.
              ...(m.channel === Channel.sms ? { body: smsBody } : {}),
              error: res.dryRun ? 'Modo prueba: sin proveedor configurado' : null,
            }
          : { status: MessageStatus.failed, error: res.error?.slice(0, 500) },
      });
    }
    if (failures.length) {
      const causes = [...new Set(failures)].slice(0, 5).join('\n');
      void this.alerts.notify(
        'sending',
        `${failures.length === 1 ? 'Falló 1 envío' : `Fallaron ${failures.length} envíos`} de mensajes`,
        `De ${queued.length} en esta tanda. Causas:\n${causes}\n\nEl detalle está en Mensajes, dentro de la aplicación.`,
      );
    }
    return queued.length;
  }

  private unsubscribeUrl(clientId: string) {
    const base = process.env.PUBLIC_API_URL ?? 'http://localhost:4000';
    return `${base}/v1/public/unsubscribe/${clientId}/${this.unsubscribeSig(clientId)}`;
  }

  private emailFooter(clientId: string | null, name: string, lang: Lang = 'es') {
    if (!clientId) return name;
    return `${name}\n${lang === 'en' ? 'To stop receiving emails' : 'Para no recibir más correos'}: ${this.unsubscribeUrl(clientId)}`;
  }

  unsubscribeSig(clientId: string) {
    return createHmac('sha256', process.env.APP_SECRET ?? 'dev-secret').update(clientId).digest('base64url').slice(0, 22);
  }

  /** Comprueba la firma del enlace de baja (404 si no es válida). */
  checkUnsubscribeLink(clientId: string, sig: string) {
    const expected = Buffer.from(this.unsubscribeSig(clientId));
    const got = Buffer.from(sig);
    if (expected.length !== got.length || !timingSafeEqual(expected, got)) throw new NotFoundException();
  }

  async unsubscribe(linkId: string, sig: string) {
    this.checkUnsubscribeLink(linkId, sig);
    // Si la ficha del enlace se unió a otra, la baja es para la que queda.
    let clientId = linkId;
    for (let hops = 0; hops < 10; hops++) {
      const c = await this.prisma.client.findUnique({ where: { id: clientId }, select: { mergedIntoId: true } });
      if (!c?.mergedIntoId) break;
      clientId = c.mergedIntoId;
    }
    const done = await this.prisma.client.updateMany({
      where: { id: clientId, unsubscribedAt: null },
      data: { unsubscribedAt: new Date() },
    });
    if (!done.count) return; // ya estaba de baja
    await this.prisma.auditLog.create({
      data: { entity: 'client', entityId: clientId, action: 'update', changes: { unsubscribedAt: { from: null, to: 'enlace del correo' } } },
    });
  }

  /** Envía la cola entera por tandas (campañas grandes), sin solaparse con el reloj. */
  async flushAll() {
    if (this.running) return;
    this.running = true;
    try {
      for (let i = 0; i < 50; i++) {
        if (!(await this.flush())) break;
      }
    } catch (e) {
      this.log.error(e);
    } finally {
      this.running = false;
    }
  }

  /** Cada 10 minutos: seguimiento diario y resumen semanal (idempotentes), recordatorios de cita y envío. */
  @Cron(CronExpression.EVERY_10_MINUTES, { disabled: process.env.DISABLE_CRON === 'true' })
  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const { messages } = await this.settings.all();
      if (shopHour() >= messages.sendFromHour) await this.dailyFollowUps();
      // El de la semana pasada, una vez por semana: el lunes en cuanto abre el horario de envío.
      if (shopHour() >= messages.sendFromHour) await this.weekly.enqueue();
      await this.appointmentReminders();
      for (let i = 0; i < 50; i++) {
        if (!(await this.flush())) break;
      }
      this.alerts.clockBeat();
    } catch (e) {
      this.log.error(e);
      void this.alerts.notify('clock', 'El reloj de los mensajes falló', errorLine(e));
    } finally {
      this.running = false;
    }
  }

  // ───────────── Lista «por llamar» y registro ─────────────

  /** Avisos pendientes de llamar, solo de los clientes que `visible` deja ver. */
  async callList(visible: Prisma.ClientWhereInput) {
    const rows = await this.prisma.message.findMany({
      where: { channel: Channel.call, status: MessageStatus.queued, client: visible },
      include: { client: { select: { id: true, firstName: true, lastName: true, phone: true, lastExamAt: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((m) => ({
      id: m.id,
      kind: m.kind,
      createdAt: m.createdAt,
      body: m.body,
      client: { ...m.client!, lastExamAt: ymd(m.client!.lastExamAt) },
    }));
  }

  async markCalled(id: string, outcome: string | undefined, visible: Prisma.ClientWhereInput) {
    const done = await this.prisma.message.updateMany({
      where: { id, channel: Channel.call, status: MessageStatus.queued, client: visible },
      data: { status: MessageStatus.done, sentAt: new Date(), error: outcome ?? null },
    });
    if (!done.count) throw new NotFoundException('Llamada no encontrada');
  }

  async recent(limit = 100) {
    return this.prisma.message.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { client: { select: { id: true, firstName: true, lastName: true } } },
    });
  }
}

