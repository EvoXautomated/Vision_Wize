import { useSyncExternalStore } from "react"
import { CONSENT_KINDS, type ConsentKind } from "./types"

const KIOSK_KEY = "optica.kiosk"

/** Marca de modo registro: mantiene el iPad en `/registro` hasta que alguien entra con su PIN. */
export const kioskStore = {
  get: () => {
    if (typeof window === "undefined") return false
    try {
      return localStorage.getItem(KIOSK_KEY) === "1"
    } catch {
      return false
    }
  },
  set: () => {
    try {
      localStorage.setItem(KIOSK_KEY, "1")
    } catch {}
  },
  clear: () => {
    try {
      localStorage.removeItem(KIOSK_KEY)
    } catch {}
  },
}

/** Otra pestaña o ventana de la PWA que cambia la marca también avisa a esta. */
const subscribe = (onChange: () => void) => {
  const handler = (e: StorageEvent) => {
    if (e.key === KIOSK_KEY || e.key === null) onChange()
  }
  window.addEventListener("storage", handler)
  return () => window.removeEventListener("storage", handler)
}

/**
 * La marca, leída solo en el cliente. `undefined` mientras no se ha leído (servidor e hidratación):
 * quien redirige debe esperar a que deje de serlo, o mandaría a /login antes de saber que hay modo registro.
 */
export const useKiosk = (): boolean | undefined => useSyncExternalStore<boolean | undefined>(subscribe, kioskStore.get, () => undefined)

export type KioskTheme = "light" | "dark"

const KIOSK_THEME_KEY = "optica.kiosk.theme"
const themeListeners = new Set<() => void>()

/**
 * La apariencia del registro, propia de este iPad y aparte de la de la app del equipo
 * (`optica.theme`): clara mientras nadie la cambie, sea cual sea el modo del dispositivo
 * o la preferencia de quien activó el modo registro. Se guarda: la elige la tienda para
 * su sala, no cada cliente.
 */
export const kioskThemeStore = {
  get: (): KioskTheme => {
    if (typeof window === "undefined") return "light"
    try {
      return localStorage.getItem(KIOSK_THEME_KEY) === "dark" ? "dark" : "light"
    } catch {
      return "light"
    }
  },
  set: (theme: KioskTheme) => {
    try {
      localStorage.setItem(KIOSK_THEME_KEY, theme)
    } catch {}
    // `storage` solo avisa a las otras pestañas: a esta, aquí.
    themeListeners.forEach((notify) => notify())
  },
}

const subscribeTheme = (onChange: () => void) => {
  const handler = (e: StorageEvent) => {
    if (e.key === KIOSK_THEME_KEY || e.key === null) onChange()
  }
  themeListeners.add(onChange)
  window.addEventListener("storage", handler)
  return () => {
    themeListeners.delete(onChange)
    window.removeEventListener("storage", handler)
  }
}

/** La apariencia del registro. En el servidor y al hidratar, clara. */
export const useKioskTheme = (): KioskTheme => useSyncExternalStore<KioskTheme>(subscribeTheme, kioskThemeStore.get, () => "light")

/** Pantallas con campos, en orden. */
export type KioskFormStep = "name" | "contact" | "extras"

/** Lo que el cliente escribe en el iPad. Sin graduación, diagnóstico ni seguro (cláusula 10.4). */
export interface KioskDraft {
  firstName: string
  lastName: string
  phone: string
  email: string
  /** La fecha de nacimiento como la escribe el cliente; la API recibe aaaa-mm-dd. */
  birthDay: string
  birthMonth: string
  birthYear: string
  source: string
  smsConsent: boolean
  smsPromoConsent: boolean
  emailConsent: boolean
  /** Texto legal que se veía junto a cada casilla al marcarla ("" sin marcar): la API lo compara con el vigente. */
  smsConsentText: string
  smsPromoConsentText: string
  emailConsentText: string
}

export const EMPTY_DRAFT: KioskDraft = {
  firstName: "", lastName: "", phone: "", email: "", birthDay: "", birthMonth: "", birthYear: "", source: "",
  smsConsent: false, smsPromoConsent: false, emailConsent: false, smsConsentText: "", smsPromoConsentText: "", emailConsentText: "",
}

