import { useEffect, useState } from "react"

/** Por debajo de esto no es el teclado, sino una barra del navegador que aparece o se va. */
const MIN_KEYBOARD_PX = 120

/** Alto en px que tapa el teclado en pantalla, leído de `visualViewport` (0 si está cerrado o tapa menos de 120 px). */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop
      setInset(covered >= MIN_KEYBOARD_PX ? covered : 0)
    }
    update()
    viewport.addEventListener("resize", update)
    viewport.addEventListener("scroll", update)
    return () => {
      viewport.removeEventListener("resize", update)
      viewport.removeEventListener("scroll", update)
    }
  }, [])

  return inset
}
