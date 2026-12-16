import { useEffect, useState } from "react"

/** El valor anterior sigue «saliendo» durante `exitMs` después de cada cambio de `current`. */
export function usePresence<T>(current: T, exitMs: number): { leaving: T | null } {
  const [seen, setSeen] = useState(current)
  const [leaving, setLeaving] = useState<T | null>(null)

  // Ajuste durante el render: al cambiar `current`, lo anterior pasa a «saliendo».
  if (!Object.is(seen, current)) {
    setSeen(current)
    setLeaving(seen)
  }

  useEffect(() => {
    if (leaving === null) return
    const timer = setTimeout(() => setLeaving(null), exitMs)
    return () => clearTimeout(timer)
  }, [leaving, exitMs])

  return { leaving }
}
