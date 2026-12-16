import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { IDLE, useIdleReset } from "./use-idle-reset"

/*
 * Un React mínimo para ejecutar el hook sin DOM: estado por posición, efectos
 * tras cada pintado según sus dependencias y `useEffectEvent` con la última función.
 */
const r = vi.hoisted(() => ({
  slots: [] as unknown[],
  cursor: 0,
  pending: [] as (() => void)[],
  rerender: () => {},
}))

vi.mock("react", () => {
  const slot = <T>(init: () => T): T => {
    const i = r.cursor++
    if (!(i in r.slots)) r.slots[i] = init()
    return r.slots[i] as T
  }
  return {
    useState: <T>(initial: T) => {
      const s = slot(() => ({ value: initial }))
      return [s.value, (v: T) => { s.value = v; r.rerender() }]
    },
    useRef: <T>(initial: T) => slot(() => ({ current: initial })),
    useEffectEvent: <A extends unknown[]>(fn: (...a: A) => void) => {
      const s = slot(() => ({ fn, call: (...a: A) => s.fn(...a) }))
      s.fn = fn
      return s.call
    },
    useEffect: (fn: () => void | (() => void), deps: unknown[]) => {
      const s = slot(() => ({ deps: undefined as unknown[] | undefined, cleanup: undefined as void | (() => void) }))
      if (s.deps && deps.every((d, i) => Object.is(d, s.deps![i]))) return
      s.deps = deps
      r.pending.push(() => {
        s.cleanup?.()
        s.cleanup = fn()
      })
    },
  }
})

function renderHook(active: boolean, onReset: () => void) {
  const props = { active, onReset }
  let result!: ReturnType<typeof useIdleReset>
  const render = () => {
    r.cursor = 0
    // eslint-disable-next-line react-hooks/rules-of-hooks -- el React de mentira de arriba hace de componente.
    result = useIdleReset(props.active, props.onReset)
    const effects = r.pending.splice(0)
    effects.forEach((run) => run())
  }
  r.rerender = render
  render()
  return {
    get current() { return result },
    setActive(next: boolean) { props.active = next; render() },
  }
}

const window = new EventTarget()
const touch = () => window.dispatchEvent(new Event("pointerdown"))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal("window", window)
  r.slots = []
  r.pending = []
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("useIdleReset", () => {
  it("tras 60 s sin actividad avisa con 15 s de cuenta atrás", () => {
    const hook = renderHook(true, vi.fn())
    vi.advanceTimersByTime(IDLE.warnAfterMs - 1)
    expect(hook.current.warning).toBe(false)
    vi.advanceTimersByTime(1)
    expect(hook.current).toMatchObject({ warning: true, secondsLeft: 15 })
    vi.advanceTimersByTime(1_000)
    expect(hook.current.secondsLeft).toBe(14)
  })

  it("15 s más sin actividad borra la pantalla una sola vez", () => {
    const onReset = vi.fn()
    const hook = renderHook(true, onReset)
    vi.advanceTimersByTime(IDLE.warnAfterMs + IDLE.graceMs - 1)
    expect(onReset).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(hook.current.warning).toBe(false)
  })

  it("la actividad antes de los 60 s vuelve a empezar la cuenta", () => {
    const hook = renderHook(true, vi.fn())
    vi.advanceTimersByTime(50_000)
    touch()
    window.dispatchEvent(new Event("keydown"))
    vi.advanceTimersByTime(50_000)
    window.dispatchEvent(new Event("input"))
    vi.advanceTimersByTime(IDLE.warnAfterMs - 1)
    expect(hook.current.warning).toBe(false)
  })

  it("stay() quita el aviso y vuelve a contar desde cero", () => {
    const onReset = vi.fn()
    const hook = renderHook(true, onReset)
    vi.advanceTimersByTime(IDLE.warnAfterMs + 5_000)
    expect(hook.current.warning).toBe(true)
    hook.current.stay()
    expect(hook.current).toMatchObject({ warning: false, secondsLeft: 15 })
    vi.advanceTimersByTime(IDLE.warnAfterMs - 1)
    expect(hook.current.warning).toBe(false)
    expect(onReset).not.toHaveBeenCalled()
  })

  it("tocar la pantalla durante el aviso también lo quita", () => {
    const onReset = vi.fn()
    const hook = renderHook(true, onReset)
    vi.advanceTimersByTime(IDLE.warnAfterMs)
    touch()
    expect(hook.current.warning).toBe(false)
    vi.advanceTimersByTime(IDLE.graceMs)
    expect(onReset).not.toHaveBeenCalled()
  })

  it("inactivo nunca avisa, y al desactivarlo deja de contar", () => {
    const onReset = vi.fn()
    const hook = renderHook(false, onReset)
    vi.advanceTimersByTime(10 * IDLE.warnAfterMs)
    expect(hook.current.warning).toBe(false)
    expect(() => hook.current.stay()).not.toThrow()

    hook.setActive(true)
    vi.advanceTimersByTime(IDLE.warnAfterMs)
    expect(hook.current.warning).toBe(true)
    hook.setActive(false)
    expect(hook.current.warning).toBe(false)
    vi.advanceTimersByTime(10 * IDLE.warnAfterMs)
    touch()
    expect(onReset).not.toHaveBeenCalled()
  })
})
