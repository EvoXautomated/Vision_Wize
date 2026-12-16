/*
 * Recetas de movimiento con nombre. Los tiempos y las curvas son las
 * variables de theme.css; los fotogramas están en globals.css. Solo se anima
 * opacity, transform, filter (el enfoque) y stroke-dashoffset.
 */

/** Respuesta al dedo: empieza al apoyar y se deshace al soltar o deslizar fuera. */
export const press = "transition-transform duration-instant ease-enter active:scale-[0.97]"

/** El enfoque: de borroso (14px, opacidad 0.3) a nítido en --dur-slow. Solo bienvenida y «Gracias». */
export const focusIn = "motion-focus-in"

/** Entra solo con opacidad en --dur-base: para lo que se va a tocar. */
export const fadeIn = "motion-fade-in"

/** Pantalla que entra del escenario: 24 px en horizontal según `data-dir="forward" | "back"`, retraso 60 ms. */
export const stageIn = "motion-stage-in"

/** Pantalla que sale del escenario: 16 px hacia el lado contrario, rápido. */
export const stageOut = "motion-stage-out"

/** Trazo SVG que se dibuja (requiere pathLength={1}). */
export const draw = "motion-draw"
