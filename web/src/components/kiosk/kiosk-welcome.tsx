"use client"

import { ArrowRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n"
import { cn } from "@/lib/utils"
import { useKioskStep } from "./kiosk-context"
import { bigButton } from "./kiosk-parts"

/** Bienvenida: el nombre de la óptica y un solo botón. El idioma se elige en la cabecera. */
export function KioskWelcome() {
  const ctx = useKioskStep("welcome")
  const t = useT().kiosk
  if (!ctx) return null
  return (
    <section className="flex flex-col items-center gap-10 text-center">
      <div className="grid gap-4">
        <h1 className="text-5xl font-semibold tracking-tight text-balance break-words" translate="no">{ctx.meta.config?.shop}</h1>
        <p className="text-2xl text-muted-foreground text-pretty">{t.welcome.tagline}</p>
      </div>
      <Button size="lg" className={cn(bigButton, "h-16 px-12 text-xl")} onClick={ctx.actions.start}>
        {t.welcome.start} <ArrowRightIcon aria-hidden className="size-5" />
      </Button>
    </section>
  )
}
