/*
 * Recetas de movimiento con nombre. Los tiempos y las curvas son las
 * variables de theme.css; los fotogramas están en globals.css. Solo se anima
 * opacity, transform, filter (el enfoque) y stroke-dashoffset. Lo que pasa de
 * --dur-slow son las dos cuentas atrás (`drain`, `countdown`) y el saludo alterno.
 */

/** Respuesta al dedo: empieza al apoyar y se deshace al soltar o deslizar fuera. Con «reducir movimiento» no encoge. */
export const press = "transition-transform duration-instant ease-enter active:scale-[0.97] motion-reduce:active:scale-100"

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

/** Se asienta: de 1.08 a su tamaño, con opacidad, en --dur-slow. El aro de la bienvenida. */
export const settle = "motion-settle"

/** Barra que se vacía con `scaleX` 1 → 0, lineal; la duración la pone quien la usa con `animationDuration`. Con «reducir movimiento» se queda llena. */
export const drain = "motion-drain"

/** Anillo SVG que se vacía (requiere pathLength={1} y `animationDuration`; lineal). Con «reducir movimiento» se queda lleno. */
export const countdown = "motion-countdown"

/** Fundido lento entre dos textos que comparten sitio (el saludo alterno de la bienvenida): solo opacidad, 700 ms (200 ms con «reducir movimiento»). */
export const crossFade = "transition-opacity duration-700 ease-move motion-reduce:duration-quick"
