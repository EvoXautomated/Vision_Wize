/*
 * Aspecto y movimiento comunes de lo que flota sobre la página (desplegables,
 * menús y popovers), para que todo abra y cierre igual.
 */

/** Superficie translúcida con desenfoque, borde fino y sombra en dos capas. */
export const popupSurface =
  "bg-popover/85 text-popover-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06),0_12px_32px_-8px_rgb(0_0_0/0.22)] ring-1 ring-foreground/10 outline-hidden backdrop-blur-xl backdrop-saturate-150"

/**
 * Sale desde su disparador con escala y opacidad (200 ms) y se va más deprisa
 * (120 ms). Son transiciones, no animaciones con fotogramas: si se cierra a
 * medio abrir, da la vuelta desde donde esté.
 */
export const popupMotion =
  "origin-(--transform-origin) transition-[opacity,scale,translate] duration-200 ease-out-soft will-change-[opacity,scale] data-starting-style:scale-[0.94] data-starting-style:opacity-0 data-[side=bottom]:data-starting-style:-translate-y-1.5 data-[side=top]:data-starting-style:translate-y-1.5 data-[side=right]:data-starting-style:-translate-x-1.5 data-[side=left]:data-starting-style:translate-x-1.5 data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-ending-style:duration-120 data-ending-style:ease-in"
