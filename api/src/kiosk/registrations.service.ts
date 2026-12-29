import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService, diff } from '../audit/audit.service.js';
import { ClientsService } from '../clients/clients.service.js';
import type { AuthUser } from '../common/decorators.js';
import type { Lang } from '../common/error-i18n.js';
import { shopDate, shopDayRange } from '../common/tz.js';
import {
  type Client,
  ConsentSource,
  Prisma,
  RegistrationOutcome,
  RegistrationResolution,
  type SelfRegistration,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PendingChanges } from './kiosk.service.js';
import { type RegistrationJson, toRegistrationJson } from './registration-json.js';

export type { RegistrationJson } from './registration-json.js';

/** Campos de cada canal: el dato y su consentimiento. */
const CHANNELS = [
  { key: 'phone', consent: 'smsConsent', at: 'smsConsentAt', text: 'smsConsentText', source: 'smsConsentSource' },
  { key: 'phone', consent: 'smsPromoConsent', at: 'smsPromoConsentAt', text: 'smsPromoConsentText', source: 'smsPromoConsentSource' },
  { key: 'email', consent: 'emailConsent', at: 'emailConsentAt', text: 'emailConsentText', source: 'emailConsentSource' },
] as const;

/**
 * Consentimientos al aplicar un dato nuevo: el consentimiento vale para el dato
 * para el que se dio. El que viajaba con el cambio sustituye al de la ficha; si
 * no viajaba ninguno, se retira el de la ficha, salvo que el equipo ya hubiera
 * puesto ese mismo dato y dado el consentimiento después del registro (entonces
 * consta que se dio para el dato nuevo).
 */
function consentChanges(before: Client, pending: PendingChanges, registeredAt: Date): Prisma.ClientUncheckedUpdateInput {
  const data: Prisma.ClientUncheckedUpdateInput = {};
  for (const ch of CHANNELS) {
    const typed = pending[ch.key];
    if (!typed) continue;
    const given = pending[ch.consent];
    const current = before[ch.at];
    if (given) {
      // Viene del quiosco, o de una ficha unida (con el origen que tenía allí).
      Object.assign(data, { [ch.at]: new Date(given.at), [ch.text]: given.text, [ch.source]: given.source ?? ConsentSource.kiosk });
    } else if (current && !(before[ch.key] === typed && current > registeredAt)) {
      Object.assign(data, { [ch.at]: null, [ch.text]: null, [ch.source]: null });
    }
  }
  return data;
}

/** Lo que el equipo ve y resuelve de los registros del quiosco. */
@Injectable()
export class RegistrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clients: ClientsService,
    private readonly audit: AuditService,
  ) {}

  /** Registros de hoy (día de la tienda) de fichas que el usuario ve, por hora. */
  async today(user: AuthUser): Promise<(RegistrationJson & { client: { id: string; fullName: string } })[]> {
    const [start, end] = shopDayRange(shopDate());
    const rows = await this.prisma.selfRegistration.findMany({
      where: { createdAt: { gte: start, lt: end }, client: await this.clients.visibleWhere(user) },
      include: { client: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const names = await this.clients.visibleNames(
      [...new Set(rows.map((r) => r.duplicateOfId).filter((id): id is string => !!id))],
      user,
    );
    const stale = await this.clients.staleDuplicates({ id: { in: rows.map((r) => r.id) } });
    return rows.map(({ client, ...r }) => ({
      // Un aviso de duplicado cuya ficha candidata ya no existe cuenta como resuelto.
      ...toRegistrationJson(stale.has(r.id) ? { ...r, needsReview: false } : r, (r.duplicateOfId && names.get(r.duplicateOfId)) || null),
      client: { id: client.id, fullName: `${client.firstName} ${client.lastName}`.trim() },
    }));
  }

  /** Aplica el teléfono o correo pendiente con su consentimiento; con `force`, aunque sea de otro cliente. */
  async apply(id: string, force: boolean, user: AuthUser, lang: Lang): Promise<void> {
    const r = await this.open(id, user);
    const pending = r.pending as PendingChanges;
    // Un duplicado se resuelve uniendo, vinculando o con «son personas distintas».
    if (r.outcome === RegistrationOutcome.possible_duplicate || !Object.keys(pending).length) {
      throw new BadRequestException('Este aviso no admite esa acción');
    }
    // Todo en una transacción: si el cierre falla (otra persona lo resolvió a
    // la vez), el teléfono o correo tampoco cambia.
    const finish = async (tx: Prisma.TransactionClient, before: Client) => {
      const data = consentChanges(before, pending, r.createdAt);
      if (Object.keys(data).length) await tx.client.update({ where: { id: r.clientId }, data });
      const changes = diff(before as unknown as Record<string, unknown>, data as Record<string, unknown>);
      await this.close(tx, r, RegistrationResolution.applied, user, changes);
    };
    if (pending.phone || pending.email) {
      // Mismas validaciones que editar la ficha: 409 si ya es de otro cliente.
      await this.clients.update(r.clientId, { phone: pending.phone, email: pending.email, force }, user, lang, { inTx: finish });
    } else {
      await this.prisma.$transaction(async (tx) => finish(tx, await tx.client.findUniqueOrThrow({ where: { id: r.clientId } })));
    }
  }

  /** Descarta los cambios pendientes sin tocar la ficha (su consentimiento se pierde). */
  async dismiss(id: string, user: AuthUser): Promise<void> {
    const r = await this.open(id, user);
    if (r.outcome !== RegistrationOutcome.matched) throw new BadRequestException('Este aviso no admite esa acción');
    await this.prisma.$transaction((tx) => this.close(tx, r, RegistrationResolution.dismissed, user));
  }

  /** «Son personas distintas»: cierra el aviso de posible duplicado. */
  async distinct(id: string, user: AuthUser): Promise<void> {
    const r = await this.open(id, user);
    if (r.outcome !== RegistrationOutcome.possible_duplicate) {
      throw new BadRequestException('Este aviso no admite esa acción');
    }
    await this.prisma.$transaction((tx) => this.close(tx, r, RegistrationResolution.distinct, user));
  }

  /** Registro con aviso abierto de una ficha que el usuario ve. */
  private async open(id: string, user: AuthUser) {
    const r = await this.prisma.selfRegistration.findFirst({
      where: { id, needsReview: true, client: await this.clients.visibleWhere(user) },
    });
    if (!r) throw new NotFoundException('Aviso no encontrado');
    return r;
  }

  private async close(
    tx: Prisma.TransactionClient,
    r: SelfRegistration,
    resolution: RegistrationResolution,
    user: AuthUser,
    changes: Record<string, unknown> = {},
  ) {
    // Solo si sigue abierto: dos personas resolviendo a la vez no lo cierran dos veces.
    const { count } = await tx.selfRegistration.updateMany({
      where: { id: r.id, needsReview: true },
      data: { needsReview: false, resolution, resolvedAt: new Date(), resolvedById: user.id },
    });
    if (!count) throw new NotFoundException('Aviso no encontrado');
    await this.audit.log(user.id, 'client', r.clientId, 'registration', { resolution, registrationId: r.id, ...changes }, tx);
  }
}
