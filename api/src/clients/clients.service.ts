import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService, diff } from '../audit/audit.service.js';
import { CONSENT_KINDS, type ConsentKind, consentTexts } from '../common/consent.js';
import type { AuthUser } from '../common/decorators.js';
import type { Lang } from '../common/error-i18n.js';
import {
  addMonths,
  fold,
  normalizeEmail,
  normalizePhone,
  toDate,
  ymd,
} from '../common/normalize.js';
import { shopDate } from '../common/tz.js';
import {
  ConsentSource,
  ContactPref,
  Prisma,
  RegistrationOutcome,
  RegistrationResolution,
  Role,
  VisitStatus,
} from '../generated/prisma/client.js';
import { type RegistrationJson, toRegistrationJson } from '../kiosk/registration-json.js';
import type { PendingChanges } from '../kiosk/kiosk.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  CreateClientDto,
  DuplicatesQuery,
  ListClientsQuery,
  UpdateClientDto,
} from './clients.dto.js';

type Tx = Prisma.TransactionClient;

/** Pasos en los que el cliente sigue en la tienda (los mismos que impiden abrirle otra visita). */
const IN_SHOP: VisitStatus[] = [VisitStatus.reception, VisitStatus.exam, VisitStatus.sale];

/** Nombre completo sin tildes, en minúsculas y con un solo espacio entre palabras. */
export const searchKeyOf = (first: string, last: string) => fold(`${first} ${last}`).split(/\s+/).join(' ');

const clientInclude = {
  tags: { include: { tag: true } },
  seller: { select: { id: true, fullName: true, initials: true } },
} satisfies Prisma.ClientInclude;

type ClientRow = Prisma.ClientGetPayload<{ include: typeof clientInclude }>;

