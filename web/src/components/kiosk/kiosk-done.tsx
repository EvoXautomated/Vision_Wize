"use client"

import { CheckIcon } from "lucide-react"
import { useEffect, useEffectEvent } from "react"
import { useT } from "@/i18n"
import { IDLE } from "@/lib/use-idle-reset"
import { useKioskFlow } from "./kiosk-context"

/** Gracias: el mismo mensaje sea cliente nuevo o no. Vuelve sola a la bienvenida. */
export function KioskDone() {
  const t = useT().kiosk.done
  const { state: { name }, actions } = useKioskFlow()
  const reset = useEffectEvent(actions.reset)

  useEffect(() => {
    const timer = setTimeout(() => reset(), IDLE.doneMs)
    return () => clearTimeout(timer)
  }, [])

  return (
    <section role="status" className="flex flex-col items-center gap-8 text-center">
      <span className="flex size-24 items-center justify-center rounded-full bg-success/15 text-success motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:fade-in-0 motion-safe:duration-300">
        <CheckIcon aria-hidden className="size-12" strokeWidth={2.5} />
      </span>
      <div className="grid gap-4">
        <h1 tabIndex={-1} className="outline-none text-5xl font-semibold tracking-tight text-balance break-words">{t.thanks(name)}</h1>
        <p className="text-2xl text-muted-foreground text-pretty">{t.body}</p>
      </div>
    </section>
  )
}
