"use client"

import { Button } from "@/components/ui/button"
import { LOCALES, useT } from "@/i18n"
import { MESSAGES } from "@/i18n/dict"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"
import { bigButton } from "./kiosk-parts"

/** Bienvenida: el nombre de la óptica y un botón por idioma, cada uno escrito en el suyo. */
export function KioskWelcome() {
  const { meta, actions } = useKioskFlow()
  const t = useT().kiosk
  return (
    <section className="flex flex-col items-center gap-10 text-center">
      <div className="grid gap-4">
        <h1 tabIndex={-1} className="text-5xl font-semibold tracking-tight text-balance break-words outline-none" translate="no">{meta.config?.shop}</h1>
        <p className="text-2xl text-muted-foreground text-pretty">{t.welcome.tagline}</p>
      </div>
      <div className="grid w-full max-w-2xl gap-4 sm:grid-cols-2">
        {LOCALES.map((l, i) => (
          <Button key={l} lang={l} size="lg" variant={i === 0 ? "default" : "outline"} className={cn(bigButton, "h-16 px-8 text-xl")} onClick={() => actions.start(l)}>
            {MESSAGES[l].kiosk.welcome.start}
          </Button>
        ))}
      </div>
    </section>
  )
}
