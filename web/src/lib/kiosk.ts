import { useSyncExternalStore } from "react"

const KIOSK_KEY = "optica.kiosk"

/** Marca de modo registro: mantiene el iPad en `/registro` hasta que alguien entra con su PIN. */
export const kioskStore = {
  get: () => {
    if (typeof window === "undefined") return false
    try {
      return localStorage.getItem(KIOSK_KEY) === "1"
    } catch {
      return false
    }
  },
  set: () => {
    try {
      localStorage.setItem(KIOSK_KEY, "1")
    } catch {}
  },
  clear: () => {
    try {
      localStorage.removeItem(KIOSK_KEY)
    } catch {}
  },
}

/** Otra pestaña o ventana de la PWA que cambia la marca también avisa a esta. */
const subscribe = (onChange: () => void) => {
  const handler = (e: StorageEvent) => {
    if (e.key === KIOSK_KEY || e.key === null) onChange()
  }
  window.addEventListener("storage", handler)
  return () => window.removeEventListener("storage", handler)
}

/**
 * La marca, leída solo en el cliente. `undefined` mientras no se ha leído (servidor e hidratación):
 * quien redirige debe esperar a que deje de serlo, o mandaría a /login antes de saber que hay modo registro.
 */
export const useKiosk = (): boolean | undefined => useSyncExternalStore<boolean | undefined>(subscribe, kioskStore.get, () => undefined)
