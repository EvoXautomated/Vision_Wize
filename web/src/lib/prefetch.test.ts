import { beforeEach, describe, expect, it, vi } from "vitest"
import { CLIENTS_PAGE, usePrefetch } from "./prefetch"

const m = vi.hoisted(() => ({
  prefetchQuery: vi.fn(async (o: { queryFn: () => unknown }) => o.queryFn()),
  api: vi.fn(async (path: string) => path),
}))
vi.mock("react", () => ({ useCallback: <T>(fn: T) => fn }))
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ prefetchQuery: m.prefetchQuery }) }))
vi.mock("@/lib/api", () => ({ api: m.api }))

const keys = () => m.prefetchQuery.mock.calls.map(([o]) => (o as unknown as { queryKey: unknown[] }).queryKey)

describe("usePrefetch", () => {
  beforeEach(() => vi.clearAllMocks())

  it("precarga la ficha con las cuatro claves de su pantalla", () => {
    usePrefetch().client("c1")
    expect(keys()).toEqual([["client", "c1"], ["client", "c1", "timeline"], ["client", "c1", "visits"], ["client", "c1", "appointments"]])
    expect(m.api.mock.calls.map(([p]) => p)).toEqual(["/clients/c1", "/clients/c1/timeline", "/clients/c1/visits", "/clients/c1/appointments"])
  })

  it("precarga la primera página de clientes con la clave de la lista", () => {
    usePrefetch().section("/clientes")
    expect(keys()).toEqual([["clients", `limit=${CLIENTS_PAGE}&offset=0`]])
    expect(m.api).toHaveBeenCalledWith(`/clients?limit=${CLIENTS_PAGE}&offset=0`)
  })

  it("precarga «Hoy» y no pide nada para una sección sin consulta fija", () => {
    const prefetch = usePrefetch()
    prefetch.section("/")
    expect(keys()).toEqual([["today"]])
    prefetch.section("/agenda")
    expect(m.prefetchQuery).toHaveBeenCalledTimes(1)
  })
})
