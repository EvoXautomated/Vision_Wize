import { cn } from "@/lib/utils"

const NAME = "Vision Wize Optical"

/*
 * El logo es un PNG de un solo tono: se usa como máscara para pintarlo con el
 * color del tema (oro sobre claro, champán sobre oscuro) o con `text-*`.
 */
const mask = "[mask-position:center] [mask-repeat:no-repeat] [mask-size:contain]"

/** Logo completo, con «Optical» debajo. Para el acceso y superficies amplias. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label={NAME}
      className={cn("block aspect-[1200/234] bg-brand-logo [mask-image:url(/brand/logo.png)]", mask, className)}
    />
  )
}

/** Solo «Vision Wize», legible en tamaños pequeños (cabecera). */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label={NAME}
      className={cn("block aspect-[1200/157] bg-brand-logo [mask-image:url(/brand/wordmark.png)]", mask, className)}
    />
  )
}

/** La «Z» en espiral sobre el oliva de la marca, como en la tarjeta de la tienda. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label={NAME}
      className={cn("flex size-9 items-center justify-center rounded-xl bg-brand-olive shadow-sm", className)}
    >
      <span aria-hidden className={cn("block h-[58%] aspect-[210/236] bg-[oklch(0.93_0.045_85)] [mask-image:url(/brand/mark.png)]", mask)} />
    </span>
  )
}