export const toClientJson = (c: ClientRow) => ({
  id: c.id,
  firstName: c.firstName,
  lastName: c.lastName,
  fullName: `${c.firstName} ${c.lastName}`.trim(),
  phone: c.phone,
  email: c.email,
  birthDate: ymd(c.birthDate),
  address: c.address,
  contactPref: c.contactPref,
  smsConsentAt: c.smsConsentAt,
  smsConsentText: c.smsConsentText,
  smsConsentSource: c.smsConsentSource,
  smsPromoConsentAt: c.smsPromoConsentAt,
  smsPromoConsentText: c.smsPromoConsentText,
  smsPromoConsentSource: c.smsPromoConsentSource,
  lang: c.lang,
  emailConsentAt: c.emailConsentAt,
  emailConsentText: c.emailConsentText,
  emailConsentSource: c.emailConsentSource,
  unsubscribedAt: c.unsubscribedAt,
  seller: c.seller,
  priorExamAt: ymd(c.priorExamAt),
  lastExamAt: ymd(c.lastExamAt),
  nextExamDue: ymd(c.nextExamDue),
  firstVisitAt: c.firstVisitAt,
  source: c.source,
  extra: c.extra,
  tags: c.tags.map((t) => ({ id: t.tag.id, name: t.tag.name, color: t.tag.color })),
  /** Alta del propio cliente en el iPad que el equipo aún no ha tocado. */
  selfRegistered: !!c.selfRegisteredAt && !c.confirmedAt,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

/**
 * Misma regla que `visibleWhere` para una ficha ya cargada: quien no ve las de
 * otras vendedoras ve las suyas y las autorregistradas que siguen sin vendedora.
 */
export const canSeeClient = (
  c: { sellerId: string | null; selfRegisteredAt: Date | null },
  user: AuthUser,
  readAll: boolean,
) => readAll || c.sellerId === user.id || (c.sellerId === null && c.selfRegisteredAt !== null);

/** Avisos de posible duplicado abiertos entre dos fichas, en cualquier sentido. */
const duplicatesBetween = (a: string, b: string): Prisma.SelfRegistrationWhereInput => ({
  needsReview: true,
  outcome: RegistrationOutcome.possible_duplicate,
  OR: [{ clientId: a, duplicateOfId: b }, { clientId: b, duplicateOfId: a }],
});

/** Ficha de otra vendedora en un aviso de duplicado: nombre y vendedora, nada más. */
const restrictedJson = (c: ClientRow) => ({
  ...toClientJson(c),
  phone: null,
  email: null,
  birthDate: null,
  address: null,
  smsConsentAt: null,
  smsConsentText: null,
  smsConsentSource: null,
  smsPromoConsentAt: null,
  smsPromoConsentText: null,
  smsPromoConsentSource: null,
  emailConsentAt: null,
  emailConsentText: null,
  emailConsentSource: null,
  unsubscribedAt: null,
  priorExamAt: null,
  lastExamAt: null,
  nextExamDue: null,
  firstVisitAt: null,
  source: null,
  extra: {},
  tags: [],
  restricted: true,
});

/** Campos que se copian de la ficha unida si la ficha que queda no los tiene. */
const FILLABLE = [
  'phone',
  'email',
  'birthDate',
  'address',
  'sellerId',
  'source',
  'firstVisitAt',
] as const;

/**
 * Cada canal con su consentimiento. Al unir, el consentimiento se copia entero
 * (fecha, texto y origen) o no se copia, y solo si vale para el dato que queda.
 */
const MERGE_CHANNELS = [
  { key: 'phone', consent: 'smsConsent', at: 'smsConsentAt', text: 'smsConsentText', source: 'smsConsentSource', norm: normalizePhone },
  { key: 'phone', consent: 'smsPromoConsent', at: 'smsPromoConsentAt', text: 'smsPromoConsentText', source: 'smsPromoConsentSource', norm: normalizePhone },
  { key: 'email', consent: 'emailConsent', at: 'emailConsentAt', text: 'emailConsentText', source: 'emailConsentSource', norm: normalizeEmail },
] as const;

type ConsentFields = {
  [K in ConsentKind as `${K}ConsentAt`]?: Date | null;
} & {
  [K in ConsentKind as `${K}ConsentText`]?: string | null;
} & {
  [K in ConsentKind as `${K}ConsentSource`]?: ConsentSource | null;
};

/** Qué consentimientos llegan marcados (true), retirados (false) o sin tocar (undefined). */
export type ConsentGiven = Partial<Record<ConsentKind, boolean>>;

/**
 * Campos de consentimiento a guardar. Al darlo se guardan la fecha, el texto
 * mostrado y el origen; al retirarlo se vacían. Si ya estaba dado, no cambia.
 */
export function consentData(
  given: ConsentGiven,
  before: { [K in ConsentKind as `${K}ConsentAt`]: Date | null } | null,
  texts: Record<ConsentKind, string>,
  source: ConsentSource,
  now = new Date(),
): ConsentFields {
  const data: Record<string, unknown> = {};
  for (const kind of CONSENT_KINDS) {
    const wanted = given[kind];
    if (wanted === undefined || wanted === !!before?.[`${kind}ConsentAt`]) continue;
    data[`${kind}ConsentAt`] = wanted ? now : null;
    data[`${kind}ConsentText`] = wanted ? texts[kind] : null;
    data[`${kind}ConsentSource`] = wanted ? source : null;
  }
  return data as ConsentFields;
}

@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
  ) {}

  // ───────────── Visibilidad ─────────────

  /**
   * Filtro de fichas visibles para el usuario. La vendedora sin permiso ve las
   * suyas y las autorregistradas que aún no tienen vendedora (`canSeeClient`).
   */
  async visibleWhere(user: AuthUser): Promise<Prisma.ClientWhereInput> {
    const base = { deletedAt: null, mergedIntoId: null };
    if (!(await this.settings.can(user.role, 'clients.readAll'))) {
      return { ...base, OR: [{ sellerId: user.id }, { sellerId: null, selfRegisteredAt: { not: null } }] };
    }
    return base;
  }

  async findVisible(id: string, user: AuthUser) {
    const client = await this.prisma.client.findFirst({
      where: { id, ...(await this.visibleWhere(user)) },
      include: clientInclude,
    });
    if (!client) {
      // Ficha unida: devuelve a dónde se fue para que la app redirija.
      const merged = await this.prisma.client.findUnique({
        where: { id },
        select: { mergedIntoId: true },
      });
      if (merged?.mergedIntoId) {
        throw new ConflictException({ message: 'Ficha unida a otra', mergedIntoId: merged.mergedIntoId });
      }
      throw new NotFoundException('Cliente no encontrado');
    }
    return client;
  }

  // ───────────── Listado y búsqueda ─────────────

  async list(query: ListClientsQuery, user: AuthUser) {
    const where: Prisma.ClientWhereInput = { AND: [await this.visibleWhere(user)] };
    const and = where.AND as Prisma.ClientWhereInput[];
    const q = query.q?.trim();
    if (q) and.push(this.searchWhere(q));
    if (query.tag) and.push({ tags: { some: { tag: { name: { equals: query.tag, mode: 'insensitive' } } } } });
    if (query.sellerId) and.push({ sellerId: query.sellerId === 'none' ? null : query.sellerId });
    if (query.review === '1') {
      const stale = await this.staleDuplicates();
      and.push({ registrations: { some: { needsReview: true, id: { notIn: [...stale] } } } });
    }
    const today = toDate(shopDate())!;
    if (query.exam === 'overdue') and.push({ nextExamDue: { lte: today } });
    if (query.exam === 'due_soon') {
      and.push({ nextExamDue: { gt: today, lte: addMonths(today, 1) } });
    }
    const limit = query.limit ?? 50;
    const [items, total] = await Promise.all([
      this.prisma.client.findMany({
        where,
        include: clientInclude,
        orderBy: q ? [{ updatedAt: 'desc' }] : [{ lastName: 'asc' }, { firstName: 'asc' }],
        take: limit,
        skip: query.offset ?? 0,
      }),
      this.prisma.client.count({ where }),
    ]);
    return { items: items.map(toClientJson), total };
  }

  /** Búsqueda por teléfono (dígitos), correo (con @), nombre (cada palabra) o etiqueta. */
  private searchWhere(q: string): Prisma.ClientWhereInput {
    const digits = q.replace(/\D/g, '');
    if (digits.length >= 3 && digits.length >= q.replace(/[\s()+.-]/g, '').length) {
      return { phone: { contains: digits } };
    }
    if (q.includes('@')) return { email: { contains: q.toLowerCase() } };
    const words = q.split(/\s+/).filter(Boolean);
    return {
      OR: [
        {
          AND: words.map((w) => ({
            searchKey: { contains: fold(w) },
          })),
        },
        { email: { contains: q.toLowerCase() } },
        { tags: { some: { tag: { name: { equals: q, mode: 'insensitive' } } } } },
      ],
    };
  }

  // ───────────── Duplicados ─────────────

  /** Posibles duplicados: mismo teléfono, mismo correo o mismo nombre completo. */
  async duplicates(q: DuplicatesQuery, user: AuthUser) {
    const phone = normalizePhone(q.phone);
    const email = normalizeEmail(q.email);
    const or: Prisma.ClientWhereInput[] = [];
    if (phone) or.push({ phone });
    if (email) or.push({ email });
    if (q.firstName?.trim() && q.lastName?.trim()) {
      or.push({
        firstName: { equals: q.firstName.trim(), mode: 'insensitive' },
        lastName: { equals: q.lastName.trim(), mode: 'insensitive' },
      });
      // También sin tildes: «Maria Gonzalez» avisa de «María González».
      or.push({ searchKey: searchKeyOf(q.firstName, q.lastName) });
    }
    if (!or.length) return [];
    const rows = await this.prisma.client.findMany({
      where: {
        OR: or,
        deletedAt: null,
        mergedIntoId: null,
        ...(q.excludeId ? { id: { not: q.excludeId } } : {}),
      },
      include: clientInclude,
      take: 10,
    });
    // De una ficha que el usuario no puede ver (otra vendedora) solo se dice
    // que existe y de quién es, sin sus datos.
    const readAll = await this.settings.can(user.role, 'clients.readAll');
    return rows.map((c) => ({
      ...(canSeeClient(c, user, readAll) ? toClientJson(c) : restrictedJson(c)),
      matches: [
        phone && c.phone === phone ? 'phone' : null,
        email && c.email === email ? 'email' : null,
        q.firstName &&
        q.lastName &&
        fold(c.firstName) === fold(q.firstName) &&
        fold(c.lastName) === fold(q.lastName)
          ? 'name'
          : null,
      ].filter(Boolean),
    }));
  }

  // ───────────── Alta y edición ─────────────

  /** Textos de consentimiento que se muestran junto a las casillas. */
  async consentTexts(lang: Lang) {
    const { business, messages } = await this.settings.all();
    return consentTexts(messages.signature || business.name, lang);
  }

  /** Enlaces a la política de privacidad y a los términos, para mostrarlos donde se acepta. */
  async legalLinks() {
    const { privacyUrl, termsUrl } = await this.settings.get('business');
    return { privacyUrl, termsUrl };
  }

  private phoneOf(raw: string | null | undefined) {
    const phone = normalizePhone(raw);
    if (phone && (phone.length < 11 || phone.length > 15)) throw new BadRequestException('Teléfono no válido');
    return phone;
  }

  async create(dto: CreateClientDto, user: AuthUser, lang: Lang = 'es') {
    if (!dto.force) {
      const dups = await this.duplicates(dto, user);
      if (dups.length) {
        throw new ConflictException({
          message: 'Puede que este cliente ya exista',
          duplicates: dups,
        });
      }
    }
    if (dto.priorExamAt && !(await this.settings.can(user.role, 'exam.write'))) {
      throw new ForbiddenException('No puedes poner la fecha del examen');
    }
    const consent = consentData(
      { sms: dto.smsConsent, smsPromo: dto.smsPromoConsent, email: dto.emailConsent },
      null,
      await this.consentTexts(lang),
      ConsentSource.checkin,
    );
    const client = await this.prisma.$transaction(async (tx) => {
      const c = await tx.client.create({
        data: {
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          searchKey: searchKeyOf(dto.firstName, dto.lastName),
          phone: this.phoneOf(dto.phone),
          email: normalizeEmail(dto.email),
          birthDate: toDate(dto.birthDate),
          address: dto.address?.trim() || null,
          contactPref: dto.contactPref ?? ContactPref.sms,
          lang: dto.lang ?? 'es',
          ...consent,
          sellerId: dto.sellerId ?? (user.role === Role.seller ? user.id : null),
          source: dto.source?.trim() || null,
          extra: (dto.extra ?? {}) as Prisma.InputJsonValue,
          priorExamAt: toDate(dto.priorExamAt),
        },
      });
      if (dto.tags?.length) await this.setTags(tx, c.id, dto.tags);
      if (dto.priorExamAt) await this.recomputeExam(tx, c.id);
      await this.audit.log(user.id, 'client', c.id, 'create', {
        smsConsent: !!dto.smsConsent,
        smsPromoConsent: !!dto.smsPromoConsent,
        emailConsent: !!dto.emailConsent,
      }, tx);
      return c;
    });
    return toClientJson(await this.findVisible(client.id, user));
  }

  /**
   * `inTx` corre dentro de la misma transacción, tras guardar la edición: si
   * falla, la edición tampoco se guarda (lo usa «aplicar» del autorregistro).
   */
  async update(
    id: string,
    dto: UpdateClientDto,
    user: AuthUser,
    lang: Lang = 'es',
    opts: { inTx?: (tx: Tx, before: ClientRow) => Promise<void> } = {},
  ) {
    const before = await this.findVisible(id, user);
    if (dto.priorExamAt !== undefined && !(await this.settings.can(user.role, 'exam.write'))) {
      throw new ForbiddenException('No puedes cambiar la fecha del examen');
    }
    const now = new Date();
    const data: Prisma.ClientUncheckedUpdateInput = {
      firstName: dto.firstName?.trim(),
      lastName: dto.lastName?.trim(),
      phone: dto.phone === undefined ? undefined : this.phoneOf(dto.phone),
      email: dto.email === undefined ? undefined : normalizeEmail(dto.email),
      birthDate: dto.birthDate === undefined ? undefined : toDate(dto.birthDate),
      address: dto.address === undefined ? undefined : dto.address.trim() || null,
      contactPref: dto.contactPref,
      lang: dto.lang,
      sellerId: dto.sellerId,
      source: dto.source === undefined ? undefined : dto.source.trim() || null,
      extra: dto.extra as Prisma.InputJsonValue | undefined,
      searchKey:
        dto.firstName !== undefined || dto.lastName !== undefined
          ? searchKeyOf(dto.firstName ?? before.firstName, dto.lastName ?? before.lastName)
          : undefined,
      priorExamAt: dto.priorExamAt === undefined ? undefined : toDate(dto.priorExamAt),
      // Una ficha autorregistrada deja de estar «sin confirmar» cuando el equipo la edita.
      confirmedAt: before.selfRegisteredAt && !before.confirmedAt ? now : undefined,
    };
    // Consentimiento: fecha, texto mostrado y origen al darlo; retirarlo lo borra.
    if (dto.smsConsent !== undefined || dto.smsPromoConsent !== undefined || dto.emailConsent !== undefined) {
      Object.assign(data, consentData(
        { sms: dto.smsConsent, smsPromo: dto.smsPromoConsent, email: dto.emailConsent },
        before,
        await this.consentTexts(lang),
        ConsentSource.edit,
        now,
      ));
    }
    if (dto.unsubscribed !== undefined) {
      data.unsubscribedAt = dto.unsubscribed ? (before.unsubscribedAt ?? now) : null;
    }
    if (dto.phone !== undefined || dto.email !== undefined) {
      const dups = dto.force
        ? []
        : (await this.duplicates({ phone: dto.phone, email: dto.email, excludeId: id }, user))
            .filter((d) => d.matches.some((m) => m !== 'name'));
      if (dups.length) {
        throw new ConflictException({
          message: 'Ese teléfono o correo ya es de otro cliente',
          duplicates: dups,
        });
      }
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.client.update({ where: { id }, data });
      if (dto.tags) await this.setTags(tx, id, dto.tags);
      if (dto.priorExamAt !== undefined) await this.recomputeExam(tx, id);
      const changes = diff(before as unknown as Record<string, unknown>, data as Record<string, unknown>);
      delete changes.searchKey;
      delete changes.confirmedAt;
      if (dto.tags) {
        changes.tags = { from: before.tags.map((t) => t.tag.name), to: dto.tags };
      }
      if (dto.priorExamAt !== undefined) {
        changes.priorExamAt = { from: ymd(before.priorExamAt), to: dto.priorExamAt };
      }
      if (Object.keys(changes).length) {
        await this.audit.log(user.id, 'client', id, 'update', changes, tx);
      }
      await opts.inTx?.(tx, before);
    });
    return toClientJson(await this.findVisible(id, user));
  }

  async remove(id: string, user: AuthUser) {
    await this.findVisible(id, user);
    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      await tx.client.update({ where: { id }, data: { deletedAt: now } });
      await this.audit.log(user.id, 'client', id, 'delete', {}, tx);
      // Los avisos de duplicado que apuntan a esta ficha ya no se pueden resolver: se cierran.
      const notices = await tx.selfRegistration.findMany({
        where: { duplicateOfId: id, needsReview: true, outcome: RegistrationOutcome.possible_duplicate },
        select: { id: true, clientId: true },
      });
      for (const r of notices) {
        await tx.selfRegistration.update({
          where: { id: r.id },
          data: { needsReview: false, resolution: RegistrationResolution.distinct, resolvedAt: now, resolvedById: user.id },
        });
        await this.audit.log(user.id, 'client', r.clientId, 'registration', {
          resolution: RegistrationResolution.distinct,
          registrationId: r.id,
          duplicateOfDeleted: true,
        }, tx);
      }
    });
  }

  /** Si el teléfono o correo está dado de baja en otra ficha viva. */
  private async unsubscribedElsewhere(tx: Tx, key: 'phone' | 'email', value: string, exceptId: string) {
    const where: Prisma.ClientWhereInput = { [key]: value, id: { not: exceptId }, deletedAt: null, mergedIntoId: null, unsubscribedAt: { not: null } };
    return (await tx.client.count({ where })) > 0;
  }

  /** Reemplaza las etiquetas de un cliente (las que no existen se crean). */
  private async setTags(tx: Tx, clientId: string, names: string[]) {
    // Sin repetir aunque cambien las mayúsculas («VIP» y «vip» son la misma).
    const seen = new Set<string>();
    const clean = names
      .map((n) => n.trim())
      .filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
    const tags = await Promise.all(
      clean.map(async (name) => {
        const existing = await tx.tag.findFirst({
          where: { name: { equals: name, mode: 'insensitive' } },
        });
        return existing ?? tx.tag.create({ data: { name } });
      }),
    );
    await tx.clientTag.deleteMany({ where: { clientId } });
    if (tags.length) {
      await tx.clientTag.createMany({
        data: tags.map((t) => ({ clientId, tagId: t.id })),
        skipDuplicates: true,
      });
    }
  }

  // ───────────── Examen y revisión ─────────────

  /**
   * Último examen = el más reciente entre el examen anterior al sistema
   * (priorExamAt) y los de sus visitas. La próxima revisión se recalcula
   * siempre: si se corrige una fecha, el aviso se mueve con ella.
   */
  async recomputeExam(tx: Tx, clientId: string) {
    const months = await this.settings.get('examReminderMonths');
    const latest = await tx.visit.findFirst({
      where: { clientId, examDate: { not: null }, status: { not: VisitStatus.cancelled } },
      orderBy: { examDate: 'desc' },
      select: { examDate: true },
    });
    const { priorExamAt } = await tx.client.findUniqueOrThrow({
      where: { id: clientId },
      select: { priorExamAt: true },
    });
    const dates = [priorExamAt, latest?.examDate].filter((d): d is Date => !!d);
    const last = dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null;
    await tx.client.update({
      where: { id: clientId },
      data: { lastExamAt: last, nextExamDue: last ? addMonths(last, months) : null },
    });
  }

  // ───────────── Unir fichas ─────────────

  /** Une `sourceId` en `targetId`: todo el historial pasa a la ficha que queda. */
  async merge(targetId: string, sourceId: string, user: AuthUser) {
    if (targetId === sourceId) throw new BadRequestException('Elige dos fichas distintas');
    const target = await this.findVisible(targetId, user);
    const source = await this.findVisible(sourceId, user);
    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const fill: Record<string, unknown> = {};
      for (const k of FILLABLE) {
        if (target[k] == null && source[k] != null) fill[k] = source[k];
      }
      // Un teléfono o correo distinto de la ficha que se va no se pierde: queda
      // por confirmar en la que queda, con el consentimiento que tenía para él.
      const pending: PendingChanges = {};
      for (const ch of MERGE_CHANNELS) {
        const kept = ch.norm(target[ch.key] ?? source[ch.key]);
        const theirs = ch.norm(source[ch.key]);
        if (kept === theirs) {
          if (!target[ch.at] && source[ch.at]) {
            Object.assign(fill, { [ch.at]: source[ch.at], [ch.text]: source[ch.text], [ch.source]: source[ch.source] });
          }
          continue;
        }
        if (!theirs) continue;
        pending[ch.key] = theirs;
        const at = source[ch.at];
        const text = source[ch.text];
        // Sin baja en la ficha que se va: si la tenía, su consentimiento ya no valía.
        if (!at || !text || source.unsubscribedAt) continue;
        // La baja vale por canal: con el dato dado de baja (o la ficha que queda), se avisa en vez de copiar.
        if (target.unsubscribedAt || (await this.unsubscribedElsewhere(tx, ch.key, theirs, sourceId))) {
          pending.resubscribe = true;
          continue;
        }
        pending[ch.consent] = { at: at.toISOString(), text, source: source[ch.source] ?? undefined };
      }
      if (source.unsubscribedAt && !target.unsubscribedAt) {
        fill.unsubscribedAt = source.unsubscribedAt; // la baja se respeta siempre
      }
      // Unir es tocar la ficha: una autorregistrada deja de estar «sin confirmar».
      if (target.selfRegisteredAt && !target.confirmedAt) fill.confirmedAt = now;
      fill.extra = { ...(source.extra as object), ...(target.extra as object) };
      // La familia de la ficha unida pasa a la que queda.
      if (source.familyId && source.familyId !== target.familyId) {
        fill.familyId = await this.joinFamilies(tx, target.familyId, source.familyId);
      }
      await tx.client.update({ where: { id: targetId }, data: fill });
      await this.foldOpenVisits(tx, targetId, sourceId, user, now);
      for (const model of ['note', 'visit', 'appointment', 'message'] as const) {
        await (tx[model] as unknown as Prisma.NoteDelegate).updateMany({
          where: { clientId: sourceId },
          data: { clientId: targetId },
        });
      }
      const sourceTags = await tx.clientTag.findMany({ where: { clientId: sourceId } });
      await tx.clientTag.createMany({
        data: sourceTags.map((t) => ({ clientId: targetId, tagId: t.tagId })),
        skipDuplicates: true,
      });
      await tx.clientTag.deleteMany({ where: { clientId: sourceId } });
      // Autorregistro: el aviso de duplicado entre las dos queda resuelto y los
      // registros de la ficha que se va pasan a la que queda.
      const resolved = { needsReview: false, resolvedAt: new Date(), resolvedById: user.id };
      await tx.selfRegistration.updateMany({
        where: duplicatesBetween(targetId, sourceId),
        data: { ...resolved, resolution: RegistrationResolution.merged },
      });
      await tx.selfRegistration.updateMany({ where: { clientId: sourceId }, data: { clientId: targetId } });
      await tx.selfRegistration.updateMany({
        where: { duplicateOfId: sourceId, needsReview: true },
        data: { duplicateOfId: targetId },
      });
      // El dato distinto queda como «Cambios por confirmar» en la ficha que queda
      // (un registro aparte: el de la ficha unida sigue diciendo lo que fue).
      const registration = Object.keys(pending).length
        ? await tx.selfRegistration.create({
            data: {
              clientId: targetId,
              outcome: RegistrationOutcome.matched,
              pending: pending as Prisma.InputJsonValue,
              needsReview: true,
            },
          })
        : null;
      await tx.client.update({
        where: { id: sourceId },
        data: { mergedIntoId: targetId, deletedAt: now },
      });
      if (!target.priorExamAt || (source.priorExamAt && source.priorExamAt > target.priorExamAt)) {
        await tx.client.update({ where: { id: targetId }, data: { priorExamAt: source.priorExamAt ?? target.priorExamAt } });
      }
      await this.recomputeExam(tx, targetId);
      await this.audit.log(user.id, 'client', targetId, 'merge', {
        sourceId,
        sourceName: `${source.firstName} ${source.lastName}`,
        filled: Object.keys(fill).filter((k) => k !== 'extra' && k !== 'confirmedAt'),
        ...(registration ? { pending: Object.keys(pending), registrationId: registration.id } : {}),
      }, tx);
      await this.audit.log(user.id, 'client', sourceId, 'merged_into', { targetId }, tx);
    });
    return toClientJson(await this.findVisible(targetId, user));
  }

  /**
   * Al unir dos fichas que estaban a la vez en la tienda (la de siempre y la
   * que abrió el registro del iPad) queda una sola visita en curso: la más
   * avanzada y, a igualdad, la de la ficha que queda. Las demás se cancelan y
   * lo que tuvieran apuntado (examen, montura, vendedora, médico, cita, notas)
   * pasa a la que sigue, sin pisar lo que esta ya tenía.
   */
  private async foldOpenVisits(tx: Tx, targetId: string, sourceId: string, user: AuthUser, now: Date) {
    const open = await tx.visit.findMany({
      where: { clientId: { in: [targetId, sourceId] }, status: { in: IN_SHOP } },
      orderBy: { createdAt: 'asc' },
    });
    if (open.length < 2) return;
    const rank = (v: (typeof open)[number]) => IN_SHOP.indexOf(v.status) * 2 + (v.clientId === targetId ? 1 : 0);
    const [kept, ...rest] = [...open].sort((a, b) => rank(b) - rank(a));
    const data: Prisma.VisitUncheckedUpdateInput = {};
    const notes = [kept.notes];
    for (const other of rest) {
      for (const k of ['examDate', 'frame', 'sellerId', 'doctorId', 'appointmentId'] as const) {
        if (kept[k] == null && data[k] == null && other[k] != null) Object.assign(data, { [k]: other[k] });
      }
      if (other.notes && !notes.includes(other.notes)) notes.push(other.notes);
      await tx.visit.update({
        where: { id: other.id },
        data: {
          status: VisitStatus.cancelled,
          statusAt: now,
          // La cita es de una sola visita: si pasa a la que sigue, esta la suelta.
          appointmentId: data.appointmentId === other.appointmentId ? null : undefined,
        },
      });
      await this.audit.log(user.id, 'visit', other.id, 'status', { from: other.status, to: 'cancelled', mergedIntoVisitId: kept.id }, tx);
    }
    const joined = notes.filter(Boolean).join('\n');
    if (joined !== (kept.notes ?? '')) data.notes = joined;
    if (!Object.keys(data).length) return;
    await tx.visit.update({ where: { id: kept.id }, data });
    await this.audit.log(user.id, 'visit', kept.id, 'update', diff(kept as unknown as Record<string, unknown>, data as Record<string, unknown>), tx);
  }

  // ───────────── Familia ─────────────

  /** Familiares visibles para el usuario; de los demás solo se dice cuántos hay. */
  async family(clientId: string, user: AuthUser) {
    const c = await this.findVisible(clientId, user);
    if (!c.familyId) return { members: [], hidden: 0 };
    const alive = { familyId: c.familyId, id: { not: c.id }, deletedAt: null, mergedIntoId: null };
    const [members, total] = await Promise.all([
      this.prisma.client.findMany({
        where: { ...alive, ...(await this.visibleWhere(user)) },
        select: { id: true, firstName: true, lastName: true, phone: true, nextExamDue: true },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      }),
      this.prisma.client.count({ where: alive }),
    ]);
    return {
      members: members.map((m) => ({
        id: m.id,
        fullName: `${m.firstName} ${m.lastName}`.trim(),
        phone: m.phone,
        nextExamDue: ymd(m.nextExamDue),
      })),
      hidden: total - members.length,
    };
  }

  /** Vincula `memberId` a la familia de `clientId`; si los dos tenían familia, se juntan. */
  async linkFamily(clientId: string, memberId: string, user: AuthUser) {
    if (clientId === memberId) throw new BadRequestException('Elige dos fichas distintas');
    const a = await this.findVisible(clientId, user);
    const b = await this.findVisible(memberId, user);
    if (a.familyId && a.familyId === b.familyId) throw new ConflictException('Ya son de la misma familia');
    await this.prisma.$transaction(async (tx) => {
      const familyId = await this.joinFamilies(tx, a.familyId, b.familyId);
      await tx.client.updateMany({ where: { id: { in: [a.id, b.id] } }, data: { familyId } });
      await tx.selfRegistration.updateMany({
        where: duplicatesBetween(a.id, b.id),
        data: { needsReview: false, resolvedAt: new Date(), resolvedById: user.id, resolution: RegistrationResolution.family },
      });
      await this.audit.log(user.id, 'client', a.id, 'family_link', { memberId: b.id, memberName: `${b.firstName} ${b.lastName}` }, tx);
      await this.audit.log(user.id, 'client', b.id, 'family_link', { memberId: a.id, memberName: `${a.firstName} ${a.lastName}` }, tx);
    });
    return this.family(clientId, user);
  }

  /**
   * Familia en la que quedan los dos: la de uno, la del otro o una nueva. Si
   * cada uno tenía la suya, todos pasan a la primera (la otra queda vacía).
   */
  private async joinFamilies(tx: Tx, a: string | null, b: string | null) {
    if (a && b && a !== b) {
      await tx.client.updateMany({ where: { familyId: b }, data: { familyId: a } });
      return a;
    }
    return a ?? b ?? (await tx.family.create({ data: {} })).id;
  }

  /** Saca al cliente de su familia; si solo queda uno, la familia se deshace. */
  async unlinkFamily(clientId: string, user: AuthUser) {
    const c = await this.findVisible(clientId, user);
    if (!c.familyId) throw new BadRequestException('Este cliente no tiene familia vinculada');
    const familyId = c.familyId;
    await this.prisma.$transaction(async (tx) => {
      await tx.client.update({ where: { id: c.id }, data: { familyId: null } });
      const left = await tx.client.findMany({ where: { familyId, deletedAt: null, mergedIntoId: null }, select: { id: true } });
      if (left.length === 1) await tx.client.update({ where: { id: left[0].id }, data: { familyId: null } });
      await this.audit.log(user.id, 'client', c.id, 'family_unlink', {}, tx);
    });
    return this.family(clientId, user);
  }

  // ───────────── Autorregistro ─────────────

  /** Nombre de las fichas de `ids` que el usuario puede ver (para `duplicateOf`). */
  async visibleNames(ids: string[], user: AuthUser): Promise<Map<string, { id: string; fullName: string }>> {
    if (!ids.length) return new Map();
    const rows = await this.prisma.client.findMany({
      where: { id: { in: ids }, ...(await this.visibleWhere(user)) },
      select: { id: true, firstName: true, lastName: true },
    });
    return new Map(rows.map((c) => [c.id, { id: c.id, fullName: `${c.firstName} ${c.lastName}`.trim() }]));
  }

  /**
   * Avisos de duplicado abiertos (de entre `where`) cuya ficha candidata ya no
   * existe: no se pueden resolver y cuentan como resueltos. Que el usuario no
   * pueda ver la candidata no la hace caducar.
   */
  async staleDuplicates(where: Prisma.SelfRegistrationWhereInput = {}): Promise<Set<string>> {
    const rows = await this.prisma.selfRegistration.findMany({
      where: { AND: [where, { needsReview: true, outcome: RegistrationOutcome.possible_duplicate, duplicateOfId: { not: null } }] },
      select: { id: true, duplicateOfId: true },
    });
    if (!rows.length) return new Set();
    const live = await this.prisma.client.findMany({
      where: { id: { in: rows.map((r) => r.duplicateOfId!) }, deletedAt: null, mergedIntoId: null },
      select: { id: true },
    });
    const alive = new Set(live.map((c) => c.id));
    return new Set(rows.filter((r) => !alive.has(r.duplicateOfId!)).map((r) => r.id));
  }

  /** Aviso del autorregistro abierto más reciente de una ficha (ya comprobada visible). */
  async openRegistration(clientId: string, user: AuthUser): Promise<RegistrationJson | null> {
    const stale = await this.staleDuplicates({ clientId });
    const r = await this.prisma.selfRegistration.findFirst({
      where: { clientId, needsReview: true, id: { notIn: [...stale] } },
      orderBy: { createdAt: 'desc' },
    });
    if (!r) return null;
    const names = await this.visibleNames(r.duplicateOfId ? [r.duplicateOfId] : [], user);
    return toRegistrationJson(r, (r.duplicateOfId && names.get(r.duplicateOfId)) || null);
  }

  // ───────────── Notas y línea de tiempo ─────────────

  async addNote(clientId: string, body: string, user: AuthUser) {
    await this.findVisible(clientId, user);
    const note = await this.prisma.note.create({
      data: { clientId, authorId: user.id, body: body.trim() },
      include: { author: { select: { id: true, fullName: true } } },
    });
    await this.prisma.client.update({ where: { id: clientId }, data: { updatedAt: new Date() } });
    return note;
  }

  async timeline(clientId: string, user: AuthUser) {
    await this.findVisible(clientId, user);
    const canSales = await this.settings.can(user.role, 'sales.read');
    const [notes, visits, appointments, messages] = await Promise.all([
      this.prisma.note.findMany({
        where: { clientId },
        include: { author: { select: { fullName: true } } },
      }),
      this.prisma.visit.findMany({
        where: { clientId },
        include: {
          seller: { select: { fullName: true } },
          doctor: { select: { fullName: true } },
        },
      }),
      this.prisma.appointment.findMany({ where: { clientId } }),
      this.prisma.message.findMany({ where: { clientId } }),
    ]);
    const ids = [clientId, ...visits.map((v) => v.id), ...appointments.map((a) => a.id)];
    const logs = await this.prisma.auditLog.findMany({
      where: { entityId: { in: ids } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    const actorIds = [...new Set(logs.map((l) => l.actorId).filter(Boolean))] as string[];
    const actors = new Map(
      (await this.prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, fullName: true },
      })).map((u) => [u.id, u.fullName]),
    );

    type Item = { at: Date; type: string; title: string; detail?: string | null; by?: string | null };
    const items: Item[] = [];
    for (const n of notes) {
      items.push({ at: n.createdAt, type: 'note', title: 'Nota', detail: n.body, by: n.author.fullName });
    }
    for (const v of visits) {
      items.push({
        at: v.createdAt,
        type: 'visit',
        title: 'Llegó a la tienda',
        // Los datos en una línea y la nota de la visita debajo.
        detail: [
          [
            v.examDate ? `Examen: ${ymd(v.examDate)}` : null,
            canSales && v.frame ? `Montura: ${v.frame}` : null,
            v.seller ? `Vendedora: ${v.seller.fullName}` : null,
          ].filter(Boolean).join(' · '),
          v.notes?.trim(),
        ].filter(Boolean).join('\n') || null,
      });
    }
    for (const a of appointments) {
      items.push({
        at: a.createdAt,
        type: 'appointment',
        title: `Cita agendada para el ${a.startsAt.toLocaleString('es-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: process.env.SHOP_TZ ?? 'America/New_York' })}`,
        detail: a.notes,
      });
    }
    for (const m of messages) {
      items.push({
        at: m.sentAt ?? m.createdAt,
        type: 'message',
        title: `${MESSAGE_LABEL[m.kind] ?? 'Mensaje'} (${m.channel === 'call' ? 'llamada' : m.channel}) · ${
          m.error?.startsWith('Modo prueba') ? 'modo prueba, no salió' : (MESSAGE_STATUS[m.status] ?? m.status)
        }`,
        detail: m.channel === 'call' ? null : m.body,
      });
    }
    for (const l of logs) {
      const title = auditTitle(l.entity, l.action, l.changes as Record<string, unknown>, canSales);
      if (title) items.push({ at: l.createdAt, type: 'change', title, by: l.actorId ? actors.get(l.actorId) : null });
    }
    return items.sort((a, b) => b.at.getTime() - a.at.getTime());
  }

  // ───────────── Exportación ─────────────

  async exportRows(user: AuthUser) {
    const rows = await this.prisma.client.findMany({
      where: await this.visibleWhere(user),
      include: clientInclude,
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    });
    return rows.map(toClientJson);
  }
}

