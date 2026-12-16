"use client"

import { useQueryClient } from "@tanstack/react-query"
import { createContext, use, useCallback, useEffect, useState } from "react"
import { api, ApiError, deviceStore, tokenStore } from "./api"
import { kioskStore, useKiosk } from "./kiosk"
import { staffToken } from "./staff-token"
import type { User } from "./types"

interface SessionValue {
  user: User | null
  grants: string[]
  loading: boolean
  /** Hay sesión guardada pero no se pudo comprobar (sin conexión). */
  offline: boolean
  retry: () => void
  can: (perm: string) => boolean
  /** El PIN con el que se acaba de entrar es fácil de adivinar; el aviso se puede cerrar. */
  weakPin: boolean
  dismissWeakPin: () => void
  login: (userId: string, pin: string) => Promise<void>
  logout: () => Promise<void>
  /** Cierra la sesión y deja el iPad en modo registro, sin esperar a la API. */
  enterKiosk: () => void
}

const SessionContext = createContext<SessionValue | null>(null)

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [grants, setGrants] = useState<string[]>([])
  // Sin token guardado (o en modo registro, que lo descarta) no hay nada que comprobar.
  const [loading, setLoading] = useState(() => typeof window !== "undefined" && !kioskStore.get() && !!tokenStore.get())

  const [offline, setOffline] = useState(false)
  const [weakPin, setWeakPin] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!staffToken()) return
    api<{ user: User; grants: string[] }>("/auth/me")
      .then((r) => {
        // Si entretanto el iPad pasó a modo registro, esta sesión ya no vale.
        if (kioskStore.get()) return
        setUser(r.user)
        setGrants(r.grants)
        setOffline(false)
      })
      .catch((e) => {
        // Solo un 401 cierra la sesión; un corte de wifi no debe mandar al PIN.
        if (e instanceof ApiError && e.status === 401) tokenStore.clear()
        else setOffline(true)
      })
      .finally(() => setLoading(false))
  }, [attempt])

  // La marca de modo registro manda también si se enciende con la app abierta (desde otra pestaña).
  const kiosk = useKiosk()
  const [kioskSeen, setKioskSeen] = useState(kiosk)
  if (kiosk !== kioskSeen) {
    setKioskSeen(kiosk)
    if (kiosk) {
      setUser(null)
      setGrants([])
      setLoading(false)
      setOffline(false)
      setWeakPin(false)
    }
  }
  useEffect(() => {
    if (kiosk) staffToken()
  }, [kiosk])

  const retry = useCallback(() => {
    // En modo registro no hay sesión que comprobar: no se queda cargando.
    if (kioskStore.get()) return
    setLoading(true)
    setAttempt((n) => n + 1)
  }, [])

  const login = useCallback(async (userId: string, pin: string) => {
    const r = await api<{ token: string; user: User; grants: string[]; deviceToken?: string; weakPin?: boolean }>("/auth/login", "POST", { userId, pin })
    // Instalación nueva: el primer PIN correcto autoriza este dispositivo.
    if (r.deviceToken) deviceStore.set(r.deviceToken)
    tokenStore.set(r.token)
    kioskStore.clear()
    setUser(r.user)
    setGrants(r.grants)
    // El aviso va en una franja bajo la cabecera (AppShell): un aviso flotante taparía la navegación o el contenido.
    setWeakPin(!!r.weakPin)
  }, [])

  const queryClient = useQueryClient()

  /** Sin sesión, nada del equipo se queda en memoria (fichas, «Hoy», agenda…). */
  const forget = useCallback(() => {
    tokenStore.clear()
    setUser(null)
    setGrants([])
    setWeakPin(false)
    queryClient.clear()
  }, [queryClient])

  const logout = useCallback(async () => {
    await api("/auth/logout", "POST").catch(() => undefined)
    forget()
  }, [forget])

  const enterKiosk = useCallback(() => {
    // `api` lee el token al llamarlo: se puede borrar justo después, sin esperar a que la API conteste
    // (con mala conexión, el iPad no se queda con la sesión abierta mientras tanto).
    void api("/auth/logout", "POST").catch(() => undefined)
    forget()
    kioskStore.set()
  }, [forget])

  const dismissWeakPin = useCallback(() => setWeakPin(false), [])

  const can = useCallback((perm: string) => user?.role === "owner" || grants.includes(perm), [user, grants])

  return (
    <SessionContext.Provider value={{ user, grants, loading, offline, retry, can, weakPin, dismissWeakPin, login, logout, enterKiosk }}>{children}</SessionContext.Provider>
  )
}

export function useSession() {
  const ctx = use(SessionContext)
  if (!ctx) throw new Error("useSession fuera de SessionProvider")
  return ctx
}
