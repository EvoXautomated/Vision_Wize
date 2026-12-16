import { tokenStore } from "./api"
import { kioskStore } from "./kiosk"

/**
 * Token de la sesión del equipo. En modo registro la marca manda: si quedó un
 * token guardado (p. ej. la marca se puso desde otra pestaña), se borra y no hay
 * sesión, o `/login` y `/registro` se mandarían el uno al otro sin fin.
 */
export function staffToken(): string | null {
  if (kioskStore.get()) {
    tokenStore.clear()
    return null
  }
  return tokenStore.get()
}
