import { beforeEach, describe, expect, it, vi } from "vitest"
import { MESSAGES } from "@/i18n/dict"
import { EMPTY_DRAFT, kioskBody, kioskErrors, kioskFailure, kioskStore, sourceLabel, useKiosk, withConsent, withoutConsents } from "./kiosk"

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
    expect(kioskErrors(draft({ email: "ana@example..com" }))).toEqual({ email: "email" })
    expect(kioskErrors(draft({ email: "ana@.example.com" }))).toEqual({ email: "email" })
    expect(kioskErrors(draft({ email: "ana.perez+avisos@mail.example.com" }))).toEqual({})
  })

  it("el teléfono sin letras, como en la API", () => {
    expect(kioskErrors(draft({ phone: "305abc5550101" }))).toEqual({ phone: "phone" })
    expect(kioskErrors(draft({ phone: "305.555.0101" }))).toEqual({})
  })

  it("los mismos largos máximos que la API", () => {
    expect(kioskErrors(draft({ firstName: "a".repeat(80), lastName: "b".repeat(80) }))).toEqual({})
    expect(kioskErrors(draft({ firstName: "a".repeat(81), lastName: "b".repeat(81) }))).toEqual({ firstName: "firstName", lastName: "lastName" })
    // Diez dígitos, pero más de 30 caracteres.
    expect(kioskErrors(draft({ phone: `305${" -".repeat(14)}5550101` }))).toEqual({ phone: "phone" })
    expect(kioskErrors(draft({ email: `${"a".repeat(190)}@example.com` }))).toEqual({ email: "email" })
  })
})

describe("casillas de consentimiento", () => {
  it("al marcar se apunta el texto que se veía; al desmarcar se borra", () => {
    const on = withConsent(EMPTY_DRAFT, "sms", true, "Acepto SMS")
    expect(on).toMatchObject({ smsConsent: true, smsConsentText: "Acepto SMS", emailConsent: false })
    expect(withConsent(on, "sms", false, "Acepto SMS")).toMatchObject({ smsConsent: false, smsConsentText: "" })
    expect(withConsent(EMPTY_DRAFT, "email", true, "Acepto correos")).toMatchObject({ emailConsent: true, emailConsentText: "Acepto correos" })
    // Sin texto a la vista no se puede marcar.
    expect(withConsent(EMPTY_DRAFT, "email", true, undefined)).toMatchObject({ emailConsent: false, emailConsentText: "" })
  })

  it("withoutConsents desmarca las dos", () => {
    const both = withConsent(withConsent(EMPTY_DRAFT, "sms", true, "a"), "email", true, "b")
    expect(withoutConsents(both)).toMatchObject({ smsConsent: false, emailConsent: false, smsConsentText: "", emailConsentText: "" })
  })
})

describe("kioskFailure", () => {
  const error = (status: number, message: string, body: Record<string, unknown> = {}) => Object.assign(new Error(message), { status, body })

  it("un 400 vuelve a «Sus datos» con el mensaje de la API", () => {
    expect(kioskFailure(error(400, "Correo no válido"))).toEqual({ kind: "details", message: "Correo no válido" })
    expect(kioskFailure(error(400, ""))).toEqual({ kind: "details", message: null })
  })

  it("si el texto legal cambió, se pide aceptar de nuevo", () => {
    const changed = error(409, "El texto del consentimiento cambió. Revíselo y vuelva a aceptar.", { code: "consent_changed" })
    expect(kioskFailure(changed)).toEqual({ kind: "consent", message: "El texto del consentimiento cambió. Revíselo y vuelva a aceptar." })
  })

  it("el límite da su mensaje y lo demás el genérico", () => {
    expect(kioskFailure(error(429, "Demasiados registros seguidos. Avise al personal."))).toEqual({ kind: "retry", message: "Demasiados registros seguidos. Avise al personal." })
    expect(kioskFailure(error(409, "Otro conflicto"))).toEqual({ kind: "retry", message: null })
    expect(kioskFailure(error(500, "Error interno del servidor"))).toEqual({ kind: "retry", message: null })
    expect(kioskFailure(new TypeError("Failed to fetch"))).toEqual({ kind: "retry", message: null })
    expect(kioskFailure(null)).toEqual({ kind: "retry", message: null })
  })
})

describe("sourceLabel", () => {
  it("traduce las opciones de fábrica y deja las de la tienda como están", () => {
    const en = MESSAGES.en.kiosk.details.sourceLabels
    expect(sourceLabel("Pasaba por aquí", en)).toBe("Walking by")
    expect(sourceLabel("Redes sociales", en)).toBe("Social media")
    expect(sourceLabel("Vecina del barrio", en)).toBe("Vecina del barrio")
    expect(sourceLabel("Pasaba por aquí", MESSAGES.es.kiosk.details.sourceLabels)).toBe("Pasaba por aquí")
  })

  it("hay etiqueta para cada opción de fábrica de la API", () => {
    const defaults = ["Recomendación", "Redes sociales", "Google", "Pasaba por aquí", "Otro"]
    expect(Object.keys(MESSAGES.en.kiosk.details.sourceLabels).sort()).toEqual([...defaults].sort())
  })
})

describe("kioskBody", () => {
  it("omite lo vacío y recorta espacios", () => {
    expect(kioskBody({ ...EMPTY_DRAFT, firstName: " Ana ", lastName: "Pérez ", email: " ana@example.com ", emailConsent: true, emailConsentText: "Acepto correos", smsConsent: true, smsConsentText: "Acepto SMS" })).toEqual({
      firstName: "Ana",
      lastName: "Pérez",
      email: "ana@example.com",
      emailConsent: true,
      emailConsentText: "Acepto correos",
    })
  })

  it("cada casilla marcada lleva el texto que se vio; sin marcar, ninguno", () => {
    const d = { ...EMPTY_DRAFT, firstName: "Ana", lastName: "Pérez", phone: "3055550101", email: "ana@example.com" }
    expect(kioskBody(withConsent(d, "sms", true, "Acepto SMS"))).toEqual({
      firstName: "Ana", lastName: "Pérez", phone: "3055550101", smsConsent: true, smsConsentText: "Acepto SMS", email: "ana@example.com", emailConsent: false,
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
