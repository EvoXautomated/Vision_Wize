import { beforeEach, describe, expect, it, vi } from "vitest"
import { kioskStore } from "./kiosk"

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

describe("kioskStore", () => {
  it("empieza apagado", () => {
    expect(kioskStore.get()).toBe(false)
  })

  it("set() enciende la marca y clear() la apaga", () => {
    kioskStore.set()
    expect(kioskStore.get()).toBe(true)
    expect(store.get("optica.kiosk")).toBe("1")
    kioskStore.clear()
    expect(kioskStore.get()).toBe(false)
    expect(store.has("optica.kiosk")).toBe(false)
  })

  it("en el servidor (sin window) es falso", () => {
    vi.stubGlobal("window", undefined)
    expect(kioskStore.get()).toBe(false)
  })
})

describe("kioskStore con el almacenamiento roto", () => {
  it("no lanza si localStorage falla", () => {
    const boom = () => {
      throw new Error("denegado")
    }
    vi.stubGlobal("localStorage", { getItem: boom, setItem: boom, removeItem: boom })
    expect(kioskStore.get()).toBe(false)
    expect(() => kioskStore.set()).not.toThrow()
    expect(() => kioskStore.clear()).not.toThrow()
  })
})
