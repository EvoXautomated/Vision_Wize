import { useEffect, useEffectEvent, useRef, useState } from "react"

/** Tiempos del modo registro: aviso tras un minuto quieto, 15 s para responder y 8 s en «Gracias». */
export const IDLE = { warnAfterMs: 60_000, graceMs: 15_000, doneMs: 8_000 }

const ACTIVITY = ["pointerdown", "keydown", "input"] as const

interface IdleState {
  warning: boolean
  secondsLeft: number
}

const CALM: IdleState = { warning: false, secondsLeft: IDLE.graceMs / 1000 }

/** El reloj, sin React: escucha la actividad en `target` y avisa de cada cambio. */
function idleTimer(target: EventTarget, onChange: (s: IdleState) => void, onReset: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let tick: ReturnType<typeof setInterval> | undefined

  const clear = () => {
    clearTimeout(timer)
    clearInterval(tick)
  }
  const warn = () => {
    let left = CALM.secondsLeft
    onChange({ warning: true, secondsLeft: left })
    tick = setInterval(() => {
      left -= 1
      if (left > 0) return onChange({ warning: true, secondsLeft: left })
      restart()
      onReset()
    }, 1000)
  }
  /** Cualquier actividad (o «Seguir aquí») quita el aviso y vuelve a contar desde cero. */
  const restart = () => {
    clear()
    onChange(CALM)
    timer = setTimeout(warn, IDLE.warnAfterMs)
  }

  ACTIVITY.forEach((e) => target.addEventListener(e, restart, { passive: true }))
  timer = setTimeout(warn, IDLE.warnAfterMs)
  return {
    stay: restart,
    stop: () => {
      clear()
      ACTIVITY.forEach((e) => target.removeEventListener(e, restart))
    },
  }
}

/** Cuenta inactividad (pointerdown, keydown, input). Tras warnAfterMs pone `warning` y, sin actividad en graceMs, llama a onReset. */
export function useIdleReset(active: boolean, onReset: () => void): { warning: boolean; secondsLeft: number; stay: () => void } {
  const [state, setState] = useState(CALM)
  const timer = useRef<ReturnType<typeof idleTimer> | null>(null)
  const reset = useEffectEvent(onReset)

  useEffect(() => {
    if (!active) return
    const t = idleTimer(window, setState, () => reset())
    timer.current = t
    return () => {
      t.stop()
      timer.current = null
    }
  }, [active])

  return { ...(active ? state : CALM), stay: () => timer.current?.stay() }
}
