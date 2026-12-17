"use client"

import { useEffect, useRef } from "react"
import { breathe, drift, fadeIn } from "@/components/ui/motion"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"

/**
 * El aura del registro, detrás de todo (`-z-10` dentro de `main`): tres manchas de
 * luz con los tonos de la marca que derivan despacio por los bordes, y una cuarta
 * que sigue al dedo con retraso; las otras se apartan un poco hacia el lado contrario.
 * Solo en la bienvenida y en «Gracias»: detrás de un formulario distraería, así que
 * allí no se monta (una animación sin fin oculta gastaría batería para nada).
 *
 * Es adorno: no recibe toques ni se lee. Con «reducir movimiento» se queda quieta
 * y con contraste alto no se pinta (globals.css).
 */
export function KioskAura() {
  const { state, meta: { status } } = useKioskFlow()
  const ref = useRef<HTMLDivElement>(null)
  const shown = status === "ready" && (state.step === "welcome" || state.step === "done")

  useEffect(() => {
    const el = ref.current
    if (!shown || !el || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    // De -1 a 1 desde el centro de la pantalla; la transición de CSS pone el retraso.
    const follow = (e: PointerEvent) => {
      el.style.setProperty("--aura-x", ((e.clientX / innerWidth) * 2 - 1).toFixed(3))
      el.style.setProperty("--aura-y", ((e.clientY / innerHeight) * 2 - 1).toFixed(3))
    }
    addEventListener("pointermove", follow, { passive: true })
    addEventListener("pointerdown", follow, { passive: true })
    return () => {
      removeEventListener("pointermove", follow)
      removeEventListener("pointerdown", follow)
    }
  }, [shown])

  if (!shown) return null
  return (
    <div ref={ref} aria-hidden className={cn("aura pointer-events-none absolute inset-0 -z-10 overflow-hidden", fadeIn)}>
      <span className="aura-blob -top-[25vmax] -left-[20vmax] size-[70vmax] [--aura-pull:-3vmax] [--aura-tone:var(--aura-gold)]">
        <span className={drift} />
      </span>
      <span className="aura-blob -right-[15vmax] -bottom-[22vmax] size-[60vmax] [--aura-pull:-4vmax] [--aura-tone:var(--aura-olive)]">
        <span className={drift} data-drift="b" />
      </span>
      <span className="aura-blob -top-[18vmax] -right-[12vmax] size-[44vmax] [--aura-pull:-2vmax] [--aura-tone:var(--aura-light)]">
        <span className={drift} data-drift="c" />
      </span>
      {/* La que sigue al dedo: centrada, y `--aura-pull` de media pantalla la lleva hasta él. */}
      <span className="aura-blob top-1/2 left-1/2 -mt-[24vmin] -ml-[24vmin] size-[48vmin] [--aura-pull-x:50vw] [--aura-pull-y:50vh] [--aura-tone:var(--aura-light)]">
        <span className={breathe} />
      </span>
    </div>
  )
}
