"use client"

import { useEffect, useRef, useState } from "react"
import { stageIn, stageOut } from "@/components/ui/motion"
import { usePresence } from "@/lib/use-presence"
import { cn } from "@/lib/utils"
import { type KioskStep, useKioskFlow } from "./kiosk-context"
import { KioskContact } from "./kiosk-contact"
import { KioskDone } from "./kiosk-done"
import { KioskExtras } from "./kiosk-extras"
import { KioskName } from "./kiosk-name"
import { StepBar, StepBarContext, StepProgress } from "./kiosk-parts"
import { KioskWelcome } from "./kiosk-welcome"

/** Qué pinta cada pantalla. */
const SCREENS: Record<KioskStep, () => React.ReactNode> = {
  welcome: KioskWelcome,
  name: KioskName,
  contact: KioskContact,
  extras: KioskExtras,
  done: KioskDone,
}

/** Número de cada pantalla con campos, para la barra de progreso. */
const FORM_STEP: Partial<Record<KioskStep, number>> = { name: 1, contact: 2, extras: 3 }

/** Lo que tarda en irse la pantalla que sale (`stageOut` dura --dur-instant, 120 ms). */
const EXIT_MS = 140

/** Lo que tarda el teclado en pantalla en terminar de abrirse: entonces se sabe qué queda a la vista. */
const KEYBOARD_MS = 280

/** Tipos de `<input>` que abren el teclado de letras o números. */
const TYPED = new Set(["text", "tel", "email", "search", "url", "number", "password"])

/** Un campo de texto que la persona puede enfocar (no el `<input>` oculto de un desplegable o una casilla). */
const isTyped = (el: EventTarget | null): el is HTMLInputElement =>
  el instanceof HTMLInputElement && TYPED.has(el.type) && el.tabIndex >= 0 && !el.disabled

function Screen({ id }: { id: KioskStep }) {
  const Component = SCREENS[id]
  return <Component />
}

/**
 * Escenario del registro: la pantalla viva entra por el lado que toca y la
 * anterior se queda montada, inerte, mientras sale. Al cambiar de pantalla el
 * foco va a su título, sin abrir el teclado.
 *
 * Es también el formulario: enviarlo (el botón principal de la barra acoplada)
 * es `next`. Intro en un campo de texto no envía: salta al siguiente campo de la
 * pantalla y, en el último, quita el foco (y cierra el teclado). Al enfocar un
 * campo, cuando el teclado ya está abierto, se centra en lo que queda a la vista.
 */
export function KioskSteps() {
  const { state, actions, meta: { status, stage, scroller } } = useKioskFlow()
  const { leaving } = usePresence(state.step, EXIT_MS)
  const [bar, setBar] = useState<HTMLDivElement | null>(null)
  const reveal = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    if (leaving === null) return
    stage.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true })
    scroller.current?.scrollTo({ top: 0 })
  }, [state.step, leaving, stage, scroller])

  useEffect(() => () => clearTimeout(reveal.current), [])

  if (status !== "ready") return null
  const n = FORM_STEP[state.step]

  const onKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || !isTyped(e.target)) return
    e.preventDefault()
    const fields = [...(stage.current?.querySelectorAll("input") ?? [])].filter(isTyped)
    const after = fields[fields.indexOf(e.target) + 1]
    if (after) after.focus()
    else e.target.blur()
  }

  const onFocus = (e: React.FocusEvent<HTMLFormElement>) => {
    const field = e.target
    if (!isTyped(field)) return
    clearTimeout(reveal.current)
    reveal.current = setTimeout(() => {
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches
      field.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" })
    }, KEYBOARD_MS)
  }

  return (
    <form
      noValidate
      className="flex w-full flex-1 flex-col items-center gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        actions.next()
      }}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={() => clearTimeout(reveal.current)}
    >
      {n && <StepProgress step={n} of={3} />}
      <div className="relative flex w-full flex-1 flex-col">
        {leaving !== null && (
          <div key={leaving} inert aria-hidden data-dir={state.dir} className={cn(stageOut, "pointer-events-none absolute inset-0 flex flex-col items-center")}>
            <div className="my-auto flex w-full flex-col items-center">
              <Screen id={leaving} />
            </div>
          </div>
        )}
        <div key={state.step} ref={stage} data-dir={state.dir} className={cn(stageIn, "flex flex-1 flex-col items-center")}>
          {/* Márgenes automáticos, no justify-center: si no cabe, lo de arriba sigue alcanzable. */}
          <div className="my-auto flex w-full flex-col items-center">
            <StepBarContext value={bar}>
              <Screen id={state.step} />
            </StepBarContext>
          </div>
        </div>
      </div>
      {n && <StepBar ref={setBar} />}
    </form>
  )
}
