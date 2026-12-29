import type { Client, Registration, ConsentKind } from "./types"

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

/** Qué aviso pinta la ficha. */
export type NoticeKind = "duplicate" | "changes" | "resubscribe"

/**
 * Un posible duplicado se resuelve uniendo, vinculando o separando. Si lo único
 * pendiente es volver a recibir mensajes, no hay nada que aplicar: solo se toma nota.
 */
export function noticeKind(r: Pick<Registration, "outcome" | "pending">): NoticeKind {
  if (r.outcome === "possible_duplicate") return "duplicate"
  const { resubscribe, ...rest } = r.pending
  return resubscribe && !Object.values(rest).some(Boolean) ? "resubscribe" : "changes"
}

/** La API solo deja descartar los cambios de alguien que ya era cliente. */
export const canDismiss = (r: Pick<Registration, "outcome">) => r.outcome === "matched"

/** Una fila del aviso de cambios. */
export type PendingRow =
  | { kind: "phone" | "email"; from: string | null; to: string }
  | { kind: "smsConsent" | "smsPromoConsent" | "emailConsent" | "resubscribe" }

/** Lo que espera confirmación, en el orden en que se enseña: dato actual → nuevo y después los consentimientos. */
export function pendingRows(client: Pick<Client, "phone" | "email">, pending: Registration["pending"]): PendingRow[] {
  const rows: PendingRow[] = []
  if (pending.phone) rows.push({ kind: "phone", from: client.phone, to: pending.phone })
  if (pending.email) rows.push({ kind: "email", from: client.email, to: pending.email })
  if (pending.smsConsent) rows.push({ kind: "smsConsent" })
  if (pending.smsPromoConsent) rows.push({ kind: "smsPromoConsent" })
  if (pending.emailConsent) rows.push({ kind: "emailConsent" })
  if (pending.resubscribe) rows.push({ kind: "resubscribe" })
  return rows
}

/**
 * Consentimientos que se retiran al aplicar: el teléfono (o el correo) cambia,
 * no viaja un consentimiento nuevo y la ficha tenía uno, que era para el dato anterior.
 */
export function withdrawnConsents(
  client: Pick<Client, "smsConsentAt" | "smsPromoConsentAt" | "emailConsentAt">,
  pending: Registration["pending"],
): ConsentKind[] {
  const out: ConsentKind[] = []
  if (pending.phone && !pending.smsConsent && client.smsConsentAt) out.push("sms")
  if (pending.phone && !pending.smsPromoConsent && client.smsPromoConsentAt) out.push("smsPromo")
  if (pending.email && !pending.emailConsent && client.emailConsentAt) out.push("email")
  return out
}
