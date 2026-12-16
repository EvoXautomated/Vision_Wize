import { useSyncExternalStore } from "react"

const KIOSK_KEY = "optica.kiosk"

/** Marca de modo registro: mantiene el iPad en `/registro` hasta que alguien entra con su PIN. */
export const kioskStore = {
  get: () => (typeof window === "undefined" ? false : localStorage.getItem(KIOSK_KEY) === "1"),
  set: () => localStorage.setItem(KIOSK_KEY, "1"),
  clear: () => localStorage.removeItem(KIOSK_KEY),
}

const subscribe = () => () => {}

/** Lee la marca solo en el cliente: el servidor y la hidratación ven «apagado» y React repinta con el valor real. */
export const useKiosk = () => useSyncExternalStore(subscribe, kioskStore.get, () => false)
