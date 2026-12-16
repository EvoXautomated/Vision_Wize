"use client"

import { useEffect } from "react"
import { stageIn, stageOut } from "@/components/ui/motion"
import { usePresence } from "@/lib/use-presence"
import { cn } from "@/lib/utils"
import { type KioskStep, useKioskFlow } from "./kiosk-context"
import { KioskContact } from "./kiosk-contact"
import { KioskDone } from "./kiosk-done"
import { KioskExtras } from "./kiosk-extras"
import { KioskName } from "./kiosk-name"
import { StepProgress } from "./kiosk-parts"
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

function Screen({ id }: { id: KioskStep }) {
  const Component = SCREENS[id]
  return <Component />
}

/**
 * Escenario del registro: la pantalla viva entra por el lado que toca y la
 * anterior se queda montada, inerte, mientras sale. Al cambiar de pantalla el
 * foco va a su título, sin abrir el teclado.
 */
export function KioskSteps() {
  const { state, meta: { status, stage } } = useKioskFlow()
  const { leaving } = usePresence(state.step, EXIT_MS)

  useEffect(() => {
    if (leaving === null) return
    stage.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true })
  }, [state.step, leaving, stage])

  if (status !== "ready") return null
  const n = FORM_STEP[state.step]

  return (
    <div className="flex w-full flex-1 flex-col items-center gap-6">
      {n && <StepProgress step={n} of={3} />}
      <div className="relative flex w-full flex-1 flex-col">
        {leaving !== null && (
          <div key={leaving} inert aria-hidden data-dir={state.dir} className={cn(stageOut, "pointer-events-none absolute inset-0 flex flex-col items-center justify-center")}>
            <Screen id={leaving} />
          </div>
        )}
        <div key={state.step} ref={stage} data-dir={state.dir} className={cn(stageIn, "flex flex-1 flex-col items-center justify-center")}>
          <Screen id={state.step} />
        </div>
      </div>
    </div>
  )
}
