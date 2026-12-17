"use client"

import { useEffect, useState } from "react"
import { BrandLogo } from "@/components/brand"
import { BrandArt } from "@/components/brand-art"
import { Button } from "@/components/ui/button"
import { crossFade, fadeIn, focusIn, press } from "@/components/ui/motion"
import { LOCALES, type Locale } from "@/i18n"
import { MESSAGES } from "@/i18n/dict"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"

/** Cada cuánto alternan el saludo y la frase entre español e inglés. */
const ALTERNATE_MS = 6000

/** El idioma que se ve ahora en lo que alterna: empieza en español. */
function useAlternating(): Locale {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setShown((i) => (i + 1) % LOCALES.length), ALTERNATE_MS)
    return () => clearInterval(timer)
  }, [])
  return LOCALES[shown]
}

/**
 * Un texto de la bienvenida en los dos idiomas, en la misma celda: se funden uno
 * en otro sin mover nada. El que no se ve no se lee (`aria-hidden`).
 */
function Alternate({ shown, text, className }: { shown: Locale; text: (l: Locale) => string; className?: string }) {
  return (
    <span className={cn("grid", className)}>
      {LOCALES.map((l) => (
        <span key={l} lang={l} aria-hidden={l !== shown || undefined} className={cn("col-start-1 row-start-1", crossFade, l === shown ? "opacity-100" : "opacity-0")}>
          {text(l)}
        </span>
      ))}
    </span>
  )
}

/**
 * Bienvenida, la pantalla en reposo: el logo de la marca en el centro, que se
 * enfoca (es el título: la cabecera no lo repite aquí), y un botón por idioma,
 * cada uno escrito en el suyo. El saludo y la frase alternan español e inglés.
 * El aura de detrás la pinta `KioskFlow.Aura`, a pantalla completa.
 */
export function KioskWelcome() {
  const { actions } = useKioskFlow()
  const shown = useAlternating()
  return (
    <section className="relative isolate flex w-full flex-1 flex-col items-center">
      <BrandArt.Welcome />
      {/* Márgenes automáticos: si no cabe (letra grande en un teléfono), lo de arriba sigue alcanzable. */}
      <div className="my-auto grid justify-items-center gap-12 py-6 text-center">
        <div className="grid justify-items-center gap-6">
          <Alternate shown={shown} text={(l) => MESSAGES[l].kiosk.welcome.greeting} className="text-kiosk text-muted-foreground" />
          <h1 tabIndex={-1} className={cn("outline-none", focusIn)}>
            <BrandLogo className="w-[min(78vw,30rem)]" />
          </h1>
          <Alternate shown={shown} text={(l) => MESSAGES[l].kiosk.welcome.tagline} className="text-kiosk text-muted-foreground" />
        </div>
        {/* Lo que se va a tocar no se mueve: entra solo con opacidad. Los dos botones, del mismo tamaño. */}
        <div className={cn("grid w-full auto-rows-fr gap-4 sm:auto-cols-fr sm:grid-flow-col", fadeIn)}>
          {LOCALES.map((l, i) => (
            <Button
              key={l}
              lang={l}
              size="lg"
              variant={i === 0 ? "default" : "outline"}
              className={cn("h-16 rounded-control px-8 text-xl", press)}
              onClick={() => actions.start(l)}
            >
              {MESSAGES[l].kiosk.welcome.start}
            </Button>
          ))}
        </div>
      </div>
    </section>
  )
}
