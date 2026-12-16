import { describe, expect, it } from "vitest"
import { pendingRows, registrationLabel, withdrawnConsents } from "./registration"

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

describe("pendingRows", () => {
  const client = { phone: "13055550101", email: null }

  it("sin nada pendiente no hay filas", () => {
    expect(pendingRows(client, {})).toEqual([])
  })

  it("pone el dato actual junto al nuevo y después los consentimientos", () => {
    expect(
      pendingRows(client, { phone: "17865551001", email: "a@b.com", smsConsent: true, emailConsent: true, resubscribe: true }),
    ).toEqual([
      { kind: "phone", from: "13055550101", to: "17865551001" },
      { kind: "email", from: null, to: "a@b.com" },
      { kind: "smsConsent" },
      { kind: "emailConsent" },
      { kind: "resubscribe" },
    ])
  })
})

describe("withdrawnConsents", () => {
  const withBoth = { smsConsentAt: "2026-01-01T00:00:00.000Z", emailConsentAt: "2026-01-01T00:00:00.000Z" }
  const withNone = { smsConsentAt: null, emailConsentAt: null }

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
})
