"use client"

import { useEffect, useState } from "react"
import { BrandArt } from "@/components/brand-art"
import { Button } from "@/components/ui/button"
import { crossFade, fadeIn, focusIn, press, settle } from "@/components/ui/motion"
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
 * El aro de «lente», detrás de todo (`-z-10` dentro de la bienvenida): se asienta al
 * entrar. Desde `sm` rodea la pantalla entera: lo más alto que cabe hasta 38rem, el
 * 92 % de la bienvenida (que no cuenta la cabecera ni «Personal»: es el 82 % del alto
 * útil, como en el prototipo) y nunca más ancho que ella. En un teléfono no caben
 * dentro los botones apilados: rodea solo el saludo, el nombre y la frase.
 */
function Lens() {
  return (
    <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 -z-10 aspect-square h-[min(92%,38rem,92vw)] -translate-x-1/2 -translate-y-1/2 max-sm:h-[min(76vw,22rem)]">
      <span className={cn("lens block size-full", settle)} />
    </span>
  )
}

/**
 * Bienvenida, la pantalla en reposo: el aro, el nombre de la óptica que se enfoca
 * y un botón por idioma, cada uno escrito en el suyo. El saludo y la frase
 * alternan español e inglés.
 */
export function KioskWelcome() {
  const { meta, actions } = useKioskFlow()
  const shown = useAlternating()
  return (
    <section className="relative isolate flex w-full flex-1 flex-col items-center">
      <BrandArt.Welcome />
      {/* Márgenes automáticos: si no cabe (letra grande en un teléfono), lo de arriba sigue alcanzable. */}
      <div className="my-auto grid justify-items-center gap-10 py-6 text-center max-sm:gap-24">
        {/* En un teléfono, el aro se centra aquí (y los botones quedan debajo, fuera); desde `sm`, en la bienvenida. */}
        <div className="grid justify-items-center gap-4 max-sm:relative">
          <Lens />
          <Alternate shown={shown} text={(l) => MESSAGES[l].kiosk.welcome.greeting} className="text-kiosk text-muted-foreground" />
          <h1 tabIndex={-1} className={cn("text-display text-balance break-words outline-none", focusIn)} translate="no">
            {meta.config?.shop}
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
