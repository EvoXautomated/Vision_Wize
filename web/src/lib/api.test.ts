import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { api, ApiError, API_URL, deviceStore, download, tokenStore } from "./api"

const store = new Map<string, string>()
const assign = vi.fn()
const fetchMock = vi.fn()
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
const lastCall = () => fetchMock.mock.calls.at(-1) as [string, RequestInit & { headers: Record<string, string> }]

beforeEach(() => {
  store.clear()
  vi.stubGlobal("window", {})
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
  vi.stubGlobal("document", { documentElement: { lang: "es" } })
  vi.stubGlobal("location", { pathname: "/hoy", origin: "https://app.example.test", assign })
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe("api", () => {
  it("envía la sesión, el dispositivo y el idioma en cada llamada", async () => {
    tokenStore.set("token-1")
    deviceStore.set("ipad-1")
    fetchMock.mockResolvedValue(json({ ok: true }))
    await expect(api("/clients", "POST", { firstName: "Ana" })).resolves.toEqual({ ok: true })
    const [url, init] = lastCall()
    expect(url).toBe(`${API_URL}/clients`)
    expect(init.method).toBe("POST")
    expect(init.body).toBe('{"firstName":"Ana"}')
    expect(init.headers).toEqual({ "Content-Type": "application/json", Authorization: "Bearer token-1", "Accept-Language": "es", "X-Device-Token": "ipad-1" })
  })

  it("sin sesión ni dispositivo no inventa cabeceras, y pide en el idioma de la página", async () => {
    vi.stubGlobal("document", { documentElement: { lang: "en" } })
    fetchMock.mockResolvedValue(json([]))
    await api("/auth/team")
    const [, init] = lastCall()
    expect(init.method).toBe("GET")
    expect(init.body).toBeUndefined()
    expect(init.headers).toEqual({ "Accept-Language": "en" })
  })

  it("con `locale` pide en ese idioma sin tocar el de la app", async () => {
    fetchMock.mockResolvedValueOnce(json({ ok: true }))
    await api("/kiosk/config", "GET", undefined, { locale: "en" })
    expect(lastCall()[1].headers).toEqual({ "Accept-Language": "en" })
    fetchMock.mockResolvedValueOnce(new Response("<html>502</html>", { status: 502 }))
    const failed = await api("/kiosk/registrations", "POST", {}, { locale: "en" }).then(() => new ApiError(0, ""), (e: ApiError) => e)
    fetchMock.mockResolvedValueOnce(new Response("<html>502</html>", { status: 502 }))
    const inApp = await api("/kiosk/registrations", "POST", {}).then(() => new ApiError(0, ""), (e: ApiError) => e)
    expect(failed.message).not.toBe(inApp.message)
    expect(document.documentElement.lang).toBe("es")
  })

  it("devuelve texto o nada según la respuesta", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await expect(api("/auth/logout", "POST")).resolves.toBeUndefined()
    fetchMock.mockResolvedValueOnce(new Response("a,b\n1,2", { headers: { "content-type": "text/csv" } }))
    await expect(api("/clients/export.csv")).resolves.toBe("a,b\n1,2")
    fetchMock.mockResolvedValueOnce(new Response("sin tipo"))
    await expect(api("/raro")).resolves.toBe("sin tipo")
  })

  it("convierte los errores en ApiError con el cuerpo completo", async () => {
    fetchMock.mockResolvedValue(json({ message: "Puede que este cliente ya exista", duplicates: [{ id: "c1" }] }, 409))
    const error = await api("/clients", "POST", {}).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, message: "Puede que este cliente ya exista", body: { duplicates: [{ id: "c1" }] } })
  })

  it("si el error no trae mensaje usa uno genérico en el idioma activo", async () => {
    fetchMock.mockResolvedValue(new Response("<html>502</html>", { status: 502 }))
    const failed = () => api("/clients").then(() => new ApiError(0, ""), (e: ApiError) => e)
    const es = await failed()
    vi.stubGlobal("document", { documentElement: { lang: "en" } })
    const en = await failed()
    expect(es.message).toBeTruthy()
    expect(en.message).toBeTruthy()
    expect(es.message).not.toBe(en.message)
    expect(es.body).toEqual({})
  })

  it("con la sesión caducada borra el token y vuelve a la pantalla del PIN", async () => {
    tokenStore.set("caducado")
    fetchMock.mockResolvedValue(json({ message: "Sesión caducada o no válida" }, 401))
    await expect(api("/today")).rejects.toMatchObject({ status: 401 })
    expect(tokenStore.get()).toBeNull()
    expect(assign).toHaveBeenCalledWith("https://app.example.test/login")
  })

  it("un PIN incorrecto (401 sin sesión) no redirige, ni estando ya en el login", async () => {
    fetchMock.mockResolvedValue(json({ message: "Usuario o PIN incorrecto" }, 401))
    await expect(api("/auth/login", "POST", { pin: "0000" })).rejects.toMatchObject({ message: "Usuario o PIN incorrecto" })
    tokenStore.set("caducado")
    vi.stubGlobal("location", { pathname: "/login", origin: "https://app.example.test", assign })
    await expect(api("/auth/me")).rejects.toMatchObject({ status: 401 })
    expect(assign).not.toHaveBeenCalled()
  })

  it("en el servidor (sin navegador) no toca el almacenamiento", () => {
    vi.stubGlobal("window", undefined)
    store.set("optica.token", "x")
    expect(tokenStore.get()).toBeNull()
    expect(deviceStore.get()).toBeNull()
  })
})

describe("download", () => {
  const click = vi.fn()
  const anchor = { click } as unknown as HTMLAnchorElement
  beforeEach(() => {
    vi.stubGlobal("document", { documentElement: { lang: "es" }, createElement: () => anchor })
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:1"), revokeObjectURL: vi.fn() }))
    tokenStore.set("token-1")
  })

  it("descarga con el nombre que da la API", async () => {
    fetchMock.mockResolvedValue(new Response("a,b", { headers: { "content-disposition": 'attachment; filename="clientes-2026-12-15.csv"' } }))
    await download("/clients/export.csv", "clientes.csv")
    expect(lastCall()[1].headers).toMatchObject({ Authorization: "Bearer token-1", "Accept-Language": "es" })
    expect(anchor).toMatchObject({ href: "blob:1", download: "clientes-2026-12-15.csv" })
    expect(click).toHaveBeenCalledOnce()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:1")
  })

  it("sin nombre en la respuesta usa el de reserva", async () => {
    fetchMock.mockResolvedValue(new Response("a,b"))
    await download("/clients/export.csv", "clientes.csv")
    expect(anchor.download).toBe("clientes.csv")
  })

  it("si la API lo niega, avisa con su mensaje", async () => {
    fetchMock.mockResolvedValueOnce(json({ message: "Forbidden resource" }, 403))
    await expect(download("/clients/export.csv", "x.csv")).rejects.toMatchObject({ status: 403, message: "Forbidden resource" })
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }))
    const error = await download("/clients/export.csv", "x.csv").catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBeTruthy()
    expect(click).not.toHaveBeenCalled()
  })
})
