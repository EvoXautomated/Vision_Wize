import type { SelfRegistration } from '../generated/prisma/client.js';
import type { PendingChanges } from './kiosk.service.js';

/** Aviso del autorregistro tal como lo ve el equipo. */
export interface RegistrationJson {
  id: string;
  createdAt: Date;
  outcome: 'created' | 'matched' | 'possible_duplicate';
  needsReview: boolean;
  /** Lo que espera confirmación; de los consentimientos solo si viajan (nunca su texto). */
  pending: { phone?: string; email?: string; smsConsent?: boolean; smsPromoConsent?: boolean; emailConsent?: boolean; resubscribe?: boolean };
  /** Ficha candidata; null si no hay o si quien mira no puede verla. */
  duplicateOf: { id: string; fullName: string } | null;
}

export function toRegistrationJson(
  r: SelfRegistration,
  duplicateOf: { id: string; fullName: string } | null,
): RegistrationJson {
  const p = r.pending as PendingChanges;
  const pending: RegistrationJson['pending'] = {};
  if (p.phone) pending.phone = p.phone;
  if (p.email) pending.email = p.email;
  if (p.smsConsent) pending.smsConsent = true;
  if (p.smsPromoConsent) pending.smsPromoConsent = true;
  if (p.emailConsent) pending.emailConsent = true;
  if (p.resubscribe) pending.resubscribe = true;
  return { id: r.id, createdAt: r.createdAt, outcome: r.outcome, needsReview: r.needsReview, pending, duplicateOf };
}
