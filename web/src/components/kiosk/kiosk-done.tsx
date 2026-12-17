"use client"

import { useEffect, useEffectEvent, useState } from "react"
import { draw, drain, fadeIn, focusIn } from "@/components/ui/motion"
import { MESSAGES } from "@/i18n/dict"
import { IDLE } from "@/lib/use-idle-reset"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"

/**
 * Gracias: el mismo mensaje sea cliente nuevo o no. Vuelve sola a la bienvenida
 * a los 8 s, que cuenta la línea de abajo al vaciarse. Guarda al montarse el nombre
 * y el idioma con que se dan las gracias: mientras sale (es la misma pantalla, no
 * se vuelve a montar) el reinicio ya los ha borrado del estado y aquí no cambian.
 *
 * Los retrasos van en línea: las recetas fijan `animation` entera fuera de las capas
 * de Tailwind, y una utilidad `[animation-delay:…]` perdería contra ellas.
 */
export function KioskDone() {
  const { state, actions } = useKioskFlow()
  const [thanks] = useState(() => state.thanks)
  const lang = thanks?.locale ?? state.locale
  const t = MESSAGES[lang].kiosk.done
  const reset = useEffectEvent(actions.reset)

  useEffect(() => {
    const timer = setTimeout(() => reset(), IDLE.doneMs)
    return () => clearTimeout(timer)
  }, [])

  return (
    <section role="status" lang={lang} className="flex flex-col items-center gap-8 text-center">
      <span className={cn("flex size-24 items-center justify-center rounded-full bg-success/15 text-success", fadeIn)}>
        <svg aria-hidden viewBox="0 0 24 24" className="size-12" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <path className={draw} style={{ animationDelay: "160ms" }} pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <div className="grid gap-4">
        <h1 tabIndex={-1} className={cn("text-display text-balance break-words outline-none", focusIn)} style={{ animationDelay: "150ms" }}>
          {t.thanks(thanks?.name ?? "")}
        </h1>
        <p className="text-kiosk text-muted-foreground text-pretty">{t.body}</p>
      </div>
      {/* Lo que falta para volver a la bienvenida. Con «reducir movimiento», quieta. */}
      <span aria-hidden className="h-1 w-40 overflow-hidden rounded-full bg-muted">
        <span className={cn("block h-full rounded-full bg-primary/50", drain)} style={{ animationDuration: `${IDLE.doneMs}ms` }} />
      </span>
    </section>
  )
}
