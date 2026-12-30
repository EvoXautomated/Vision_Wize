import { beforeEach, describe, expect, it, vi } from "vitest"
import { MESSAGES } from "@/i18n/dict"
import { birthDateOf, consentLinks, consentNeeds, consentParts, EMPTY_DRAFT, formatPhone, kioskBody, kioskErrors, kioskFailure, kioskStepErrors, kioskStore, kioskThemeStore, sourceLabel, stepOfErrors, useKiosk, useKioskTheme, withConsent, withoutConsents } from "./kiosk"

// `useKiosk` es un `useSyncExternalStore`: se capturan sus argumentos para probar la suscripción.
const store$ = vi.hoisted(() => ({ args: [] as unknown[] }))
vi.mock("react", () => ({
  useSyncExternalStore: (...args: unknown[]) => {
    store$.args = args
    return "pintado"
  },
}))

const store = new Map<string, string>()

const TODAY = "2026-12-16"
/** Un registro que pasa la validación. */
const OK = { ...EMPTY_DRAFT, firstName: "Ana", lastName: "Pérez", phone: "(305) 555-0101" }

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

describe("kioskThemeStore", () => {
  it("es claro mientras nadie lo cambie, y también en el servidor", () => {
    expect(kioskThemeStore.get()).toBe("light")
    store.set("optica.kiosk.theme", "otra-cosa")
    expect(kioskThemeStore.get()).toBe("light")
    kioskThemeStore.set("dark")
    vi.stubGlobal("window", undefined)
    expect(kioskThemeStore.get()).toBe("light")
  })

  it("set() lo guarda aparte del tema de la app del equipo", () => {
    kioskThemeStore.set("dark")
    expect(kioskThemeStore.get()).toBe("dark")
    expect(store.get("optica.kiosk.theme")).toBe("dark")
    expect(store.has("optica.theme")).toBe(false)
    kioskThemeStore.set("light")
    expect(kioskThemeStore.get()).toBe("light")
  })

  it("no lanza si localStorage falla", () => {
    const boom = () => {
      throw new Error("denegado")
    }
    vi.stubGlobal("localStorage", { getItem: boom, setItem: boom, removeItem: boom })
    expect(kioskThemeStore.get()).toBe("light")
    expect(() => kioskThemeStore.set("dark")).not.toThrow()
  })
})

describe("useKioskTheme", () => {
  it("claro en el servidor, y avisa del cambio a esta pestaña y a las otras", () => {
    expect(useKioskTheme()).toBe("pintado")
    const [subscribe, client, server] = store$.args as [(cb: () => void) => () => void, () => string, () => string]
    expect(server()).toBe("light")

    const target = new EventTarget()
    vi.stubGlobal("window", target)
    const onChange = vi.fn()
    const unsubscribe = subscribe(onChange)
    kioskThemeStore.set("dark")
    expect(client()).toBe("dark")
    expect(onChange).toHaveBeenCalledTimes(1)
    const storage = (key: string | null) => target.dispatchEvent(Object.assign(new Event("storage"), { key }))
    storage("optica.theme")
    expect(onChange).toHaveBeenCalledTimes(1)
    storage("optica.kiosk.theme")
    storage(null)
    expect(onChange).toHaveBeenCalledTimes(3)
    unsubscribe()
    kioskThemeStore.set("light")
    storage("optica.kiosk.theme")
    expect(onChange).toHaveBeenCalledTimes(3)
  })
})

