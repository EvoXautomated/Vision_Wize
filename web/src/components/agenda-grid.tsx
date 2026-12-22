"use client"

import { useEffect, useRef, useState } from "react"
import { useFormat, useT } from "@/i18n"
import { hourRange, layoutDay, toHHmm } from "@/lib/agenda"
import { localYmd } from "@/lib/format"
import type { Appointment, AppointmentStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Alto de una hora. Media hora son 44 px: lo que mide un objetivo táctil. */
const HOUR_PX = 88
/** Cada cuánto hay un hueco que se puede tocar para agendar. */
const SLOT_MIN = 30
/** Una cita muy corta se pinta al menos así de alta, para que quepa su texto. */
const MIN_BLOCK_MIN = 15
const px = (minutes: number) => (minutes / 60) * HOUR_PX

/** Fondos opacos (mezclados con la tarjeta) para que no se transparenten las líneas ni las citas vecinas. */
export const STATUS_STYLE: Record<Exclude<AppointmentStatus, "cancelled">, { block: string; dot: string }> = {
  scheduled: { block: "border-l-brand-gold bg-[color-mix(in_oklch,var(--brand-champagne)_26%,var(--card))]", dot: "bg-brand-gold" },
  confirmed: { block: "border-l-primary bg-[color-mix(in_oklch,var(--primary)_16%,var(--card))]", dot: "bg-primary" },
  arrived: { block: "border-l-success bg-[color-mix(in_oklch,var(--success)_16%,var(--card))]", dot: "bg-success" },
  no_show: { block: "border-l-destructive bg-[color-mix(in_oklch,var(--destructive)_12%,var(--card))]", dot: "bg-destructive" },
}

const minutesOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes()

/** La hora actual, al día cada minuto (para la línea de «ahora»). */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

/**
 * Agenda en rejilla horaria: las horas a la izquierda y una columna por día.
 * Cada cita es un bloque tan alto como dura; las que se pisan van lado a lado.
 * Tocar un hueco libre agenda a esa hora.
 */
export function AgendaGrid({ days, appointments, onOpen, onSlot, onDay }: {
  days: Date[]
  appointments: Appointment[]
  onOpen: (appointment: Appointment) => void
  /** Tocar un hueco libre. Sin esto (quien no puede agendar) los huecos no se tocan. */
  onSlot?: (ymd: string, hhmm: string) => void
  /** Tocar la cabecera de un día (en la semana, abre ese día). */
  onDay?: (ymd: string) => void
}) {
  const t = useT()
  const fmt = useFormat()
  const now = useNow()
  const today = localYmd(now)
  const scroller = useRef<HTMLDivElement>(null)

  const spans = appointments
    .filter((a) => a.status !== "cancelled")
    .map((a) => {
      const at = new Date(a.startsAt)
      const start = minutesOfDay(at)
      return { appointment: a, ymd: localYmd(at), start, end: Math.min(start + Math.max(a.durationMin, MIN_BLOCK_MIN), 1440) }
    })
  const [fromHour, toHour] = hourRange(spans)
  const hours = Array.from({ length: toHour - fromHour }, (_, i) => fromHour + i)
  const height = px(hours.length * 60)
  const columns = { gridTemplateColumns: `4.75rem repeat(${days.length}, minmax(0, 1fr))` }

  // Al abrir o cambiar de días, la rejilla baja hasta un poco antes de la hora actual.
  const firstDay = localYmd(days[0])
  const showsToday = days.some((d) => localYmd(d) === today)
  useEffect(() => {
    if (!scroller.current || !showsToday) return
    const at = new Date()
    scroller.current.scrollTop = Math.max(0, px(minutesOfDay(at) - fromHour * 60 - 60))
    // Solo al cambiar lo que se ve, no con cada cita nueva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstDay, days.length, showsToday])

  return (
    <div
      ref={scroller}
      data-slot="agenda-grid"
      className="max-h-[max(24rem,calc(100dvh-15rem))] overflow-y-auto overscroll-contain rounded-2xl border bg-card [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]"
    >
      <div className="sticky top-0 z-30 grid border-b bg-card/90 backdrop-blur-md" style={columns}>
        <span />
        {days.map((d) => {
          const ymd = localYmd(d)
          const count = spans.filter((s) => s.ymd === ymd).length
          const isToday = ymd === today
          const label = (
            <>
              <span className={cn("text-xs font-medium uppercase", isToday ? "text-primary" : "text-muted-foreground")}>{fmt.day(ymd, "weekdayShort")}</span>
              <span className={cn("flex size-9 items-center justify-center rounded-full text-base font-semibold tabular-nums transition-colors", isToday && "bg-primary text-primary-foreground")}>
                {d.getDate()}
              </span>
              <span className="sr-only">{t.agenda.dayCount(count)}</span>
            </>
          )
          const className = "flex min-w-0 flex-col items-center gap-0.5 py-2"
          return onDay ? (
            <button
              key={ymd}
              type="button"
              aria-label={t.agenda.openDay(fmt.day(ymd, "dayLong"), count)}
              onClick={() => onDay(ymd)}
              className={cn(className, "outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset")}
            >
              {label}
            </button>
          ) : (
            <div key={ymd} className={className}>{label}</div>
          )
        })}
      </div>

      <div className="grid" style={columns}>
        <div aria-hidden className="relative" style={{ height }}>
          {hours.map((h, i) => i > 0 && (
            <span key={h} className="absolute right-2 -translate-y-1/2 text-xs whitespace-nowrap text-muted-foreground tabular-nums" style={{ top: px(i * 60) }}>
              {fmt.clock(`${h}:00`)}
            </span>
          ))}
        </div>

        {days.map((d) => {
          const ymd = localYmd(d)
          const placed = layoutDay(spans.filter((s) => s.ymd === ymd), (s) => s)
          const nowAt = minutesOfDay(now) - fromHour * 60
          return (
            <section key={ymd} aria-label={fmt.day(ymd, "dayLong")} className={cn("relative", ymd === today && "bg-primary/[0.035]")} style={{ height }}>
              {Array.from({ length: (hours.length * 60) / SLOT_MIN }, (_, i) => {
                const hhmm = toHHmm(fromHour * 60 + i * SLOT_MIN)
                // Solo la línea de cada hora: la media hora sigue siendo un hueco que se toca, sin raya.
                const line = cn("absolute inset-x-0", i > 0 && (i * SLOT_MIN) % 60 === 0 && "border-t border-border")
                const style = { top: px(i * SLOT_MIN), height: px(SLOT_MIN) }
                return onSlot ? (
                  <button
                    key={hhmm}
                    type="button"
                    // Con el teclado se agenda desde «Nueva cita»: los huecos no entran en el orden de tabulación.
                    tabIndex={-1}
                    aria-label={t.agenda.slot(fmt.day(ymd, "dayLong"), fmt.clock(hhmm))}
                    onClick={() => onSlot(ymd, hhmm)}
                    className={cn(line, "outline-none transition-colors duration-150 hover:bg-primary/8 focus-visible:bg-primary/12 active:bg-primary/12")}
                    style={style}
                  />
                ) : (
                  <div key={hhmm} className={line} style={style} />
                )
              })}

              {placed.map(({ item: { appointment: a }, start, end, column, columns: of }) => {
                const blockHeight = px(end - start) - 2
                const status = t.common.appointment[a.status]
                const time = fmt.time(a.startsAt)
                return (
                  <button
                    key={a.id}
                    type="button"
                    aria-label={`${time}, ${a.client.fullName}, ${status}`}
                    onClick={() => onOpen(a)}
                    className={cn(
                      // El margen de desplazamiento evita que la cabecera fija tape la cita enfocada.
                      "absolute z-10 animate-in scroll-mt-20 overflow-hidden rounded-md border-l-[3px] px-1.5 text-left text-xs leading-tight outline-none duration-200 ease-out-soft fade-in-0 zoom-in-95",
                      "transition-[filter,box-shadow,scale] duration-instant hover:brightness-[0.97] focus-visible:ring-3 focus-visible:ring-ring/60 active:scale-[0.98]",
                      STATUS_STYLE[a.status as keyof typeof STATUS_STYLE].block,
                      blockHeight >= 40 && "py-1",
                    )}
                    style={{
                      top: px(start - fromHour * 60) + 1,
                      height: blockHeight,
                      left: `calc(${(column / of) * 100}% + 2px)`,
                      width: `calc(${100 / of}% - 4px)`,
                    }}
                  >
                    {blockHeight < 40 ? (
                      <span className="block truncate"><span className="font-semibold tabular-nums">{time}</span> {a.client.fullName}</span>
                    ) : (
                      <>
                        <span className="block truncate font-semibold tabular-nums">{time}{a.doctor ? ` · ${a.doctor.initials}` : ""}</span>
                        <span className="block truncate">{a.client.fullName}</span>
                      </>
                    )}
                    <span className={blockHeight >= 62 ? "block truncate text-muted-foreground" : "sr-only"}>{status}</span>
                  </button>
                )
              })}

              {ymd === today && nowAt >= 0 && nowAt <= hours.length * 60 && (
                <div aria-hidden className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-destructive" style={{ top: px(nowAt) }}>
                  <span className="absolute -top-[5px] -left-1 size-2 rounded-full bg-destructive" />
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
