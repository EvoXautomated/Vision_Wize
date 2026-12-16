import type { Client, Registration } from "./types"

/** Etiqueta de un registro en «Hoy». */
export type RegistrationLabel = "created" | "matched" | "changes" | "duplicate"

/**
 * Qué fue el registro, visto por el equipo. Un posible duplicado ya resuelto
 * queda como «Nuevo»: la ficha se creó y el aviso está cerrado.
 */
export function registrationLabel(r: Pick<Registration, "outcome" | "needsReview">): RegistrationLabel {
  if (r.outcome === "possible_duplicate") return r.needsReview ? "duplicate" : "created"
  if (r.outcome === "matched") return r.needsReview ? "changes" : "matched"
  return "created"
}

/** Una fila del aviso de cambios. */
export type PendingRow =
  | { kind: "phone" | "email"; from: string | null; to: string }
  | { kind: "smsConsent" | "emailConsent" | "resubscribe" }

/** Lo que espera confirmación, en el orden en que se enseña: dato actual → nuevo y después los consentimientos. */
export function pendingRows(client: Pick<Client, "phone" | "email">, pending: Registration["pending"]): PendingRow[] {
  const rows: PendingRow[] = []
  if (pending.phone) rows.push({ kind: "phone", from: client.phone, to: pending.phone })
  if (pending.email) rows.push({ kind: "email", from: client.email, to: pending.email })
  if (pending.smsConsent) rows.push({ kind: "smsConsent" })
  if (pending.emailConsent) rows.push({ kind: "emailConsent" })
  if (pending.resubscribe) rows.push({ kind: "resubscribe" })
  return rows
}

/**
 * Consentimientos que se retiran al aplicar: el teléfono (o el correo) cambia,
 * no viaja un consentimiento nuevo y la ficha tenía uno, que era para el dato anterior.
 */
export function withdrawnConsents(
  client: Pick<Client, "smsConsentAt" | "emailConsentAt">,
  pending: Registration["pending"],
): ("sms" | "email")[] {
  const out: ("sms" | "email")[] = []
  if (pending.phone && !pending.smsConsent && client.smsConsentAt) out.push("sms")
  if (pending.email && !pending.emailConsent && client.emailConsentAt) out.push("email")
  return out
}
