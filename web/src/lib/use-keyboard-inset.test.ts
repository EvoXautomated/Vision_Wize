import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useKeyboardInset } from "./use-keyboard-inset"

/* Un React mínimo: estado por posición y efectos con su limpieza. */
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
      return [
        s.value,
        (v: T) => {
          if (Object.is(s.value, v)) return
          s.value = v
          r.rerender()
        },
      ]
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

function mount() {
  let result = 0
  const render = () => {
    r.cursor = 0
    // eslint-disable-next-line react-hooks/rules-of-hooks -- el React de mentira de arriba hace de componente.
    result = useKeyboardInset()
    r.pending.splice(0).forEach((run) => run())
  }
  r.rerender = render
  render()
  return {
    get current() { return result },
    unmount() {
      r.slots.forEach((s) => (s as { cleanup?: () => void }).cleanup?.())
    },
  }
}

/** Un `visualViewport` de mentira: eventos y las dos medidas que lee el hook. */
function fakeViewport(height: number, offsetTop = 0) {
  return Object.assign(new EventTarget(), { height, offsetTop })
}

beforeEach(() => {
  r.slots = []
  r.pending = []
})
afterEach(() => vi.unstubAllGlobals())

describe("useKeyboardInset", () => {
  it("con el teclado abierto devuelve lo que tapa tras el evento resize", () => {
    const viewport = fakeViewport(820)
    vi.stubGlobal("window", { innerHeight: 820, visualViewport: viewport })
    const hook = mount()
    expect(hook.current).toBe(0)
    viewport.height = 420
    viewport.dispatchEvent(new Event("resize"))
    expect(hook.current).toBe(400)
  })

  it("restar offsetTop: si la página se desplazó, no cuenta como teclado", () => {
    const viewport = fakeViewport(420, 100)
    vi.stubGlobal("window", { innerHeight: 820, visualViewport: viewport })
    const hook = mount()
    expect(hook.current).toBe(300)
  })

  it("tapar menos de 120 px (barra del navegador) es 0", () => {
    const viewport = fakeViewport(760)
    vi.stubGlobal("window", { innerHeight: 820, visualViewport: viewport })
    const hook = mount()
    expect(hook.current).toBe(0)
  })

  it("al cerrarse el teclado vuelve a 0", () => {
    const viewport = fakeViewport(420)
    vi.stubGlobal("window", { innerHeight: 820, visualViewport: viewport })
    const hook = mount()
    expect(hook.current).toBe(400)
    viewport.height = 820
    viewport.dispatchEvent(new Event("resize"))
    expect(hook.current).toBe(0)
  })

  it("una ampliación con los dedos (scale > 1) no cuenta como teclado", () => {
    const viewport = Object.assign(fakeViewport(820), { scale: 1 })
    vi.stubGlobal("window", { innerHeight: 820, visualViewport: viewport })
    const hook = mount()
    viewport.scale = 2
    viewport.height = 410
    viewport.dispatchEvent(new Event("resize"))
    expect(hook.current).toBe(0)
  })

  it("sin visualViewport devuelve 0 y no lanza", () => {
    vi.stubGlobal("window", { innerHeight: 820 })
    expect(() => mount()).not.toThrow()
    expect(mount().current).toBe(0)
  })

  it("al desmontar deja de escuchar", () => {
    const viewport = fakeViewport(820)
    vi.stubGlobal("window", { innerHeight: 820, visualViewport: viewport })
    const hook = mount()
    hook.unmount()
    viewport.height = 420
    viewport.dispatchEvent(new Event("resize"))
    expect(hook.current).toBe(0)
  })
})