/** Los mismos topes que la API (`KioskRegistrationDto`). */
export const KIOSK_MAX = { name: 80, phone: 30, email: 200 } as const

/** Qué falla en cada campo; el texto lo pone `t.kiosk.errors[clave]`. */
export type KioskError = "firstName" | "lastName" | "contact" | "phone" | "email" | "birthDate"
export type KioskErrors = Partial<Record<"firstName" | "lastName" | "phone" | "email" | "birthDate", KioskError>>

const digitsOf = (phone: string) => phone.replace(/\D/g, "").length
/** Como la API: dígitos y los signos con que se escribe un teléfono, sin letras. */
const PHONE = /^[\d\s()+.-]*$/
/** Parte local, dominio con al menos un punto y sin puntos al principio, al final ni seguidos. */
const EMAIL = /^[^@\s]+@(?!-)[^@\s.]+(\.[^@\s.]+)+$/

/**
 * Da formato de EE. UU. mientras se escribe: «3055550101» → «(305) 555-0101», y quita el «1» del país.
 * Con «+» delante devuelve el texto tal cual; con más de 10 dígitos que no son un número de EE. UU., solo los dígitos.
 */
export function formatPhone(raw: string): string {
  if (raw.trimStart().startsWith("+")) return raw
  let d = raw.replace(/\D/g, "")
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1)
  if (d.length > 10) return d
  if (d.length < 4) return d
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
}

/**
 * "aaaa-mm-dd" si las tres partes forman una fecha real, desde 1900 y no posterior a `today` (aaaa-mm-dd);
 * "" si las tres están vacías; null si está a medias o no existe.
 */
