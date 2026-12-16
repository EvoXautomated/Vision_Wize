import { useEffect, useRef, useState } from "react"

export const BUSY = { showAfterMs: 300, minMs: 500 }

/** `true` solo si `busy` lleva más de 300 ms; una vez `true`, se mantiene al menos 500 ms aunque `busy` vuelva a false. */
export function useBusyLabel(busy: boolean): boolean {
  const [shown, setShown] = useState(false)
  const shownAt = useRef<number | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    if (busy) {
      if (shownAt.current === null) {
        timer = setTimeout(() => {
          shownAt.current = Date.now()
          setShown(true)
        }, BUSY.showAfterMs)
      }
    } else if (shownAt.current !== null) {
      const left = Math.max(0, BUSY.minMs - (Date.now() - shownAt.current))
      timer = setTimeout(() => {
        shownAt.current = null
        setShown(false)
      }, left)
    }
    return () => clearTimeout(timer)
  }, [busy])

  return shown
}
