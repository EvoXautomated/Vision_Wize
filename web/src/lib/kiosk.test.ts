import { beforeEach, describe, expect, it, vi } from "vitest"
import { EMPTY_DRAFT, kioskBody, kioskErrors, kioskStore, useKiosk } from "./kiosk"

// `useKiosk` es un `useSyncExternalStore`: se capturan sus argumentos para probar la suscripción.
const store$ = vi.hoisted(() => ({ args: [] as unknown[] }))
vi.mock("react", () => ({
  useSyncExternalStore: (...args: unknown[]) => {
    store$.args = args
    return "pintado"
  },
}))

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

describe("useKiosk", () => {
  it("lee la marca en el cliente, nada en el servidor, y escucha a otras pestañas", () => {
    expect(useKiosk()).toBe("pintado")
    const [subscribe, client, server] = store$.args as [(cb: () => void) => () => void, () => boolean, () => undefined]
    expect(server()).toBeUndefined()
    kioskStore.set()
    expect(client()).toBe(true)

    const target = new EventTarget()
    vi.stubGlobal("window", target)
    const onChange = vi.fn()
    const unsubscribe = subscribe(onChange)
    const storage = (key: string | null) => target.dispatchEvent(Object.assign(new Event("storage"), { key }))
    storage("otra.clave")
    expect(onChange).not.toHaveBeenCalled()
    storage("optica.kiosk")
    storage(null)
    expect(onChange).toHaveBeenCalledTimes(2)
    unsubscribe()
    storage("optica.kiosk")
    expect(onChange).toHaveBeenCalledTimes(2)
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

describe("kioskErrors", () => {
  const draft = (d: Partial<typeof EMPTY_DRAFT>) => ({ ...EMPTY_DRAFT, firstName: "Ana", lastName: "Pérez", phone: "(305) 555-0101", ...d })

  it("un registro completo no tiene errores", () => {
    expect(kioskErrors(draft({}))).toEqual({})
    expect(kioskErrors(draft({ phone: "", email: "ana@example.com" }))).toEqual({})
  })

  it("nombre y apellidos en blanco no valen", () => {
    expect(kioskErrors(draft({ firstName: "  ", lastName: "" }))).toEqual({ firstName: "firstName", lastName: "lastName" })
  })

  it("pide un teléfono o un correo", () => {
    expect(kioskErrors(draft({ phone: " ", email: "" }))).toEqual({ phone: "contact" })
  })

  it("el teléfono: 10 dígitos o 11–15 con el país", () => {
    expect(kioskErrors(draft({ phone: "+1 305 555 0101" }))).toEqual({})
    expect(kioskErrors(draft({ phone: "+44 20 7946 0958" }))).toEqual({})
    expect(kioskErrors(draft({ phone: "555-0101" }))).toEqual({ phone: "phone" })
    expect(kioskErrors(draft({ phone: "1234567890123456" }))).toEqual({ phone: "phone" })
  })

  it("el correo, con formato de correo", () => {
    expect(kioskErrors(draft({ email: "ana@example" }))).toEqual({ email: "email" })
  })
})

describe("kioskBody", () => {
  it("omite lo vacío y recorta espacios", () => {
    expect(kioskBody({ ...EMPTY_DRAFT, firstName: " Ana ", lastName: "Pérez ", email: " ana@example.com ", emailConsent: true, smsConsent: true })).toEqual({
      firstName: "Ana",
      lastName: "Pérez",
      email: "ana@example.com",
      emailConsent: true,
    })
  })

  it("lleva cada casilla con su dato, la fecha y el origen", () => {
    expect(kioskBody({ ...EMPTY_DRAFT, firstName: "Ana", lastName: "Pérez", phone: "3055550101", smsConsent: false, birthDate: "1985-04-12", source: "Google" })).toEqual({
      firstName: "Ana",
      lastName: "Pérez",
      phone: "3055550101",
      smsConsent: false,
      birthDate: "1985-04-12",
      source: "Google",
    })
  })
})
