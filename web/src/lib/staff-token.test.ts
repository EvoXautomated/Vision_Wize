import { beforeEach, describe, expect, it, vi } from "vitest"
import { staffToken } from "./staff-token"

const store = new Map<string, string>()

beforeEach(() => {
  store.clear()
  vi.stubGlobal("window", {})
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
})

describe("staffToken", () => {
  it("sin modo registro devuelve el token guardado", () => {
    store.set("optica.token", "abc")
    expect(staffToken()).toBe("abc")
    expect(store.get("optica.token")).toBe("abc")
  })

  it("sin token no hay sesión", () => {
    expect(staffToken()).toBeNull()
  })

  it("en modo registro borra el token guardado y no hay sesión", () => {
    store.set("optica.token", "abc")
    store.set("optica.kiosk", "1")
    expect(staffToken()).toBeNull()
    expect(store.has("optica.token")).toBe(false)
    expect(store.get("optica.kiosk")).toBe("1")
  })
})
