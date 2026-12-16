"use client"

import { createContext, use, useCallback, useEffect, useState } from "react"
import { api, ApiError, deviceStore, tokenStore } from "./api"
import { kioskStore } from "./kiosk"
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
  /** Cierra la sesión y deja el iPad en modo registro. */
  enterKiosk: () => Promise<void>
}

const SessionContext = createContext<SessionValue | null>(null)

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [grants, setGrants] = useState<string[]>([])
  // Sin token guardado no hay nada que comprobar.
  const [loading, setLoading] = useState(() => typeof window !== "undefined" && !!tokenStore.get())

  const [offline, setOffline] = useState(false)
  const [weakPin, setWeakPin] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!tokenStore.get()) return
    api<{ user: User; grants: string[] }>("/auth/me")
      .then((r) => {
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

  const retry = useCallback(() => {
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

  const logout = useCallback(async () => {
    await api("/auth/logout", "POST").catch(() => undefined)
    tokenStore.clear()
    setUser(null)
    setGrants([])
    setWeakPin(false)
  }, [])

  const enterKiosk = useCallback(async () => {
    await logout()
    kioskStore.set()
  }, [logout])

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
