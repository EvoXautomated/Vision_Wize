import { Injectable } from '@nestjs/common';
import { toDate } from '../common/normalize.js';
import { shopDate, shopDayStart } from '../common/tz.js';
import {
  AppointmentStatus,
  Channel,
  MessageKind,
  MessageStatus,
  Prisma,
  Role,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const DAY = 86_400_000;

/** `yyyy-MM-dd` desplazado `days` días. */
const shift = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * La última semana completa (lunes a domingo, hora de la tienda) antes de `now`,
 * y la anterior para comparar.
 */
export function lastWeek(now = new Date()) {
  const today = shopDate(now);
  const weekday = (new Date(`${today}T12:00:00.000Z`).getUTCDay() + 6) % 7; // lunes = 0
  const monday = shift(today, -weekday - 7);
  return {
    monday,
    sunday: shift(monday, 6),
    from: shopDayStart(monday),
    to: shopDayStart(shift(monday, 7)),
    prevFrom: shopDayStart(shift(monday, -7)),
  };
}

export interface WeekStats {
  newClients: number;
  visits: number;
  delivered: number;
  noShows: number;
  appointments: number;
  sent: number;
  failed: number;
  unsubscribed: number;
  reviews: number;
  campaigns: { name: string; recipients: number }[];
}

export interface SummaryData {
  shop: string;
  monday: string;
  sunday: string;
  week: WeekStats;
  prev: WeekStats;
  upcoming: { appointments: number; overdue: number; calls: number };
}

const dayName = (ymd: string, withMonth: boolean) =>
  new Date(`${ymd}T12:00:00.000Z`).toLocaleDateString('es-US', {
    timeZone: 'UTC',
    day: 'numeric',
    ...(withMonth ? { month: 'long' } : {}),
  });

/** Texto del correo (en español, como los demás mensajes de la óptica). */
export function renderSummary(d: SummaryData) {
  const sameMonth = d.monday.slice(0, 7) === d.sunday.slice(0, 7);
  const range = `del ${dayName(d.monday, !sameMonth)} al ${dayName(d.sunday, true)}`;
  const line = (label: string, now: number, before: number) => `${label}: ${now} (semana anterior: ${before})`;
  const { week: w, prev: p, upcoming: u } = d;
  const lines = [
    `Resumen de la semana ${range} en ${d.shop}.`,
    '',
    line('Clientes nuevos', w.newClients, p.newClients),
    line('Visitas', w.visits, p.visits),
    line('Lentes entregados', w.delivered, p.delivered),
    `Citas: ${w.appointments}, de ellas ${w.noShows} sin venir`,
    `Mensajes enviados: ${w.sent}${w.failed ? ` (${w.failed} fallaron)` : ''}`,
    `Peticiones de reseña: ${w.reviews}`,
    `Bajas de mensajes: ${w.unsubscribed}`,
  ];
  if (w.campaigns.length) {
    lines.push(`Campañas: ${w.campaigns.map((c) => `«${c.name}» a ${c.recipients}`).join(', ')}`);
  }
  lines.push(
    '',
    'Para esta semana:',
    `Citas agendadas en los próximos 7 días: ${u.appointments}`,
    `Clientes con la revisión vencida: ${u.overdue}`,
    `Llamadas pendientes en «Por llamar»: ${u.calls}`,
  );
  return {
    subject: `Resumen semanal de ${d.shop}: ${range}`,
    body: lines.join('\n'),
  };
}

/** Resumen semanal por correo al dueño (Anexo A, fase 1). */
@Injectable()
export class WeeklySummaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  private async stats(from: Date, to: Date): Promise<WeekStats> {
    const p = this.prisma;
    const range = { gte: from, lt: to };
    const sentOut = { channel: { in: [Channel.sms, Channel.email] }, kind: { not: MessageKind.weekly_summary } };
    const [newClients, visits, delivered, appts, sent, failed, unsubscribed, reviews, campaigns] = await Promise.all([
      p.client.count({ where: { deletedAt: null, mergedIntoId: null, createdAt: range } }),
      p.visit.count({ where: { createdAt: range, status: { not: 'cancelled' } } }),
      p.visit.count({ where: { deliveredAt: range } }),
      p.appointment.groupBy({ by: ['status'], where: { startsAt: range }, _count: { _all: true } }),
      p.message.count({ where: { ...sentOut, sentAt: range, status: { in: [MessageStatus.sent, MessageStatus.delivered] } } }),
      p.message.count({ where: { ...sentOut, createdAt: range, status: MessageStatus.failed } }),
      p.client.count({ where: { unsubscribedAt: range } }),
      p.message.count({ where: { kind: MessageKind.review, sentAt: range, status: { in: [MessageStatus.sent, MessageStatus.delivered] } } }),
      p.campaign.findMany({ where: { sentAt: range }, select: { name: true, recipients: true }, orderBy: { sentAt: 'asc' } }),
    ]);
    const by = Object.fromEntries(appts.map((a) => [a.status, a._count._all])) as Record<string, number>;
    return {
      newClients,
      visits,
      delivered,
      noShows: by[AppointmentStatus.no_show] ?? 0,
      appointments: Object.entries(by)
        .filter(([s]) => s !== AppointmentStatus.cancelled)
        .reduce((n, [, c]) => n + c, 0),
      sent,
      failed,
      unsubscribed,
      reviews,
      campaigns,
    };
  }

  /** Datos y texto del resumen de la última semana completa. */
  async build(now = new Date()) {
    const w = lastWeek(now);
    const { business, messages } = await this.settings.all();
    const today = toDate(shopDate(now))!;
    const [week, prev, appointments, overdue, calls] = await Promise.all([
      this.stats(w.from, w.to),
      this.stats(w.prevFrom, w.from),
      this.prisma.appointment.count({
        where: {
          startsAt: { gte: now, lt: new Date(now.getTime() + 7 * DAY) },
          status: { in: [AppointmentStatus.scheduled, AppointmentStatus.confirmed] },
        },
      }),
      this.prisma.client.count({ where: { deletedAt: null, mergedIntoId: null, nextExamDue: { lte: today } } }),
      this.prisma.message.count({ where: { channel: Channel.call, status: MessageStatus.queued } }),
    ]);
    const data: SummaryData = {
      shop: messages.signature || business.name,
      monday: w.monday,
      sunday: w.sunday,
      week,
      prev,
      upcoming: { appointments, overdue, calls },
    };
    return { ...renderSummary(data), monday: w.monday };
  }

  /** Dueños activos con correo: a quién se envía. */
  recipients() {
    return this.prisma.user.findMany({
      where: { role: Role.owner, active: true, deletedAt: null, email: { not: null } },
      select: { id: true, email: true },
    });
  }

  /**
   * Pone en cola el resumen de la semana pasada para cada dueño, una sola vez
   * por semana (`weekly:<dueño>:<lunes>`). Con `force` se envía otra vez
   * (botón «Enviármelo ahora»). Devuelve cuántos se pusieron en cola.
   */
  async enqueue(now = new Date(), force = false) {
    const owners = await this.recipients();
    if (!owners.length) return 0;
    const { monday } = lastWeek(now);
    const pending = force
      ? owners
      : (await Promise.all(owners.map(async (o) => {
          const done = await this.prisma.message.findUnique({ where: { dedupeKey: `weekly:${o.id}:${monday}` }, select: { id: true } });
          return done ? null : o;
        }))).filter((o): o is (typeof owners)[number] => !!o);
    if (!pending.length) return 0;
    const summary = await this.build(now);
    let count = 0;
    for (const o of pending) {
      try {
        await this.prisma.message.create({
          data: {
            channel: Channel.email,
            kind: MessageKind.weekly_summary,
            to: o.email,
            subject: summary.subject,
            body: summary.body,
            dedupeKey: force ? null : `weekly:${o.id}:${monday}`,
          },
        });
        count++;
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
    return count;
  }
}