const MESSAGE_LABEL: Record<string, string> = {
  exam_reminder: 'Recordatorio de revisión',
  exam_reminder_2: 'Segundo recordatorio de revisión',
  appt_confirmation: 'Confirmación de cita',
  appt_reminder: 'Recordatorio de cita',
  ready: 'Lentes listos',
  welcome: 'Bienvenida',
  birthday: 'Felicitación de cumpleaños',
  review: 'Petición de reseña',
  campaign: 'Campaña',
  test: 'Prueba',
};

const MESSAGE_STATUS: Record<string, string> = {
  queued: 'en cola',
  sent: 'enviado',
  delivered: 'entregado',
  failed: 'falló',
  skipped: 'no enviado',
  done: 'hecho',
};

const VISIT_STATUS_LABEL: Record<string, string> = {
  reception: 'Recepción',
  exam: 'Examen',
  sale: 'Venta',
  lab: 'En laboratorio',
  ready: 'Lentes listos',
  delivered: 'Entregado',
  cancelled: 'Cancelada',
};

const FIELD_LABEL: Record<string, string> = {
  firstName: 'nombre',
  lastName: 'apellido',
  phone: 'teléfono',
  email: 'correo',
  birthDate: 'cumpleaños',
  address: 'dirección',
  contactPref: 'preferencia de aviso',
  smsConsentAt: 'consentimiento SMS',
  smsPromoConsentAt: 'consentimiento de promociones por SMS',
  lang: 'idioma de los mensajes',
  emailConsentAt: 'consentimiento de correo',
  unsubscribedAt: 'baja de mensajes',
  sellerId: 'vendedora',
  source: 'cómo nos conoció',
  tags: 'etiquetas',
  priorExamAt: 'fecha del examen anterior',
  examDate: 'fecha del examen',
  doctorId: 'médico',
  notes: 'notas',
  durationMin: 'duración',
  frame: 'montura',
  startsAt: 'hora de la cita',
};

