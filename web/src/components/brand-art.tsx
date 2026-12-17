import { cn } from "@/lib/utils"

/** Un dibujo de la marca: un SVG en línea que ocupa su caja (`className="size-full"`). */
type Art = (props: { className?: string }) => React.ReactNode

/**
 * Ilustraciones de la marca, cuando el diseñador las entregue: cada una, un componente
 * con su SVG en línea (4:3 la de la bienvenida). Así heredan los colores de la marca:
 * `currentColor` es el oliva (`text-primary`) y cualquier otro tono se enlaza a su
 * variable (`var(--brand-gold)`…). Mientras tanto cada hueco no pinta nada, y la
 * pantalla que lo lleva ya lo tiene en su sitio: añadir el arte no mueve nada.
 */
const ART: { welcome: Art | null; empty: Art | null } = { welcome: null, empty: null }

/**
 * Capa decorativa de la bienvenida, detrás del texto (`-z-10`: el contenedor la
 * aísla con `relative isolate`): a la derecha en horizontal; abajo y a media
 * opacidad por debajo de `md`.
 */
function Welcome({ className }: { className?: string }) {
  const Drawing = ART.welcome
  if (!Drawing) return null
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute -z-10 aspect-[4/3] text-primary",
        "md:top-1/2 md:right-0 md:w-[min(42%,36rem)] md:-translate-y-1/2",
        "max-md:inset-x-0 max-md:bottom-0 max-md:mx-auto max-md:w-[min(90%,28rem)] max-md:opacity-50",
        className,
      )}
    >
      <Drawing className="size-full" />
    </span>
  )
}

/**
 * Dibujo de un estado vacío («Hoy», «Clientes»), 1:1, encima del título. Sin arte
 * no pinta nada ni deja hueco: el estado vacío está compuesto para verse terminado sin él.
 */
function Empty({ className }: { className?: string }) {
  const Drawing = ART.empty
  if (!Drawing) return null
  return (
    <span aria-hidden className={cn("pointer-events-none block aspect-square w-40 text-primary", className)}>
      <Drawing className="size-full" />
    </span>
  )
}

/**
 * <section className="relative isolate">
 *   <BrandArt.Welcome />
 *   …
 * </section>
 */
export const BrandArt = { Welcome, Empty }
