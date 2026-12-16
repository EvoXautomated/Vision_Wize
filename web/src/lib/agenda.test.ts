import { describe, expect, it } from "vitest"
import { hourRange, layoutDay, nextSlot, timeSlots, toHHmm, toMinutes } from "./agenda"

const span = (s: { start: number; end: number }) => s
const at = (start: string, end: string) => ({ start: toMinutes(start), end: toMinutes(end) })

describe("layoutDay", () => {
  it("deja a todo lo ancho las citas que no se pisan", () => {
    const placed = layoutDay([at("09:00", "09:30"), at("09:30", "10:00")], span)
    expect(placed.map((p) => [p.column, p.columns])).toEqual([[0, 1], [0, 1]])
  })

  it("reparte en columnas las que se pisan", () => {
    const placed = layoutDay([at("09:00", "10:00"), at("09:30", "10:30")], span)
    expect(placed.map((p) => [p.column, p.columns])).toEqual([[0, 2], [1, 2]])
  })

  it("reutiliza una columna libre dentro del mismo grupo", () => {
    // A ocupa toda la mañana; B y C van una tras otra en la segunda columna.
    const placed = layoutDay([at("09:00", "12:00"), at("09:00", "10:00"), at("10:00", "11:00")], span)
    expect(placed.map((p) => [p.column, p.columns])).toEqual([[0, 2], [1, 2], [1, 2]])
  })

  it("empieza un grupo nuevo cuando ya no se pisa nada", () => {
    const placed = layoutDay([at("09:00", "10:00"), at("09:15", "09:45"), at("09:30", "10:00"), at("11:00", "11:30")], span)
    expect(placed.map((p) => p.columns)).toEqual([3, 3, 3, 1])
  })

  it("ordena por hora aunque lleguen desordenadas y conserva la cita", () => {
    const late = { id: "tarde", ...at("16:00", "16:30") }
    const early = { id: "pronto", ...at("09:00", "09:30") }
    expect(layoutDay([late, early], span).map((p) => p.item.id)).toEqual(["pronto", "tarde"])
  })

  it("sin citas no devuelve nada", () => {
    expect(layoutDay([], span)).toEqual([])
  })
})

describe("hourRange", () => {
  it("usa el horario base si las citas caben", () => {
    expect(hourRange([at("09:00", "09:30")])).toEqual([8, 20])
  })

  it("se amplía a horas enteras con citas fuera del horario", () => {
    expect(hourRange([at("07:30", "08:00"), at("20:15", "21:15")])).toEqual([7, 22])
  })

  it("no pasa de la medianoche", () => {
    expect(hourRange([{ start: 23 * 60 + 30, end: 24 * 60 + 30 }])).toEqual([8, 24])
  })
})

describe("horas", () => {
  it("pasa de texto a minutos y vuelve", () => {
    expect(toMinutes("16:30")).toBe(990)
    expect(toHHmm(990)).toBe("16:30")
    expect(toHHmm(5)).toBe("00:05")
  })

  it("da los huecos del día cada cuarto de hora", () => {
    const slots = timeSlots()
    expect(slots).toHaveLength(96)
    expect(slots.slice(0, 3)).toEqual(["00:00", "00:15", "00:30"])
    expect(slots.at(-1)).toBe("23:45")
  })

  it("busca el siguiente hueco sin pasar de medianoche", () => {
    expect(nextSlot(toMinutes("10:01"))).toBe(toMinutes("10:15"))
    expect(nextSlot(toMinutes("10:15"))).toBe(toMinutes("10:15"))
    expect(nextSlot(toMinutes("23:50"))).toBe(toMinutes("23:45"))
  })
})
