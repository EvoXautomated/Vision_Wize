"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { api } from "@/lib/api"

/** Tamaño de página de la lista de clientes (lo comparten la lista y su precarga). */
export const CLIENTS_PAGE = 50

/** Lo que pide cada sección nada más abrirse, con la misma clave que usa su pantalla. */
const SECTIONS: Record<string, [key: readonly unknown[], path: string][]> = {
  "/": [[["today"], "/today"]],
  "/clientes": [[["clients", `limit=${CLIENTS_PAGE}&offset=0`], `/clients?limit=${CLIENTS_PAGE}&offset=0`]],
  "/llamar": [[["calls"], "/calls"]],
  "/campanas": [[["campaigns"], "/campaigns"]],
  "/panel": [[["dashboard"], "/dashboard"]],
  "/ajustes": [[["settings"], "/settings"]],
}

/** Las consultas de una ficha, con las claves de `clientes/[id]`. */
const clientQueries = (id: string): [readonly unknown[], string][] => [
  [["client", id], `/clients/${id}`],
  [["client", id, "timeline"], `/clients/${id}/timeline`],
  [["client", id, "visits"], `/clients/${id}/visits`],
  [["client", id, "appointments"], `/clients/${id}/appointments`],
]

/**
 * Precarga al tocar: se llama al apoyar el dedo (`onPointerDown`), así la consulta
 * ya va de camino cuando se suelta. Si el dato está fresco no pide nada, y un fallo
 * se queda en silencio: la pantalla lo volverá a pedir y mostrará su error.
 */
export function usePrefetch() {
  const qc = useQueryClient()
  const run = useCallback(
    (queries: [readonly unknown[], string][]) => {
      for (const [queryKey, path] of queries) void qc.prefetchQuery({ queryKey, queryFn: () => api(path) })
    },
    [qc],
  )
  return {
    client: useCallback((id: string) => run(clientQueries(id)), [run]),
    section: useCallback((href: string) => run(SECTIONS[href] ?? []), [run]),
  }
}
