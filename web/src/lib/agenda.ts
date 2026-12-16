/*
 * Cuentas de la agenda en rejilla horaria: todo en minutos desde la medianoche
 * del día, sin fechas, para poder probarlo sin reloj ni zona horaria.
 */

export interface Span {
  /** Minutos desde la medianoche. */
  start: number
  end: number
}

export interface Placed<T> extends Span {
  item: T
  /** Columna dentro de su grupo de citas solapadas (0 = la de la izquierda). */
  column: number
  /** Columnas que tiene su grupo: el ancho de la cita es 1/columns. */
  columns: number
}

/**
 * Coloca las citas de un día: las que se pisan se reparten el ancho en
 * columnas, y las que no, ocupan todo el día. Una cita que acaba justo cuando
 * empieza otra no se pisa con ella.
 */
export function layoutDay<T>(items: readonly T[], span: (item: T) => Span): Placed<T>[] {
  const sorted = items
    .map((item) => ({ item, ...span(item) }))
    .sort((a, b) => a.start - b.start || b.end - a.end)

  const placed: Placed<T>[] = []
  let group: Placed<T>[] = []
  let columnEnds: number[] = []
  let groupEnd = -Infinity
  const closeGroup = () => {
    for (const p of group) p.columns = columnEnds.length
    group = []
    columnEnds = []
  }

  for (const s of sorted) {
    if (s.start >= groupEnd) closeGroup()
    let column = columnEnds.findIndex((end) => end <= s.start)
    if (column === -1) column = columnEnds.length
    columnEnds[column] = s.end
    groupEnd = Math.max(groupEnd, s.end)
    const p: Placed<T> = { ...s, column, columns: 1 }
    group.push(p)
    placed.push(p)
  }
  closeGroup()
  return placed
}

/**
 * Horas que enseña la rejilla: el horario base, ampliado a horas enteras si
 * hay citas antes o después.
 */
export function hourRange(spans: readonly Span[], base: readonly [number, number] = [8, 20]): [number, number] {
  let [from, to] = base
  for (const s of spans) {
    from = Math.min(from, Math.floor(s.start / 60))
    to = Math.max(to, Math.ceil(s.end / 60))
  }
  return [Math.max(0, from), Math.min(24, to)]
}

/** "16:30" → 990 */
export function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number)
  return h * 60 + m
}

/** 990 → "16:30" */
export function toHHmm(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
}

/** Las horas del día de `step` en `step` minutos: "00:00", "00:15"… */
export function timeSlots(step = 15): string[] {
  return Array.from({ length: Math.floor(1440 / step) }, (_, i) => toHHmm(i * step))
}

/** El siguiente hueco de `step` minutos a partir de una hora, sin pasar de medianoche. */
export function nextSlot(minutes: number, step = 15) {
  return Math.min(Math.ceil(minutes / step) * step, 1440 - step)
}