describe("kioskErrors", () => {
  const draft = (d: Partial<typeof EMPTY_DRAFT>) => ({ ...EMPTY_DRAFT, firstName: "Ana", lastName: "Pérez", phone: "(305) 555-0101", ...d })

  it("un registro completo no tiene errores", () => {
    expect(kioskErrors(draft({}), TODAY)).toEqual({})
    expect(kioskErrors(draft({ phone: "", email: "ana@example.com" }), TODAY)).toEqual({})
  })

  it("nombre y apellidos en blanco no valen", () => {
    expect(kioskErrors(draft({ firstName: "  ", lastName: "" }), TODAY)).toEqual({ firstName: "firstName", lastName: "lastName" })
  })

  it("pide un teléfono o un correo", () => {
    expect(kioskErrors(draft({ phone: " ", email: "" }), TODAY)).toEqual({ phone: "contact" })
  })

  it("el teléfono: 10 dígitos o 11–15 con el país", () => {
    expect(kioskErrors(draft({ phone: "+1 305 555 0101" }), TODAY)).toEqual({})
    expect(kioskErrors(draft({ phone: "+44 20 7946 0958" }), TODAY)).toEqual({})
    expect(kioskErrors(draft({ phone: "555-0101" }), TODAY)).toEqual({ phone: "phone" })
    expect(kioskErrors(draft({ phone: "1234567890123456" }), TODAY)).toEqual({ phone: "phone" })
  })

  it("el correo, con formato de correo", () => {
    expect(kioskErrors(draft({ email: "ana@example" }), TODAY)).toEqual({ email: "email" })
    expect(kioskErrors(draft({ email: "ana@example..com" }), TODAY)).toEqual({ email: "email" })
    expect(kioskErrors(draft({ email: "ana@.example.com" }), TODAY)).toEqual({ email: "email" })
    expect(kioskErrors(draft({ email: "ana.perez+avisos@mail.example.com" }), TODAY)).toEqual({})
  })

  it("el teléfono sin letras, como en la API", () => {
    expect(kioskErrors(draft({ phone: "305abc5550101" }), TODAY)).toEqual({ phone: "phone" })
    expect(kioskErrors(draft({ phone: "305.555.0101" }), TODAY)).toEqual({})
  })

  it("los mismos largos máximos que la API", () => {
    expect(kioskErrors(draft({ firstName: "a".repeat(80), lastName: "b".repeat(80) }), TODAY)).toEqual({})
    expect(kioskErrors(draft({ firstName: "a".repeat(81), lastName: "b".repeat(81) }), TODAY)).toEqual({ firstName: "firstName", lastName: "lastName" })
    // Diez dígitos, pero más de 30 caracteres.
    expect(kioskErrors(draft({ phone: `305${" -".repeat(14)}5550101` }), TODAY)).toEqual({ phone: "phone" })
    expect(kioskErrors(draft({ email: `${"a".repeat(190)}@example.com` }), TODAY)).toEqual({ email: "email" })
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

  it("las promociones por SMS se marcan aparte de los avisos", () => {
    const promo = withConsent(EMPTY_DRAFT, "smsPromo", true, "Acepto promociones")
    expect(promo).toMatchObject({ smsPromoConsent: true, smsPromoConsentText: "Acepto promociones", smsConsent: false, smsConsentText: "" })
    expect(consentNeeds("sms")).toBe("phone")
    expect(consentNeeds("smsPromo")).toBe("phone")
    expect(consentNeeds("email")).toBe("email")
  })

  it("withoutConsents desmarca todas", () => {
    const all = withConsent(withConsent(withConsent(EMPTY_DRAFT, "sms", true, "a"), "email", true, "b"), "smsPromo", true, "c")
    expect(withoutConsents(all)).toEqual(EMPTY_DRAFT)
  })

  it("consentParts separa los enlaces legales, que van en la última línea", () => {
    expect(consentParts("Acepto SMS.\nTérminos: a.com/t · Privacidad: a.com/p")).toEqual({ body: "Acepto SMS.", links: ["Términos: a.com/t", "Privacidad: a.com/p"] })
    expect(consentParts("Acepto correos.")).toEqual({ body: "Acepto correos.", links: [] })
    expect(consentParts(undefined)).toEqual({ body: "", links: [] })
    const links = "Términos: a.com/t · Privacidad: a.com/p"
    expect(consentLinks({ sms: `Avisos.\n${links}`, smsPromo: `Promos.\n${links}`, email: "Correos." })).toEqual(["Términos: a.com/t", "Privacidad: a.com/p"])
    expect(consentLinks(undefined)).toEqual([])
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
    expect(kioskBody({ ...EMPTY_DRAFT, firstName: " Ana ", lastName: "Pérez ", email: " ana@example.com ", emailConsent: true, emailConsentText: "Acepto correos", smsConsent: true, smsConsentText: "Acepto SMS" }, TODAY)).toEqual({
      firstName: "Ana",
      lastName: "Pérez",
      email: "ana@example.com",
      emailConsent: true,
      emailConsentText: "Acepto correos",
    })
  })

  it("cada casilla marcada lleva el texto que se vio; sin marcar, ninguno", () => {
    const d = { ...EMPTY_DRAFT, firstName: "Ana", lastName: "Pérez", phone: "3055550101", email: "ana@example.com" }
    expect(kioskBody(withConsent(d, "sms", true, "Acepto SMS"), TODAY)).toEqual({
      firstName: "Ana", lastName: "Pérez", phone: "3055550101", smsConsent: true, smsConsentText: "Acepto SMS", smsPromoConsent: false, email: "ana@example.com", emailConsent: false,
    })
    // Las promociones van aparte, con su propio texto.
    expect(kioskBody(withConsent(d, "smsPromo", true, "Acepto promociones"), TODAY)).toMatchObject({
      smsConsent: false, smsPromoConsent: true, smsPromoConsentText: "Acepto promociones",
    })
    // Sin teléfono no viaja ninguna de las dos casillas de SMS.
    expect(kioskBody({ ...withConsent(d, "smsPromo", true, "x"), phone: "" }, TODAY)).toEqual({
      firstName: "Ana", lastName: "Pérez", email: "ana@example.com", emailConsent: false,
    })
  })

  it("lleva cada casilla con su dato, la fecha y el origen", () => {
    expect(kioskBody({ ...EMPTY_DRAFT, firstName: "Ana", lastName: "Pérez", phone: "3055550101", smsConsent: false, birthDay: "12", birthMonth: "4", birthYear: "1985", source: "Google" }, TODAY)).toEqual({
      firstName: "Ana",
      lastName: "Pérez",
      phone: "3055550101",
      smsConsent: false,
      smsPromoConsent: false,
      birthDate: "1985-04-12",
      source: "Google",
    })
  })
})

describe("formatPhone", () => {
  it.each([
    ["3", "3"], ["305", "305"], ["3055", "(305) 5"], ["305555", "(305) 555"],
    ["3055550101", "(305) 555-0101"], ["13055550101", "(305) 555-0101"],
    ["(305) 555-0101", "(305) 555-0101"],
  ])("%s → %s", (raw, out) => expect(formatPhone(raw)).toBe(out))
  it("no toca un número internacional", () => {
    expect(formatPhone("+52 55 1234 5678")).toBe("+52 55 1234 5678")
    expect(formatPhone("52551234567")).toBe("52551234567")
  })
  it("lo que devuelve sigue pasando la validación", () => {
    expect(kioskErrors({ ...OK, phone: formatPhone("3055550101") }, TODAY).phone).toBeUndefined()
  })
})

describe("birthDateOf", () => {
  const at = (birthDay: string, birthMonth: string, birthYear: string) => birthDateOf({ birthDay, birthMonth, birthYear }, "2026-12-16")
  it("vacía es válida y no se manda", () => expect(at("", "", "")).toBe(""))
  it("completa da aaaa-mm-dd", () => expect(at("5", "4", "1985")).toBe("1985-04-05"))
  it("a medias, imposible o futura no vale", () => {
    expect(at("5", "", "1985")).toBeNull()
    expect(at("31", "2", "1990")).toBeNull()
    expect(at("17", "12", "2026")).toBeNull()
    expect(at("5", "4", "85")).toBeNull()
    expect(at("5", "4", "0198")).toBeNull()
  })
  it("hoy vale", () => expect(at("16", "12", "2026")).toBe("2026-12-16"))
})

describe("validación por pantalla", () => {
  it("cada pantalla solo ve sus campos", () => {
    const d = { ...EMPTY_DRAFT, birthDay: "31", birthMonth: "2", birthYear: "1990" }
    expect(Object.keys(kioskStepErrors("name", d, TODAY))).toEqual(["firstName", "lastName"])
    expect(Object.keys(kioskStepErrors("contact", d, TODAY))).toEqual(["phone"])
    expect(kioskStepErrors("extras", d, TODAY)).toEqual({ birthDate: "birthDate" })
  })
  it("stepOfErrors da la primera pantalla con error", () => {
    expect(stepOfErrors({ email: "email", birthDate: "birthDate" })).toBe("contact")
    expect(stepOfErrors({})).toBeNull()
  })
})

it("kioskBody manda la fecha solo si es completa", () => {
  expect(kioskBody({ ...OK, birthDay: "5", birthMonth: "4", birthYear: "1985" }, TODAY).birthDate).toBe("1985-04-05")
  expect(kioskBody(OK, TODAY)).not.toHaveProperty("birthDate")
})
