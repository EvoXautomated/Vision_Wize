"use client"

import { createContext, use, useId } from "react"
import { Input } from "@/components/ui/input"
import { useT } from "@/i18n"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"

/** Campos del registro: 56 px de alto y letra grande, para el dedo y sin lentes. */
export const bigField = "h-14 rounded-control bg-background px-4 text-lg md:text-lg"

/** Tamaño de los botones de las pantallas: `size="lg"` y un poco más, para el dedo. */
export const bigButton = "h-14 rounded-control px-6 text-lg sm:px-8"

/** El formulario de una pantalla: enviarlo (botón principal o Intro) es `next`. */
export function StepForm({ children }: { children: React.ReactNode }) {
  const { actions } = useKioskFlow()
  return (
    <form
      noValidate
      className="flex w-full justify-center"
      onSubmit={(e) => {
        e.preventDefault()
        actions.next()
      }}
    >
      {children}
    </form>
  )
}

/** La tarjeta de una pantalla, con su título. El título recibe el foco al entrar (`KioskSteps`). */
export function StepCard({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("grid w-full max-w-2xl gap-6 rounded-sheet bg-card p-5 text-card-foreground shadow-raised ring-1 ring-foreground/5 sm:p-9", className)}>
      <h1 tabIndex={-1} className="text-step text-balance outline-none">{title}</h1>
      {children}
    </section>
  )
}

/** Lo que el control de un `StepField` necesita para quedar unido a su etiqueta y a su error. */
interface StepFieldValue {
  id: string
  labelId: string
  invalid: boolean
  /** Ids que describen el control (el error, si lo hay). */
  describedBy: string | undefined
}

const StepFieldContext = createContext<StepFieldValue | null>(null)

/** Las props de accesibilidad del control de un `StepField`, para ponerlas en él. */
export function useStepField() {
  const ctx = use(StepFieldContext)
  if (!ctx) throw new Error("useStepField fuera de StepField")
  return ctx
}

/**
 * Etiqueta (con la nota «Opcional» a la derecha si la hay), el control y el
 * hueco del error, siempre reservado: nada salta cuando el error aparece.
 */
export function StepField({ label, note, error, children }: { label: string; note?: string; error?: string; children: React.ReactNode }) {
  const id = useId()
  const errorId = `${id}-error`
  const value: StepFieldValue = { id, labelId: `${id}-label`, invalid: !!error, describedBy: error ? errorId : undefined }
  return (
    <StepFieldContext value={value}>
      <div className="grid min-w-0 content-start gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <label id={value.labelId} htmlFor={id} className="text-lg leading-6 font-medium">{label}</label>
          {note && <span className="text-lg leading-6 text-muted-foreground">{note}</span>}
        </div>
        {children}
        <p id={errorId} role="alert" className="min-h-6 text-lg leading-6 text-destructive">{error}</p>
      </div>
    </StepFieldContext>
  )
}

/** Campo de texto de un `StepField`. Sin autocompletar ni autocorregir: el iPad lo usa un cliente tras otro. */
export function StepInput(props: Omit<React.ComponentProps<typeof Input>, "id" | "aria-invalid" | "aria-describedby">) {
  const field = useStepField()
  return (
    <Input
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      {...props}
      id={field.id}
      aria-invalid={field.invalid || undefined}
      aria-describedby={field.describedBy}
      className={cn(bigField, props.className)}
    />
  )
}

/** La barra de progreso de las tres pantallas: se llena con `scaleX`. */
export function StepProgress({ step, of }: { step: number; of: number }) {
  const t = useT().kiosk
  return (
    <div
      role="progressbar"
      aria-label={t.step(step, of)}
      aria-valuemin={1}
      aria-valuemax={of}
      aria-valuenow={step}
      className="h-1.5 w-full max-w-4xl shrink-0 overflow-hidden rounded-full bg-muted"
    >
      <div
        className="h-full origin-left rounded-full bg-primary transition-transform duration-base ease-move"
        style={{ transform: `scaleX(${step / of})` }}
      />
    </div>
  )
}

/**
 * Pie de la tarjeta: el error del envío (si la API rechazó algo, se ve en la pantalla
 * a la que se volvió; el hueco está siempre reservado) y la fila de botones, con el
 * secundario a la izquierda y el principal a la derecha.
 */
export function StepActions({ children }: { children: React.ReactNode }) {
  const { state } = useKioskFlow()
  return (
    <div className="grid gap-2">
      <p role="alert" className="min-h-6 text-lg leading-6 text-destructive">{state.saveError}</p>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">{children}</div>
    </div>
  )
}
