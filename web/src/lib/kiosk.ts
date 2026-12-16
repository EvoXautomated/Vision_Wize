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
}

export const EMPTY_DRAFT: KioskDraft = {
  firstName: "", lastName: "", phone: "", email: "", birthDate: "", source: "", smsConsent: false, emailConsent: false,
}

/** Qué falla en cada campo; el texto lo pone `t.kiosk.errors[clave]`. */
export type KioskError = "firstName" | "lastName" | "contact" | "phone" | "email"
export type KioskErrors = Partial<Record<"firstName" | "lastName" | "phone" | "email", KioskError>>

const digitsOf = (phone: string) => phone.replace(/\D/g, "").length
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Las mismas reglas que la API: nombre y apellidos, y un teléfono (10 dígitos, o 11–15 con el país) o un correo. */
export function kioskErrors(d: KioskDraft): KioskErrors {
  const errors: KioskErrors = {}
  if (!d.firstName.trim()) errors.firstName = "firstName"
  if (!d.lastName.trim()) errors.lastName = "lastName"
  const phone = d.phone.trim()
  const email = d.email.trim()
  if (!phone && !email) errors.phone = "contact"
  const digits = digitsOf(phone)
  if (phone && digits !== 10 && (digits < 11 || digits > 15)) errors.phone = "phone"
  if (email && !EMAIL.test(email)) errors.email = "email"
  return errors
}

/** Cuerpo de `POST /kiosk/registrations`: sin campos vacíos, y cada casilla solo si está su dato. */
export function kioskBody(d: KioskDraft) {
  const phone = d.phone.trim()
  const email = d.email.trim()
  return {
    firstName: d.firstName.trim(),
    lastName: d.lastName.trim(),
    ...(phone ? { phone, smsConsent: d.smsConsent } : {}),
    ...(email ? { email, emailConsent: d.emailConsent } : {}),
    ...(d.birthDate ? { birthDate: d.birthDate } : {}),
    ...(d.source ? { source: d.source } : {}),
  }
}
