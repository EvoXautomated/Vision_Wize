import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BUSY, useBusyLabel } from "./use-busy-label"

/*
 * Un React mínimo para ejecutar el hook sin DOM: estado por posición, efectos
 * tras cada pintado según sus dependencias (con su limpieza) y repintado si el
 * estado cambia, también si cambia durante el propio render.
 */
const r = vi.hoisted(() => ({
  slots: [] as unknown[],
  cursor: 0,
  pending: [] as (() => void)[],
  rendering: false,
  dirty: false,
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
      return [
        s.value,
        (v: T) => {
          if (Object.is(s.value, v)) return
          s.value = v
          if (r.rendering) r.dirty = true
          else r.rerender()
        },
      ]
    },
    useRef: <T>(initial: T) => slot(() => ({ current: initial })),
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

/** Monta el hook; `unmount` ejecuta las limpiezas de los efectos. */
function mount<A extends unknown[], R>(hook: (...args: A) => R, initial: A) {
  let args = initial
  let result!: R
  const render = () => {
    do {
      r.dirty = false
      r.cursor = 0
      r.rendering = true
      result = hook(...args)
      r.rendering = false
    } while (r.dirty)
    r.pending.splice(0).forEach((run) => run())
  }
  r.rerender = render
  render()
  return {
    get current() { return result },
    rerender(...next: A) { args = next; render() },
    unmount() {
      r.slots.forEach((s) => (s as { cleanup?: () => void }).cleanup?.())
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  r.slots = []
  r.pending = []
})
afterEach(() => vi.useRealTimers())

describe("useBusyLabel", () => {
  it("usa 300 ms para mostrarse y 500 ms como mínimo", () => {
    expect(BUSY).toEqual({ showAfterMs: 300, minMs: 500 })
  })

  it("una espera de 250 ms nunca se muestra", () => {
    const hook = mount(useBusyLabel, [true])
    vi.advanceTimersByTime(250)
    hook.rerender(false)
    vi.advanceTimersByTime(2_000)
    expect(hook.current).toBe(false)
  })

  it("una espera de 400 ms se muestra de 300 ms a 800 ms", () => {
    const hook = mount(useBusyLabel, [true])
    vi.advanceTimersByTime(299)
    expect(hook.current).toBe(false)
    vi.advanceTimersByTime(1)
    expect(hook.current).toBe(true)
    vi.advanceTimersByTime(100)
    hook.rerender(false)
    vi.advanceTimersByTime(399)
    expect(hook.current).toBe(true)
    vi.advanceTimersByTime(1)
    expect(hook.current).toBe(false)
  })

  it("una espera larga se apaga en cuanto termina", () => {
    const hook = mount(useBusyLabel, [true])
    vi.advanceTimersByTime(1_000)
    expect(hook.current).toBe(true)
    hook.rerender(false)
    vi.advanceTimersByTime(0)
    expect(hook.current).toBe(false)
  })

  it("al desmontar no queda ningún temporizador", () => {
    const hook = mount(useBusyLabel, [true])
    hook.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
