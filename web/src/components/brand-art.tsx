import { cn } from "@/lib/utils"

/**
 * Ilustraciones de la marca, cuando el diseñador las entregue (una imagen 4:3 en
 * `public/brand/`). Mientras tanto cada hueco no pinta nada, y la pantalla que lo
 * lleva ya lo tiene en su sitio: añadir el arte no mueve nada.
 */
const ART: { welcome: string | null } = { welcome: null }

/**
 * Capa decorativa de la bienvenida, detrás del texto: a la derecha en horizontal;
 * abajo y a media opacidad por debajo de `md`. Va dentro de un contenedor `relative`.
 */
function Welcome({ className }: { className?: string }) {
  const src = ART.welcome
  if (!src) return null
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute aspect-[4/3] bg-contain bg-center bg-no-repeat",
        "md:top-1/2 md:right-0 md:w-[min(42%,36rem)] md:-translate-y-1/2",
        "max-md:inset-x-0 max-md:bottom-0 max-md:mx-auto max-md:w-[min(90%,28rem)] max-md:opacity-50",
        className,
      )}
      style={{ backgroundImage: `url(${src})` }}
    />
  )
}

/**
 * <section className="relative">
 *   <BrandArt.Welcome />
 *   …
 * </section>
 */
export const BrandArt = { Welcome }
