"use client"

import { useT } from "@/i18n"
import { cn } from "@/lib/utils"

/** Campos del quiosco: más altos y con letra más grande que en la app del equipo. */
export const bigField = "h-14 rounded-xl px-4 text-lg md:text-lg"
/** Etiquetas de `FormField` a tamaño de lectura cómoda. */
export const bigLabel = "gap-2 [&>label]:text-base"

/** Título del paso y su indicador («Paso 1 de 2»), con una barra que se llena. */
export function StepHeader({ title, step, of = 2 }: { title: string; step: number; of?: number }) {
  const t = useT().kiosk
  return (
    <header className="flex items-end justify-between gap-6">
      <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
      <div className="grid shrink-0 justify-items-end gap-2">
        <p className="text-base text-muted-foreground tabular-nums">{t.step(step, of)}</p>
        <div aria-hidden className="flex gap-1.5">
          {Array.from({ length: of }, (_, i) => (
            <span key={i} className={cn("h-1.5 w-10 rounded-full", i < step ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
      </div>
    </header>
  )
}

/** Fila de botones al pie de un paso: el secundario a la izquierda y el principal a la derecha. */
export function StepActions({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-4 pt-2">{children}</div>
}

/** Tamaño de los botones de los pasos: `size="lg"` y un poco más, para el dedo. */
export const bigButton = "h-14 rounded-xl px-8 text-lg"
