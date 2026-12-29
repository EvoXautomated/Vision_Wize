import { Body, Controller, ForbiddenException, Headers, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '../common/decorators.js';
import { normalizePhone } from '../common/normalize.js';
import { MessageStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { validTwilioSignature } from './transports.js';

const STOP_WORDS = ['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'BAJA', 'PARAR'];
const START_WORDS = ['START', 'UNSTOP', 'YES', 'ALTA'];

/** Los dos permisos de SMS: avisos de la óptica y promociones. */
const SMS_CONSENTS = ['smsConsentAt', 'smsPromoConsentAt'] as const;

const STOP_NOTE = 'respondió STOP por SMS';
const START_NOTE = 'respondió START por SMS';

/** Webhooks de Twilio: estado de entrega de cada SMS y respuestas STOP/START. */
@ApiExcludeController()
@Public()
@Controller('public/twilio')
export class TwilioController {
  constructor(private readonly prisma: PrismaService) {}

  private check(req: Request, signature: string | undefined, body: Record<string, string>) {
    const url = `${process.env.PUBLIC_API_URL ?? ''}${req.originalUrl}`;
    if (!validTwilioSignature(url, body, signature)) throw new ForbiddenException();
  }

  /**
   * START solo deshace un STOP anterior: la ficha vuelve a como estaba. No crea un consentimiento
   * que no existía ni quita una baja hecha por otra vía (enlace del correo, spam, el equipo),
   * y no toca fichas borradas o unidas a otra.
   */
  private async undoStop(phone: string) {
    const clients = await this.prisma.client.findMany({
      where: { phone, unsubscribedAt: { not: null }, deletedAt: null, mergedIntoId: null },
      select: { id: true, unsubscribedAt: true },
    });
    for (const c of clients) {
      const [last] = await this.prisma.$queryRaw<{ changes: Record<string, { from?: unknown; to?: unknown }> }[]>`
        SELECT "changes" FROM "AuditLog"
        WHERE "entity" = 'client' AND "entityId" = ${c.id} AND jsonb_exists("changes", 'unsubscribedAt')
        ORDER BY "createdAt" DESC LIMIT 1`;
      if (last?.changes.unsubscribedAt?.to !== STOP_NOTE) continue;
      // Vuelve cada permiso de SMS que tenía (avisos y promociones se anotaron por separado).
      const back = SMS_CONSENTS.filter((k) => !!last.changes[k]?.from);
      const now = new Date();
      const done = await this.prisma.client.updateMany({
        where: { id: c.id, unsubscribedAt: c.unsubscribedAt },
        data: { unsubscribedAt: null, ...Object.fromEntries(back.map((k) => [k, now])) },
      });
      if (!done.count) continue;
      await this.prisma.auditLog.create({
        data: {
          entity: 'client',
          entityId: c.id,
          action: 'update',
          changes: {
            unsubscribedAt: { from: c.unsubscribedAt!.toISOString(), to: START_NOTE },
            ...Object.fromEntries(back.map((k) => [k, { from: null, to: now.toISOString() }])),
          },
        },
      });
    }
  }

  @Post('status')
  @HttpCode(204)
  async status(
    @Req() req: Request,
    @Headers('x-twilio-signature') signature: string | undefined,
    @Body() body: Record<string, string>,
  ) {
    this.check(req, signature, body);
    const map: Record<string, MessageStatus> = {
      delivered: MessageStatus.delivered,
      undelivered: MessageStatus.failed,
      failed: MessageStatus.failed,
    };
    const status = map[body.MessageStatus];
    if (!status || !body.MessageSid) return;
    await this.prisma.message.updateMany({
      where: { providerId: body.MessageSid },
      data: {
        status,
        error: status === MessageStatus.failed ? `Twilio ${body.ErrorCode ?? body.MessageStatus}` : null,
      },
    });
  }

  /** SMS entrante: STOP da de baja (Twilio ya bloquea el número; aquí se refleja en la ficha). */
  @Post('inbound')
  async inbound(
    @Req() req: Request,
    @Res() res: Response,
    @Headers('x-twilio-signature') signature: string | undefined,
    @Body() body: Record<string, string>,
  ) {
    this.check(req, signature, body);
    const word = (body.Body ?? '').trim().toUpperCase();
    const phone = normalizePhone(body.From);
    if (phone && STOP_WORDS.includes(word)) {
      const clients = await this.prisma.client.findMany({ where: { phone, unsubscribedAt: null }, select: { id: true, smsConsentAt: true, smsPromoConsentAt: true } });
      await this.prisma.client.updateMany({ where: { phone, unsubscribedAt: null }, data: { unsubscribedAt: new Date(), smsConsentAt: null, smsPromoConsentAt: null } });
      await this.prisma.auditLog.createMany({
        data: clients.map((c) => ({
          entity: 'client',
          entityId: c.id,
          action: 'update',
          changes: {
            unsubscribedAt: { from: null, to: STOP_NOTE },
            // Queda anotado si tenía permiso de SMS, para devolvérselo si responde START.
            ...Object.fromEntries(SMS_CONSENTS.filter((k) => c[k]).map((k) => [k, { from: c[k]!.toISOString(), to: null }])),
          },
        })),
      });
    } else if (phone && START_WORDS.includes(word)) {
      await this.undoStop(phone);
    }
    res.type('text/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  }
}
