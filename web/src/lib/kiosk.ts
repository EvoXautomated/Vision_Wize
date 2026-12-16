import { useSyncExternalStore } from "react"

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

/** Lo que el cliente escribe en el iPad. Sin graduación, diagnóstico ni seguro (cláusula 10.4). */
export interface KioskDraft {
  firstName: string
  lastName: string
  phone: string
  email: string
  /** "aaaa-mm-dd" o "" */
  birthDate: string
  source: string
  smsConsent: boolean
  emailConsent: boolean
  /** Texto legal que se veía junto a cada casilla al marcarla ("" sin marcar): la API lo compara con el vigente. */
  smsConsentText: string
  emailConsentText: string
}

export const EMPTY_DRAFT: KioskDraft = {
  firstName: "", lastName: "", phone: "", email: "", birthDate: "", source: "",
  smsConsent: false, emailConsent: false, smsConsentText: "", emailConsentText: "",
}

/** Los mismos topes que la API (`KioskRegistrationDto`). */
export const KIOSK_MAX = { name: 80, phone: 30, email: 200 } as const

/** Qué falla en cada campo; el texto lo pone `t.kiosk.errors[clave]`. */
export type KioskError = "firstName" | "lastName" | "contact" | "phone" | "email"
export type KioskErrors = Partial<Record<"firstName" | "lastName" | "phone" | "email", KioskError>>

const digitsOf = (phone: string) => phone.replace(/\D/g, "").length
/** Como la API: dígitos y los signos con que se escribe un teléfono, sin letras. */
const PHONE = /^[\d\s()+.-]*$/
/** Parte local, dominio con al menos un punto y sin puntos al principio, al final ni seguidos. */
const EMAIL = /^[^@\s]+@(?!-)[^@\s.]+(\.[^@\s.]+)+$/

/** Las mismas reglas que la API: nombre y apellidos, y un teléfono (10 dígitos, o 11–15 con el país) o un correo. */
export function kioskErrors(d: KioskDraft): KioskErrors {
  const errors: KioskErrors = {}
  if (!d.firstName.trim() || d.firstName.length > KIOSK_MAX.name) errors.firstName = "firstName"
  if (!d.lastName.trim() || d.lastName.length > KIOSK_MAX.name) errors.lastName = "lastName"
  const phone = d.phone.trim()
  const email = d.email.trim()
  if (!phone && !email) errors.phone = "contact"
  const digits = digitsOf(phone)
  if (phone && (!PHONE.test(phone) || phone.length > KIOSK_MAX.phone || (digits !== 10 && (digits < 11 || digits > 15)))) errors.phone = "phone"
  if (email && (!EMAIL.test(email) || email.length > KIOSK_MAX.email)) errors.email = "email"
  return errors
}

/**
 * Marca o desmarca una casilla y apunta el texto legal que se veía al marcarla
 * (el que se manda con el registro). Sin el dato, la casilla no puede quedar marcada.
 */
export function withConsent(d: KioskDraft, kind: "sms" | "email", checked: boolean, shown: string | undefined): KioskDraft {
  const on = checked && !!shown
  return kind === "sms"
    ? { ...d, smsConsent: on, smsConsentText: on ? shown : "" }
    : { ...d, emailConsent: on, emailConsentText: on ? shown : "" }
}

/** Las dos casillas sin marcar (el texto legal cambió o se cambió de idioma). */
export const withoutConsents = (d: KioskDraft): KioskDraft => ({ ...d, smsConsent: false, emailConsent: false, smsConsentText: "", emailConsentText: "" })

/** Qué hacer cuando la API rechaza el registro. */
export type KioskFailure =
  /** 400: algo de «Sus datos» no vale; se vuelve allí con el mensaje de la API (o «Revise sus datos»). */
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

/** Cuerpo de `POST /kiosk/registrations`: sin campos vacíos, y cada casilla solo si está su dato (marcada, con el texto que se vio). */
export function kioskBody(d: KioskDraft) {
  const phone = d.phone.trim()
  const email = d.email.trim()
  return {
    firstName: d.firstName.trim(),
    lastName: d.lastName.trim(),
    ...(phone ? { phone, smsConsent: d.smsConsent, ...(d.smsConsent ? { smsConsentText: d.smsConsentText } : {}) } : {}),
    ...(email ? { email, emailConsent: d.emailConsent, ...(d.emailConsent ? { emailConsentText: d.emailConsentText } : {}) } : {}),
    ...(d.birthDate ? { birthDate: d.birthDate } : {}),
    ...(d.source ? { source: d.source } : {}),
  }
}
