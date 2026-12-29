import { afterEach, describe, expect, it, vi } from "vitest"
import { examState, formatPhone, localYmd, VISIT_FLOW, VISIT_TARGETS } from "./format"

afterEach(() => vi.useRealTimers())

describe("formatPhone", () => {
  it("escribe los teléfonos de EE. UU. como (305) 555-0101", () => {
    expect(formatPhone("13055550101")).toBe("(305) 555-0101")
    expect(formatPhone("3055550101")).toBe("(305) 555-0101")
  })

  it("deja los de otros países con su prefijo", () => {
    expect(formatPhone("5215512345678")).toBe("+5215512345678")
    expect(formatPhone("34600111222")).toBe("+34600111222")
  })

  it("sin teléfono no escribe nada", () => {
    expect(formatPhone(null)).toBe("")
    expect(formatPhone(undefined)).toBe("")
    expect(formatPhone("")).toBe("")
  })
})

describe("examState", () => {
  it("clasifica la próxima revisión respecto a hoy", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 15, 10, 0))
    expect(localYmd()).toBe("2026-12-15")
    expect(examState(null)).toBe("none")
    expect(examState(undefined)).toBe("none")
    expect(examState("2026-12-14")).toBe("overdue")
    expect(examState("2026-12-15")).toBe("overdue") // vence hoy: ya toca
    expect(examState("2026-12-16")).toBe("soon")
    expect(examState("2027-01-14")).toBe("soon")
    expect(examState("2027-01-15")).toBe("ok")
  })

  it("usa la fecha local, no la de UTC", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 0, 31, 23, 30))
    expect(localYmd()).toBe("2026-01-31")
    expect(localYmd(new Date(2026, 1, 1, 0, 30))).toBe("2026-02-01")
  })
})

describe("recorrido de la visita", () => {
  it("cada rol mueve la visita solo a estados que existen", () => {
    const all = [...VISIT_FLOW, "cancelled"]
    for (const targets of Object.values(VISIT_TARGETS)) {
      expect(targets.every((s) => all.includes(s))).toBe(true)
    }
    expect(VISIT_TARGETS.owner).toEqual(all)
    expect(VISIT_TARGETS.doctor).not.toContain("ready")
    // «En laboratorio» va entre la venta y los lentes listos, y lo marca quien vende.
    expect(VISIT_FLOW.indexOf("lab")).toBe(VISIT_FLOW.indexOf("sale") + 1)
    expect(VISIT_FLOW.indexOf("ready")).toBe(VISIT_FLOW.indexOf("lab") + 1)
    expect(VISIT_TARGETS.seller).toContain("lab")
    expect(VISIT_TARGETS.reception).not.toContain("lab")
    expect(VISIT_TARGETS.seller).not.toContain("exam")
  })
})
