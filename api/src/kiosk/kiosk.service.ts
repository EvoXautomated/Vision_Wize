import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AuditService, diff } from '../audit/audit.service.js';
import { DevicesService } from '../auth/devices.service.js';
import { ClientsService, type ConsentGiven, consentData, searchKeyOf } from '../clients/clients.service.js';
import { CONSENT_KINDS, type ConsentKind } from '../common/consent.js';
import type { Lang } from '../common/error-i18n.js';
import { normalizeEmail, normalizePhone, toDate, ymd } from '../common/normalize.js';
import {
  type Client,
  ConsentSource,
  ContactPref,
  Prisma,
  RegistrationOutcome,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { VisitsService } from '../visits/visits.service.js';
import { KioskRegistrationDto } from './kiosk.dto.js';
import { classify } from './match.js';

type Tx = Prisma.TransactionClient;

/** Lo que espera a que el equipo lo confirme (`SelfRegistration.pending`). */
export interface PendingChanges {
  phone?: string;
  email?: string;
  smsConsent?: PendingConsent;
  smsPromoConsent?: PendingConsent;
  emailConsent?: PendingConsent;
  resubscribe?: true;
}

/** Consentimiento que viaja con un dato pendiente; sin `source`, se dio en el quiosco. */
export interface PendingConsent {
  at: string;
  text: string;
  source?: ConsentSource;
}

/** El texto legal que vio el cliente ya no es el vigente (el iPad tenía la pantalla abierta de antes). */
export const CONSENT_CHANGED = 'consent_changed';

/** Tope de envíos por dispositivo: contra un iPad olvidado en modo registro y alguien jugando. */
export const KIOSK_LIMIT = { max: 30, windowMinutes: 10 };

const live = { deletedAt: null, mergedIntoId: null } satisfies Prisma.ClientWhereInput;

/** Cómo queda un canal (teléfono o correo) frente a la ficha existente. */
type Channel = 'none' | 'same' | 'filled' | 'pending';

@Injectable()
export class KioskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly devices: DevicesService,
    private readonly clients: ClientsService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly visits: VisitsService,
  ) {}

  /** Lo que necesita la pantalla del quiosco. Ningún dato de clientes. */
  async config(deviceToken: string | undefined, lang: Lang) {
    await this.devices.require(deviceToken);
    const { business, kiosk } = await this.settings.all();
    return {
      shop: business.name,
      consent: await this.clients.consentTexts(lang),
      // Enlaces que deben verse donde el cliente acepta (vacíos hasta que la óptica los ponga en Ajustes).
      legal: await this.clients.legalLinks(),
      sources: kiosk.sources,
    };
  }

  /**
   * Alta desde el iPad. Responde siempre `{ ok: true }` con datos válidos, sea
   * un cliente nuevo, la misma persona o un posible duplicado. En los tres
   * casos el cliente queda en recepción: registrarse es haber llegado.
   */
  async register(dto: KioskRegistrationDto, deviceToken: string | undefined, lang: Lang): Promise<{ ok: true }> {
    const deviceId = await this.devices.require(deviceToken);

    const firstName = dto.firstName.trim();
    if (!firstName) throw new BadRequestException('Escriba su nombre');
    const lastName = dto.lastName.trim();
    if (!lastName) throw new BadRequestException('Escriba sus apellidos');
    const phone = normalizePhone(dto.phone);
    if (phone && (phone.length < 11 || phone.length > 15)) throw new BadRequestException('Teléfono no válido');
    const email = normalizeEmail(dto.email);
    if (!phone && !email) throw new BadRequestException('Escriba un teléfono o un correo');
    if (((dto.smsConsent || dto.smsPromoConsent) && !phone) || (dto.emailConsent && !email)) {
      throw new BadRequestException('Falta el dato para ese aviso');
    }
    const searchKey = searchKeyOf(firstName, lastName);
    const birthDate = toDate(dto.birthDate);
    // «1985-02-30» pasa el formato pero no existe: no se deja correr al 2 de marzo.
    if (birthDate && (Number.isNaN(birthDate.getTime()) || ymd(birthDate) !== dto.birthDate)) {
      throw new BadRequestException('Fecha con formato aaaa-mm-dd');
    }
    const source = dto.source?.trim() || null;
    const texts = await this.clients.consentTexts(lang);
    // Se guarda el texto que genera la API, y solo si es el mismo que el cliente vio al marcar la casilla.
    if (CONSENT_KINDS.some((kind) => dto[`${kind}Consent`] && dto[`${kind}ConsentText`] !== texts[kind])) {
      throw new ConflictException({
        message: 'El texto del consentimiento cambió. Revíselo y vuelva a aceptar.',
        code: CONSENT_CHANGED,
      });
    }
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const since = new Date(now.getTime() - KIOSK_LIMIT.windowMinutes * 60_000);
      const recent = await tx.selfRegistration.count({ where: { deviceId, createdAt: { gte: since } } });
      if (recent >= KIOSK_LIMIT.max) {
        throw new HttpException('Demasiados registros seguidos. Avise al personal.', HttpStatus.TOO_MANY_REQUESTS);
      }

      // Dos envíos del mismo nombre (doble toque) se procesan uno tras otro.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${searchKey}))`;

      const or: Prisma.ClientWhereInput[] = [{ searchKey }];
      if (phone) or.push({ phone });
      if (email) or.push({ email });
      const candidates = await tx.client.findMany({
        where: { ...live, OR: or },
        orderBy: { updatedAt: 'desc' },
        take: 50,
      });
      const match = classify(
        { searchKey, phone, email, birthDate: ymd(birthDate) },
        candidates.map((c) => ({ id: c.id, searchKey: c.searchKey, phone: c.phone, email: c.email, birthDate: ymd(c.birthDate) })),
      );

      // La baja vale por canal: un teléfono o correo dado de baja en cualquier ficha no recibe consentimiento.
      const phoneOut = !!phone && (dto.smsConsent || dto.smsPromoConsent) && (await this.unsubscribed(tx, { phone }));
      const blocked: Record<ConsentKind, boolean> = {
        sms: !!dto.smsConsent && !!phoneOut,
        smsPromo: !!dto.smsPromoConsent && !!phoneOut,
        email: !!dto.emailConsent && !!email && (await this.unsubscribed(tx, { email })),
      };
      const pending: PendingChanges = {};
      if (blocked.sms || blocked.smsPromo || blocked.email) pending.resubscribe = true;
      const via = { via: 'kiosk', deviceId };

      if (match.kind === 'same') {
        const client = candidates.find((c) => c.id === match.id)!;
        const data = this.matchedChanges(client, dto, { phone, email, birthDate, source }, blocked, pending, texts, now);
        if (Object.keys(data).length) {
          await tx.client.update({ where: { id: client.id }, data });
          const changes = diff(client as unknown as Record<string, unknown>, data as Record<string, unknown>);
          await this.audit.log(null, 'client', client.id, 'update', { ...via, ...changes }, tx);
        }
        await this.record(tx, client.id, RegistrationOutcome.matched, null, pending, deviceId, lang);
        await this.visits.openFromKiosk(tx, client, via, now);
        return;
      }

      const consent = consentData(
        {
          sms: !!dto.smsConsent && !blocked.sms,
          smsPromo: !!dto.smsPromoConsent && !blocked.smsPromo,
          email: !!dto.emailConsent && !blocked.email,
        },
        null,
        texts,
        ConsentSource.kiosk,
        now,
      );
      const client = await tx.client.create({
        data: {
          firstName,
          lastName,
          searchKey,
          phone,
          email,
          birthDate,
          source,
          contactPref: phone ? ContactPref.sms : ContactPref.email,
          selfRegisteredAt: now,
          lang, // el idioma que eligió en el iPad es el de sus mensajes
          ...consent,
        },
      });
      const duplicateOfId = match.kind === 'possible_duplicate' ? match.id : null;
      await this.audit.log(null, 'client', client.id, 'create', {
        ...via,
        smsConsent: !!consent.smsConsentAt,
        smsPromoConsent: !!consent.smsPromoConsentAt,
        emailConsent: !!consent.emailConsentAt,
        ...(duplicateOfId ? { duplicateOfId } : {}),
      }, tx);
      await this.record(
        tx,
        client.id,
        duplicateOfId ? RegistrationOutcome.possible_duplicate : RegistrationOutcome.created,
        duplicateOfId,
        pending,
        deviceId,
        lang,
      );
      await this.visits.openFromKiosk(tx, client, via, now);
    });
    return { ok: true };
  }

  private async unsubscribed(tx: Tx, where: { phone: string } | { email: string }) {
    return (await tx.client.count({ where: { ...live, ...where, unsubscribedAt: { not: null } } })) > 0;
  }

  /**
   * Misma persona: rellena lo que la ficha no tenía; un teléfono o correo
   * distinto (y el consentimiento que lo acompaña) queda en `pending`.
   * Modifica `pending` y devuelve los cambios de la ficha.
   */
  private matchedChanges(
    client: Client,
    dto: KioskRegistrationDto,
    input: { phone: string | null; email: string | null; birthDate: Date | null; source: string | null },
    blocked: Record<ConsentKind, boolean>,
    pending: PendingChanges,
    texts: Record<ConsentKind, string>,
    now: Date,
  ): Prisma.ClientUncheckedUpdateInput {
    const data: Prisma.ClientUncheckedUpdateInput = {};
    const channel = (typed: string | null, current: string | null, key: 'phone' | 'email'): Channel => {
      if (!typed) return 'none';
      if (!current) {
        data[key] = typed;
        return 'filled';
      }
      if (current === typed) return 'same';
      pending[key] = typed;
      return 'pending';
    };
    const byPhone = channel(input.phone, client.phone, 'phone');
    const channels: Record<ConsentKind, Channel> = {
      sms: byPhone,
      smsPromo: byPhone,
      email: channel(input.email, client.email, 'email'),
    };
    if (input.birthDate && !client.birthDate) data.birthDate = input.birthDate;
    if (input.source && !client.source) data.source = input.source;

    // El quiosco no revierte una baja: queda como aviso para el personal.
    if (client.unsubscribedAt && CONSENT_KINDS.some((kind) => dto[`${kind}Consent`])) {
      pending.resubscribe = true;
      return data;
    }
    const given: ConsentGiven = {};
    for (const kind of CONSENT_KINDS) {
      const wanted = dto[`${kind}Consent`];
      const has = client[`${kind}ConsentAt`];
      if (!wanted || blocked[kind]) continue;
      // Con un dato nuevo, el consentimiento viaja con él aunque la ficha tuviera uno (era para el dato anterior).
      if (channels[kind] === 'pending') {
        pending[`${kind}Consent`] = { at: now.toISOString(), text: texts[kind] };
      } else if (!has) {
        given[kind] = true;
      }
    }
    Object.assign(data, consentData(given, client, texts, ConsentSource.kiosk, now));
    return data;
  }

  private record(
    tx: Tx,
    clientId: string,
    outcome: RegistrationOutcome,
    duplicateOfId: string | null,
    pending: PendingChanges,
    deviceId: string | null,
    lang: Lang,
  ) {
    return tx.selfRegistration.create({
      data: {
        clientId,
        deviceId,
        lang,
        outcome,
        duplicateOfId,
        pending: pending as Prisma.InputJsonValue,
        needsReview: outcome === RegistrationOutcome.possible_duplicate || Object.keys(pending).length > 0,
      },
    });
  }
}
