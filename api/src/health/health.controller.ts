import { Controller, Get, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AlertsService } from '../alerts/alerts.service.js';
import { Public } from '../common/decorators.js';
import { Channel, MessageStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const HOUR = 3_600_000;
/** Un mensaje puede esperar toda la noche al horario de envío, no más de un día. */
const QUEUE_STALE_MS = 26 * HOUR;
const FAILED_MIN = 3;

/** ¿Fallan los envíos? Al menos tres en la última hora y tantos como los que salieron. */
export const sendingOk = (failed: number, sent: number) => failed < FAILED_MIN || failed < sent;

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly alerts: AlertsService,
  ) {}

  /** Lo que mira Render para saber si el servicio está vivo. */
  @Public()
  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', time: new Date().toISOString() };
  }

  /**
   * Para el monitor externo: responde 503 si algo no va bien aunque la API
   * conteste. Solo dice qué comprobación falla, sin cifras ni datos.
   */
  @Public()
  @Get('deep')
  async deep(@Res({ passthrough: true }) res: Response) {
    const now = Date.now();
    const outbound = { channel: { in: [Channel.sms, Channel.email] } };
    const lastHour = { gte: new Date(now - HOUR) };
    const [failed, sent, stuck] = await Promise.all([
      this.prisma.message.count({ where: { ...outbound, status: MessageStatus.failed, sentAt: lastHour } }),
      this.prisma.message.count({
        where: { ...outbound, status: { in: [MessageStatus.sent, MessageStatus.delivered] }, sentAt: lastHour },
      }),
      this.prisma.message.count({
        where: { ...outbound, status: MessageStatus.queued, createdAt: { lt: new Date(now - QUEUE_STALE_MS) } },
      }),
    ]);
    const checks = {
      database: true, // las consultas de arriba ya la probaron
      clock: this.alerts.clockOk(now),
      queue: stuck === 0,
      sending: sendingOk(failed, sent),
      errors: this.alerts.errorsOk(now),
    };
    const ok = Object.values(checks).every(Boolean);
    if (!ok) res.status(503);
    return {
      status: ok ? 'ok' : 'degraded',
      checks: Object.fromEntries(Object.entries(checks).map(([k, v]) => [k, v ? 'ok' : 'fail'])),
      time: new Date(now).toISOString(),
    };
  }
}