export function birthDateOf(d: Pick<KioskDraft, "birthDay" | "birthMonth" | "birthYear">, today: string): string | null {
  const day = d.birthDay.trim()
  const month = d.birthMonth.trim()
  const year = d.birthYear.trim()
  if (!day && !month && !year) return ""
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return null
  const [y, m, n] = [Number(year), Number(month), Number(day)]
  const date = new Date(Date.UTC(y, m - 1, n))
  // «31 de febrero» pasaría al 3 de marzo: no existe.
  if (y < 1900 || date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== n) return null
  const ymd = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`
  return ymd <= today ? ymd : null
}

/** Las mismas reglas que la API: nombre y apellidos, un teléfono (10 dígitos, o 11–15 con el país) o un correo, y la fecha entera o nada. `today` en aaaa-mm-dd. */
export function kioskErrors(d: KioskDraft, today: string): KioskErrors {
  const errors: KioskErrors = {}
  if (!d.firstName.trim() || d.firstName.length > KIOSK_MAX.name) errors.firstName = "firstName"
  if (!d.lastName.trim() || d.lastName.length > KIOSK_MAX.name) errors.lastName = "lastName"
  const phone = d.phone.trim()
  const email = d.email.trim()
  if (!phone && !email) errors.phone = "contact"
  const digits = digitsOf(phone)
  if (phone && (!PHONE.test(phone) || phone.length > KIOSK_MAX.phone || (digits !== 10 && (digits < 11 || digits > 15)))) errors.phone = "phone"
  if (email && (!EMAIL.test(email) || email.length > KIOSK_MAX.email)) errors.email = "email"
  if (birthDateOf(d, today) === null) errors.birthDate = "birthDate"
  return errors
}

/** Campos de cada pantalla, en el orden en que se enfoca el primer error. */
export const STEP_FIELDS = {
  name: ["firstName", "lastName"],
  contact: ["phone", "email"],
  extras: ["birthDate"],
} as const satisfies Record<KioskFormStep, readonly (keyof KioskErrors)[]>

/** Las pantallas con campos, en orden. */
export const FORM_STEPS = Object.keys(STEP_FIELDS) as KioskFormStep[]

/** Solo los errores de los campos de esa pantalla. */
export function kioskStepErrors(step: KioskFormStep, d: KioskDraft, today: string): KioskErrors {
  const all = kioskErrors(d, today)
  return Object.fromEntries(STEP_FIELDS[step].filter((f) => all[f]).map((f) => [f, all[f]]))
}

/** Pantalla del primer error, en orden name → contact → extras; null si no hay errores. */
export function stepOfErrors(e: KioskErrors): KioskFormStep | null {
  return FORM_STEPS.find((step) => STEP_FIELDS[step].some((f) => e[f])) ?? null
}

/**
 * Marca o desmarca una casilla y apunta el texto legal que se veía al marcarla
 * (el que se manda con el registro). Sin el dato, la casilla no puede quedar marcada.
 */
export function withConsent(d: KioskDraft, kind: ConsentKind, checked: boolean, shown: string | undefined): KioskDraft {
  const on = checked && !!shown
  return { ...d, [`${kind}Consent`]: on, [`${kind}ConsentText`]: on ? shown : "" }
}

/** Todas las casillas sin marcar (el texto legal cambió o se cambió de idioma). */
export const withoutConsents = (d: KioskDraft): KioskDraft => CONSENT_KINDS.reduce((draft, kind) => withConsent(draft, kind, false, undefined), d)

/** El texto de una casilla y, aparte, sus enlaces legales, que la API pone en la última línea separados por « · ». */
export function consentParts(text = ""): { body: string; links: string[] } {
  const [body, links] = text.split("\n")
  return { body, links: links ? links.split(" · ") : [] }
}

/** Los enlaces legales de todas las casillas, sin repetir: en pantalla van una sola vez. */
export const consentLinks = (texts?: Partial<Record<ConsentKind, string>>): string[] =>
  [...new Set(CONSENT_KINDS.flatMap((kind) => consentParts(texts?.[kind]).links))]

/** El dato sin el que una casilla no puede marcarse: las dos de SMS, el teléfono. */
export const consentNeeds = (kind: ConsentKind): "phone" | "email" => (kind === "email" ? "email" : "phone")

/** Qué hacer cuando la API rechaza el registro. */
export type KioskFailure =
  /** 400: algún dato no vale; se vuelve a su pantalla con el mensaje de la API (o «Revise sus datos»). */
  | { kind: "details"; message: string | null }
  /** 409: el texto legal cambió; se recarga, se desmarcan las casillas y se pide aceptar de nuevo. */
  | { kind: "consent"; message: string }
  /** 429 con su mensaje; cualquier otro fallo, el genérico de reintentar. */
  | { kind: "retry"; message: string | null }

export function kioskFailure(e: unknown): KioskFailure {
  const { status, message, body } = (e ?? {}) as { status?: number; message?: string; body?: { code?: unknown } }
  if (status === 400) return { kind: "details", message: message || null }
  if (status === 409 && body?.code === "consent_changed") return { kind: "consent", message: message ?? "" }
  if (status === 429) return { kind: "retry", message: message || null }
  return { kind: "retry", message: null }
}

/** Opción de «¿Cómo nos conoció?»: las de fábrica, traducidas; las que puso la tienda, tal cual. Se envía siempre el valor. */
export const sourceLabel = (value: string, labels: Record<string, string>) => labels[value] ?? value

/** Cuerpo de `POST /kiosk/registrations`: sin campos vacíos, y cada casilla solo si está su dato (marcada, con el texto que se vio). La fecha, solo si está entera. */
export function kioskBody(d: KioskDraft, today: string): Record<string, unknown> {
  const phone = d.phone.trim()
  const email = d.email.trim()
  const birthDate = birthDateOf(d, today)
  return {
    firstName: d.firstName.trim(),
    lastName: d.lastName.trim(),
    ...(phone
      ? {
          phone,
          smsConsent: d.smsConsent,
          ...(d.smsConsent ? { smsConsentText: d.smsConsentText } : {}),
          smsPromoConsent: d.smsPromoConsent,
          ...(d.smsPromoConsent ? { smsPromoConsentText: d.smsPromoConsentText } : {}),
        }
      : {}),
    ...(email ? { email, emailConsent: d.emailConsent, ...(d.emailConsent ? { emailConsentText: d.emailConsentText } : {}) } : {}),
    ...(birthDate ? { birthDate } : {}),
    ...(d.source ? { source: d.source } : {}),
  }
}
