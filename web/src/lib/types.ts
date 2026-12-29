export type Role = "owner" | "reception" | "doctor" | "seller"
export type VisitStatus = "reception" | "exam" | "sale" | "lab" | "ready" | "delivered" | "cancelled"
export type ContactPref = "sms" | "email" | "call" | "none"
export type ConsentSource = "checkin" | "edit" | "import" | "web" | "kiosk"
export type AppointmentStatus = "scheduled" | "confirmed" | "arrived" | "no_show" | "cancelled"

export interface User {
  id: string
  fullName: string
  initials: string
  role: Role
  email?: string | null
  phone?: string | null
  active?: boolean
  hasPin?: boolean
}

export interface PersonRef {
  id: string
  fullName: string
  initials: string
}

export interface Tag {
  id: string
  name: string
  color: string
  clients?: number
}

export interface Client {
  id: string
  firstName: string
  lastName: string
  fullName: string
  phone: string | null
  email: string | null
  birthDate: string | null
  address: string | null
  contactPref: ContactPref
  smsConsentAt: string | null
  smsConsentText?: string | null
  smsConsentSource?: ConsentSource | null
  /** Promociones por SMS: consentimiento aparte del de avisos de la óptica. */
  smsPromoConsentAt: string | null
  smsPromoConsentText?: string | null
  smsPromoConsentSource?: ConsentSource | null
  /** Idioma de sus mensajes. */
  lang: "es" | "en"
  emailConsentAt: string | null
  emailConsentText?: string | null
  emailConsentSource?: ConsentSource | null
  unsubscribedAt: string | null
  seller: PersonRef | null
  priorExamAt: string | null
  lastExamAt: string | null
  nextExamDue: string | null
  firstVisitAt: string | null
  source: string | null
  tags: Tag[]
  createdAt: string
  updatedAt: string
  matches?: ("phone" | "email" | "name")[]
  /** Aviso de duplicado de una ficha que este usuario no puede ver: llega sin sus datos. */
  restricted?: boolean
  /** Se registró solo en el iPad y nadie del equipo ha confirmado la ficha todavía. */
  selfRegistered: boolean
  /** Aviso abierto del autorregistro; solo llega en `GET /clients/:id`. */
  registration?: Registration | null
}

/** Un envío del modo registro tal como lo ve el equipo (espejo de `RegistrationJson` de la API). */
export interface Registration {
  id: string
  createdAt: string
  outcome: "created" | "matched" | "possible_duplicate"
  needsReview: boolean
  /** Lo que espera confirmación; los consentimientos llegan solo si viajan con el cambio. */
  pending: { phone?: string; email?: string; smsConsent?: boolean; smsPromoConsent?: boolean; emailConsent?: boolean; resubscribe?: boolean }
  /** Ficha candidata; null si no hay o si este usuario no puede verla. */
  duplicateOf: { id: string; fullName: string } | null
}

/** Familia vinculada: los miembros que este usuario ve y cuántos más hay. */
export interface Family {
  members: { id: string; fullName: string; phone: string | null; nextExamDue: string | null }[]
  hidden: number
}

export interface Visit {
  id: string
  status: VisitStatus
  client: { id: string; fullName: string; phone: string | null; sellerId: string | null }
  seller: PersonRef | null
  doctor: PersonRef | null
  examDate: string | null
  frame?: string | null
  notes: string | null
  appointmentId: string | null
  statusAt: string
  readyAt: string | null
  deliveredAt: string | null
  createdAt: string
}

export interface Appointment {
  id: string
  startsAt: string
  endsAt: string
  durationMin: number
  status: AppointmentStatus
  client: { id: string; fullName: string; phone: string | null }
  doctor: PersonRef | null
  notes: string | null
  visit: { id: string; status: VisitStatus } | null
}

export interface TimelineItem {
  at: string
  type: "note" | "visit" | "appointment" | "message" | "change"
  title: string
  detail?: string | null
  by?: string | null
}

export interface CallItem {
  id: string
  kind: string
  createdAt: string
  body: string
  client: { id: string; firstName: string; lastName: string; phone: string | null; lastExamAt: string | null }
}

export interface Settings {
  business: { name: string; phone: string; email: string; address: string; website: string; googleReviewUrl: string; privacyUrl: string; termsUrl: string }
  examReminderMonths: number
  secondReminderDays: number
  appointmentMinutes: number
  messages: {
    enabled: Record<string, boolean>
    sendFromHour: number
    sendToHour: number
    signature: string
    smsPlainText: boolean
    templates: Record<string, string>
    /** Los mismos textos en inglés, para los clientes con ese idioma. */
    templatesEn: Record<string, string>
  }
  permissions: Partial<Record<string, Role[]>>
}

export interface Segment {
  tags?: string[]
  sellerId?: string
  birthdayMonth?: boolean
  inactiveMonths?: number
  examOverdue?: boolean
}

export interface Campaign {
  id: string
  name: string
  channel: "sms" | "email"
  subject: string | null
  body: string
  segment: Segment
  status: "draft" | "sent"
  sentAt: string | null
  recipients: number
  createdAt: string
  stats: { queued: number; sent: number; delivered: number; failed: number; unsubscribed: number }
}

export interface CampaignPreview {
  matched: number
  reachable: number
  unsubscribed: number
  noConsent: number
  sample: string[]
}

export interface Device {
  id: string
  name: string
  createdAt: string
  lastSeenAt: string | null
  current: boolean
}

/** Cada consentimiento se da por separado: avisos de la óptica por SMS, promociones por SMS y correos. */
export type ConsentKind = "sms" | "smsPromo" | "email"
export const CONSENT_KINDS: ConsentKind[] = ["sms", "smsPromo", "email"]

export interface LegalLinks {
  privacyUrl: string
  termsUrl: string
}

/** Lo que necesita la pantalla del quiosco (`GET /kiosk/config`), en el idioma pedido. Ningún dato de clientes. */
export interface KioskConfig {
  shop: string
  consent: Record<ConsentKind, string>
  /** Enlaces que se muestran junto a las casillas ("" si la óptica aún no los puso). */
  legal: LegalLinks
  sources: string[]
}
