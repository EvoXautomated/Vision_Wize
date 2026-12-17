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

/**
 * Lo que la pantalla que sale sigue montada: más que su salida (`stageOut`, 120 ms;
 * con «reducir movimiento», un fundido de 200 ms) y que el primer fotograma, que en un
 * cambio de pantalla puede tardar. Al acabar la salida se queda transparente e inerte:
 * quitarla antes cortaría la animación a medias.
 */
const EXIT_MS = 260

/** Lo que tarda el teclado en pantalla en terminar de abrirse: entonces se sabe qué queda a la vista. */
const KEYBOARD_MS = 280

/** Tipos de `<input>` que abren el teclado de letras o números. */
const TYPED = new Set(["text", "tel", "email", "search", "url", "number", "password"])

/** Un campo de texto que la persona puede enfocar (no el `<input>` oculto de un desplegable o una casilla). */
const isTyped = (el: EventTarget | null): el is HTMLInputElement =>
  el instanceof HTMLInputElement && TYPED.has(el.type) && el.tabIndex >= 0 && !el.disabled

/**
 * Una pantalla, centrada en el alto del escenario con márgenes automáticos (no
 * justify-center: si no cabe, lo de arriba sigue alcanzable). La bienvenida, con su
 * aro y su hueco de ilustración, ocupa el escenario entero y se centra ella.
 */
function Screen({ id }: { id: KioskStep }) {
  const Component = SCREENS[id]
  return (
    <div className={cn("flex w-full flex-col items-center", id === "welcome" ? "flex-1" : "my-auto")}>
      <Component />
    </div>
  )
}

/**
 * Escenario del registro: la pantalla viva entra por el lado que toca y la
 * anterior se queda montada (la misma, sin volver a montarse), inerte, mientras
 * sale. Al cambiar de pantalla el foco va a su título, sin abrir el teclado.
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
        {/*
          La que sale y la viva, hermanas por su clave: la que sale es la misma que se veía
          (no se vuelve a montar, así que no repite sus entradas ni pierde su estado); solo
          cambia de receta, deja de ocupar sitio y no recibe la barra de acciones.
        */}
        {(leaving === null || leaving === state.step ? [state.step] : [leaving, state.step]).map((id) => {
          const live = id === state.step
          return (
            <div
              key={id}
              ref={live ? stage : undefined}
              inert={!live}
              aria-hidden={!live || undefined}
              data-dir={state.dir}
              className={live ? cn(stageIn, "flex flex-1 flex-col items-center") : cn(stageOut, "pointer-events-none absolute inset-0 flex flex-col items-center")}
            >
              <StepBarContext value={live ? bar : null}>
                <Screen id={id} />
              </StepBarContext>
            </div>
          )
        })}
      </div>
      {n && <StepBar ref={setBar} />}
    </form>
  )
}
