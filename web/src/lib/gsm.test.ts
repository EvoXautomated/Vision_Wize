import { describe, expect, it } from "vitest"
import { isGsm, SMS_FOOTER, smsParts, toGsm } from "./gsm"

describe("toGsm", () => {
  it("quita las tildes y conserva lo que sí cabe en GSM-7", () => {
    expect(toGsm("¡Feliz cumpleaños, José! Su revisión está lista.")).toBe("¡Feliz cumpleaños, José! Su revision esta lista.") // la «é» sí está en GSM-7
    expect(toGsm("ÁÉÍÓÚ áéíóú Ññ Üü ¿?")).toBe("AÉIOU aéiou Ññ Üü ¿?")
  })

  it("cambia comillas, rayas y puntos suspensivos por su equivalente", () => {
    expect(toGsm("«Hola»… “2×1” — hoy")).toBe('"Hola"... "2×1" - hoy')
    expect(toGsm("1º piso, 2ª puerta")).toBe("1o piso, 2a puerta")
  })

  it("deja tal cual lo que no tiene equivalente (un emoji)", () => {
    expect(toGsm("Listo 👓")).toBe("Listo 👓")
    expect(isGsm(toGsm("Listo 👓"))).toBe(false)
  })
})

describe("smsParts", () => {
  it("un texto corto en GSM-7 es un solo SMS, pie de baja incluido", () => {
    const text = "Hola María, sus lentes están listos."
    expect(smsParts(text)).toEqual({ len: text.length + SMS_FOOTER.length, gsm: true, parts: 1 })
    expect(smsParts(text, { footer: false })).toEqual({ len: text.length, gsm: true, parts: 1 })
  })

  it("con tildes (sin texto plano) el SMS baja a 70 caracteres", () => {
    const text = "Hola María, sus lentes están listos. Pase cuando quiera por la óptica."
    expect(smsParts(text, { plain: false, footer: false })).toMatchObject({ gsm: false, parts: 1 })
    expect(smsParts(`${text} ¡Gracias!`, { plain: false, footer: false })).toMatchObject({ gsm: false, parts: 2 })
    expect(smsParts(`${text} ¡Gracias!`, { footer: false })).toMatchObject({ gsm: true, parts: 1 })
  })

  it("cuenta los tramos en el límite exacto", () => {
    const of = (n: number) => smsParts("a".repeat(n), { footer: false }).parts
    expect([of(160), of(161), of(306), of(307)]).toEqual([1, 2, 2, 3])
    const unicode = (n: number) => smsParts("á".repeat(n), { plain: false, footer: false }).parts
    expect([unicode(70), unicode(71), unicode(134), unicode(135)]).toEqual([1, 2, 2, 3])
    // El pie de baja cuenta: 129 + 31 caben justo en uno.
    expect(SMS_FOOTER).toHaveLength(31)
    expect(smsParts("a".repeat(129)).parts).toBe(1)
    expect(smsParts("a".repeat(130)).parts).toBe(2)
  })

  it("un emoji cuenta como un carácter y obliga a Unicode", () => {
    expect(smsParts("Listo 👓", { footer: false })).toEqual({ len: 7, gsm: false, parts: 1 })
  })
})
