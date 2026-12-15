import { afterEach, describe, expect, it, vi } from "vitest"

const fetchMock = vi.fn()
/** El destino se lee al cargar el módulo: se carga de nuevo con cada configuración. */
const load = async (hostport?: string) => {
  vi.resetModules()
  if (hostport) vi.stubEnv("API_HOSTPORT", hostport)
  else vi.stubEnv("API_HOSTPORT", "")
  vi.stubGlobal("fetch", fetchMock)
  return import("./route")
}
const ctx = (...path: string[]) => ({ params: Promise.resolve({ path }) })
const lastCall = () => fetchMock.mock.calls.at(-1) as [string, RequestInit & { headers: Headers }]

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe("puente hacia la API", () => {
  it("reenvía ruta, consulta, cabeceras y cuerpo", async () => {
    const { POST } = await load("api-interna:4000")
    fetchMock.mockResolvedValue(new Response('{"id":"c1"}', { status: 201, headers: { "content-type": "application/json", "content-encoding": "gzip", "x-extra": "1" } }))
    const req = new Request("https://app.example.test/api/v1/clients/a%20b?q=mar%C3%ADa&limit=5", {
      method: "POST",
      headers: { authorization: "Bearer t", "x-device-token": "d", "accept-language": "en", "content-type": "application/json", host: "app.example.test", connection: "keep-alive" },
      body: '{"firstName":"Ana"}',
    })
    const res = await POST(req, ctx("v1", "clients", "a b"))
    const [url, init] = lastCall()
    expect(url).toBe("http://api-interna:4000/v1/clients/a%20b?q=mar%C3%ADa&limit=5")
    expect(init).toMatchObject({ method: "POST", redirect: "manual", cache: "no-store" })
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe('{"firstName":"Ana"}')
    expect(init.headers.get("authorization")).toBe("Bearer t")
    expect(init.headers.get("x-device-token")).toBe("d")
    expect(init.headers.get("accept-language")).toBe("en")
    // Las cabeceras de la conexión no se copian.
    expect(init.headers.get("host")).toBeNull()
    expect(init.headers.get("connection")).toBeNull()

    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ id: "c1" })
    expect(res.headers.get("x-extra")).toBe("1")
    expect(res.headers.get("content-encoding")).toBeNull()
  })

  it("las lecturas van sin cuerpo y las respuestas vacías siguen vacías", async () => {
    const { GET, DELETE } = await load("api-interna:4000")
    fetchMock.mockResolvedValueOnce(new Response("[]", { headers: { "content-type": "application/json" } }))
    await GET(new Request("https://app.example.test/api/v1/tags"), ctx("v1", "tags"))
    expect(lastCall()[1].body).toBeUndefined()
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
    const res = await DELETE(new Request("https://app.example.test/api/v1/tags/1", { method: "DELETE" }), ctx("v1", "tags", "1"))
    expect(res.status).toBe(204)
    expect(res.body).toBeNull()
  })

  it("devuelve tal cual los errores de la API", async () => {
    const { GET } = await load("api-interna:4000")
    fetchMock.mockResolvedValue(new Response('{"message":"Sesión caducada o no válida"}', { status: 401, headers: { "content-type": "application/json" } }))
    const res = await GET(new Request("https://app.example.test/api/v1/today"), ctx("v1", "today"))
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ message: "Sesión caducada o no válida" })
  })

  it("si la API no responde, lo dice en el idioma de la app", async () => {
    const { GET } = await load("api-interna:4000")
    fetchMock.mockRejectedValue(new Error("ECONNREFUSED"))
    const es = await GET(new Request("https://app.example.test/api/v1/today"), ctx("v1", "today"))
    expect(es.status).toBe(502)
    expect((await es.json()).message).toMatch(/No hay conexión con el servidor/)
    const en = await GET(new Request("https://app.example.test/api/v1/today", { headers: { "accept-language": "en-US,en;q=0.9" } }), ctx("v1", "today"))
    expect((await en.json()).message).toMatch(/^Can’t reach the server/)
  })

  it("sin la dirección de la API configurada responde 503 sin llamar a nadie", async () => {
    const { GET } = await load()
    const res = await GET(new Request("https://app.example.test/api/v1/today"), ctx("v1", "today"))
    expect(res.status).toBe(503)
    expect((await res.json()).message).toMatch(/API_HOSTPORT/)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