/** Claves de la auditoría que dicen de dónde vino el cambio, no qué cambió. */
const AUDIT_META = new Set(['via', 'deviceId', 'registrationId']);

const REGISTRATION_TITLE: Record<string, string> = {
  applied: 'Se aplicaron los cambios del autorregistro',
  dismissed: 'Se descartaron los cambios del autorregistro',
  distinct: 'Se marcó como persona distinta',
};

function auditTitle(
  entity: string,
  action: string,
  changes: Record<string, unknown>,
  canSales: boolean,
): string | null {
  if (entity === 'client') {
    if (action === 'create') return 'Ficha creada';
    if (action === 'delete') return 'Ficha eliminada';
    if (action === 'merge') return `Se unió la ficha de ${String(changes.sourceName ?? 'otro cliente')}`;
    if (action === 'family_link') return `Vinculado en familia con ${String(changes.memberName ?? 'otro cliente')}`;
    if (action === 'family_unlink') return 'Salió de su familia';
    if (action === 'registration') {
      if (changes.duplicateOfDeleted) return 'Se cerró el aviso de duplicado porque se eliminó la otra ficha';
      return REGISTRATION_TITLE[String(changes.resolution)] ?? null;
    }
    if (action === 'update') {
      const fields = Object.keys(changes)
        .filter((k) => !AUDIT_META.has(k) && !/Consent(Text|Source)$/.test(k)) // los textos y orígenes van con su fecha
        .map((k) => FIELD_LABEL[k] ?? k);
      if (!fields.length) return null;
      return changes.via === 'kiosk' ? `Autorregistro: cambió ${fields.join(', ')}` : `Cambió ${fields.join(', ')}`;
    }
  }
  if (entity === 'visit') {
    if (action === 'status') {
      return `Visita: ${VISIT_STATUS_LABEL[String(changes.to)] ?? String(changes.to)}`;
    }
    if (action === 'update') {
      const fields = Object.keys(changes)
        .filter((k) => canSales || k !== 'frame')
        .map((k) => FIELD_LABEL[k] ?? k);
      return fields.length ? `Visita: cambió ${fields.join(', ')}` : null;
    }
  }
  if (entity === 'appointment') {
    if (action === 'update' && changes.startsAt) return 'Cita movida';
    if (action === 'status') {
      const s: Record<string, string> = {
        confirmed: 'Cita confirmada',
        cancelled: 'Cita cancelada',
        no_show: 'No vino a la cita',
        arrived: 'Llegó a su cita',
      };
      return s[String(changes.to)] ?? null;
    }
  }
  return null;
}
