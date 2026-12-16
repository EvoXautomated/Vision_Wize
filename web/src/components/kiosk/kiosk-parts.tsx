"use client"

import { createContext, use, useCallback, useId } from "react"
import { createPortal } from "react-dom"
import { Input } from "@/components/ui/input"
import { useT } from "@/i18n"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"

/** Campos del registro: 56 px de alto y letra grande, para el dedo y sin lentes. */
export const bigField = "h-14 rounded-control bg-background px-4 text-lg md:text-lg"

/** Tamaño de los botones de las pantallas: `size="lg"` y un poco más, para el dedo. */
export const bigButton = "h-14 rounded-control px-4 text-lg sm:px-8"

/** Margen lateral del registro: la cabecera, lo que se desplaza y la barra acoplada lo comparten. */
export const gutter = "px-4 sm:px-10"

/**
 * El cuerpo de una pantalla. El `<form>` es el escenario entero (`KioskSteps`):
 * así los botones de la barra acoplada, que viven fuera de la tarjeta, la envían.
 */
export function StepForm({ children }: { children: React.ReactNode }) {
  return <div className="flex w-full justify-center">{children}</div>
}

/**
 * La tarjeta de una pantalla, con su título. El título recibe el foco al entrar
 * (`KioskSteps`) y, con el teclado abierto, se achica para dejar sitio a los campos.
 */
export function StepCard({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
  const { meta: { dock } } = useKioskFlow()
  return (
    <section className={cn("grid w-full max-w-2xl gap-6 rounded-sheet bg-card p-5 text-card-foreground shadow-raised ring-1 ring-foreground/5 sm:p-9", className)}>
      <h1 tabIndex={-1} className={cn("text-balance outline-none", dock.keyboard > 0 ? "text-xl font-semibold" : "text-step")}>{title}</h1>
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
 * Dónde van los botones de la pantalla viva: la barra acoplada (`StepBar`). La
 * pantalla que sale no la recibe, así que nunca hay dos juegos de botones.
 */
export const StepBarContext = createContext<HTMLElement | null>(null)

/**
 * Las acciones de una pantalla. El error del envío (si la API rechazó algo, se ve en
 * la pantalla a la que se volvió) queda al pie de la tarjeta, sin ocupar sitio mientras
 * está vacío: los botones no están debajo, así que nada salta. Los botones, secundario a
 * la izquierda y principal a la derecha, van a la barra acoplada al pie de la pantalla,
 * que sigue a la vista con el teclado abierto.
 */
export function StepActions({ children }: { children: React.ReactNode }) {
  const { state } = useKioskFlow()
  const bar = use(StepBarContext)
  return (
    <>
      <p role="alert" className="text-lg leading-6 text-destructive empty:-mt-6">{state.saveError}</p>
      {bar && createPortal(children, bar)}
    </>
  )
}

/**
 * La barra de acciones acoplada: fija al pie y, con el teclado abierto, justo encima
 * de él, con fondo translúcido y una línea arriba. Lo de detrás se desplaza por debajo
 * (`KioskFlow.Body` deja libre su alto, que se mide aquí). `ref` recibe el sitio donde
 * `StepActions` pone los botones.
 */
export function StepBar({ ref }: { ref: (el: HTMLDivElement | null) => void }) {
  const { meta: { dock } } = useKioskFlow()
  const { setBar } = dock
  // Estable: si cambiara en cada render, la limpieza (alto 0) y la medida se perseguirían.
  const measure = useCallback((el: HTMLDivElement) => {
    const observer = new ResizeObserver(([entry]) => setBar(Math.ceil(entry.borderBoxSize[0].blockSize)))
    observer.observe(el)
    return () => {
      observer.disconnect()
      setBar(0)
    }
  }, [setBar])
  return (
    <div
      ref={measure}
      className={cn(
        gutter,
        "fixed inset-x-0 z-10 border-t border-transparent bg-background/85 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xl transition-[border-color] duration-quick ease-move",
        dock.keyboard > 0 && "border-border",
      )}
      style={{ bottom: dock.keyboard }}
    >
      <div ref={ref} className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-3 *:last:ml-auto" />
    </div>
  )
}
