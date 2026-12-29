import { describe, expect, it } from "vitest"
import { canDismiss, noticeKind, pendingRows, registrationLabel, withdrawnConsents } from "./registration"

describe("registrationLabel", () => {
  it("una ficha nueva es «Nuevo»", () => {
    expect(registrationLabel({ outcome: "created", needsReview: false })).toBe("created")
    expect(registrationLabel({ outcome: "created", needsReview: true })).toBe("created")
  })

  it("la misma persona es «Ya era cliente», o «Cambios por confirmar» si dejó algo pendiente", () => {
    expect(registrationLabel({ outcome: "matched", needsReview: false })).toBe("matched")
    expect(registrationLabel({ outcome: "matched", needsReview: true })).toBe("changes")
  })

  it("un posible duplicado abierto es «Posible duplicado» y, resuelto, «Nuevo»", () => {
    expect(registrationLabel({ outcome: "possible_duplicate", needsReview: true })).toBe("duplicate")
    expect(registrationLabel({ outcome: "possible_duplicate", needsReview: false })).toBe("created")
  })
})

describe("noticeKind", () => {
  it("un posible duplicado es siempre el aviso de duplicado", () => {
    expect(noticeKind({ outcome: "possible_duplicate", pending: {} })).toBe("duplicate")
    expect(noticeKind({ outcome: "possible_duplicate", pending: { resubscribe: true } })).toBe("duplicate")
  })

  it("si solo quiere volver a recibir mensajes, es el aviso de la baja", () => {
    expect(noticeKind({ outcome: "created", pending: { resubscribe: true } })).toBe("resubscribe")
    expect(noticeKind({ outcome: "matched", pending: { resubscribe: true } })).toBe("resubscribe")
  })

  it("con datos o consentimientos pendientes, es el aviso de cambios", () => {
    expect(noticeKind({ outcome: "matched", pending: { phone: "17865551001" } })).toBe("changes")
    expect(noticeKind({ outcome: "matched", pending: { email: "a@b.com", resubscribe: true } })).toBe("changes")
    expect(noticeKind({ outcome: "matched", pending: { smsConsent: true } })).toBe("changes")
  })
})

describe("canDismiss", () => {
  it("solo se descartan los cambios de quien ya era cliente", () => {
    expect(canDismiss({ outcome: "matched" })).toBe(true)
    expect(canDismiss({ outcome: "created" })).toBe(false)
    expect(canDismiss({ outcome: "possible_duplicate" })).toBe(false)
  })
})

describe("pendingRows", () => {
  const client = { phone: "13055550101", email: null }

  it("sin nada pendiente no hay filas", () => {
    expect(pendingRows(client, {})).toEqual([])
  })

  it("pone el dato actual junto al nuevo y después los consentimientos", () => {
    expect(
      pendingRows(client, { phone: "17865551001", email: "a@b.com", smsConsent: true, smsPromoConsent: true, emailConsent: true, resubscribe: true }),
    ).toEqual([
      { kind: "phone", from: "13055550101", to: "17865551001" },
      { kind: "email", from: null, to: "a@b.com" },
      { kind: "smsConsent" },
      { kind: "smsPromoConsent" },
      { kind: "emailConsent" },
      { kind: "resubscribe" },
    ])
  })
})

describe("withdrawnConsents", () => {
  const withBoth = { smsConsentAt: "2026-01-01T00:00:00.000Z", smsPromoConsentAt: null, emailConsentAt: "2026-01-01T00:00:00.000Z" }
  const withNone = { smsConsentAt: null, smsPromoConsentAt: null, emailConsentAt: null }

  it("avisa si cambia el dato sin consentimiento nuevo y la ficha tenía uno", () => {
    expect(withdrawnConsents(withBoth, { phone: "17865551001", email: "a@b.com" })).toEqual(["sms", "email"])
  })

  it("no avisa si el consentimiento viaja con el cambio", () => {
    expect(withdrawnConsents(withBoth, { phone: "17865551001", smsConsent: true, email: "a@b.com", emailConsent: true })).toEqual([])
  })

  it("no avisa si la ficha no tenía consentimiento o si el dato no cambia", () => {
    expect(withdrawnConsents(withNone, { phone: "17865551001", email: "a@b.com" })).toEqual([])
    expect(withdrawnConsents(withBoth, { resubscribe: true })).toEqual([])
  })

  it("el permiso de promociones también era para el número anterior", () => {
    const promo = { ...withNone, smsPromoConsentAt: "2026-01-01T00:00:00.000Z" }
    expect(withdrawnConsents(promo, { phone: "17865551001" })).toEqual(["smsPromo"])
    expect(withdrawnConsents(promo, { phone: "17865551001", smsPromoConsent: true })).toEqual([])
  })
})
