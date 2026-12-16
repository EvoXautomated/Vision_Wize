"use client"

import {
  addDays, addMonths, addYears, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO,
  setMonth, setYear, startOfMonth, startOfWeek,
} from "date-fns"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { useDateLocale, useT } from "@/i18n"
import { localYmd } from "@/lib/format"
import { cn } from "@/lib/utils"

/** La semana empieza en lunes en toda la app (igual que la agenda). */
const WEEK = { weekStartsOn: 1 } as const
const YEARS_PER_PAGE = 20
const BIRTH_YEARS_BACK = 30

type View = "days" | "months" | "years"

const cell =
  "flex items-center justify-center rounded-lg text-sm tabular-nums outline-none transition-[background-color,color,scale] duration-150 ease-out select-none hover:bg-accent active:scale-95 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-35"
const cellSelected = "bg-primary font-semibold text-primary-foreground shadow-sm shadow-primary/25 hover:bg-primary"

/**
 * Calendario de un mes para elegir un día. Las fechas son de calendario
 * ("2026-11-22"), sin hora ni zona. Tocar el título sube a la lista de meses y
 * luego a la de años, para llegar rápido a una fecha lejana (un cumpleaños).
 *
 * Teclado: flechas para moverse por días y semanas, Inicio/Fin para los
 * extremos de la semana y Re Pág/Av Pág para cambiar de mes.
 */
export function Calendar({ value, onSelect, min, max, startView = "days", autoFocus, className }: {
  value?: string
  onSelect: (ymd: string) => void
  min?: string
  max?: string
  /** Con qué vista abre cuando aún no hay fecha elegida. */
  startView?: View
  /** Lleva el foco al día elegido (o a hoy) al abrirse. */
  autoFocus?: boolean
  className?: string
}) {
  const t = useT().common.calendar
  const locale = useDateLocale()
  const today = localYmd()
  // Sin fecha elegida, se abre en hoy (si hoy queda fuera del rango, en el límite). Por años
  // se abre una generación atrás: es para cumpleaños, y así casi todos caen a un toque.
  const origin = startView === "years" ? localYmd(addYears(new Date(), -BIRTH_YEARS_BACK)) : today
  const start = value || (max && origin > max ? max : min && origin < min ? min : origin)
  const chosen = value ? parseISO(value) : null
  const [focused, setFocused] = useState(start)
  const [view, setView] = useState<View>(value ? "days" : startView)
  // De qué lado entra el mes al cambiar: se ve hacia dónde se avanza.
  const [slide, setSlide] = useState<"left" | "right" | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const moveFocus = useRef(autoFocus ?? false)

  const month = startOfMonth(parseISO(focused))
  const allowed = (ymd: string) => (!min || ymd >= min) && (!max || ymd <= max)
  const clamp = (ymd: string) => (min && ymd < min ? min : max && ymd > max ? max : ymd)

  useEffect(() => {
    if (!moveFocus.current) return
    moveFocus.current = false
    grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
  }, [focused, view])

  function go(to: Date, opts: { focus?: boolean } = {}) {
    const next = clamp(localYmd(to))
    if (next === focused) return
    const nextMonth = startOfMonth(parseISO(next))
    setSlide(nextMonth > month ? "right" : nextMonth < month ? "left" : null)
    moveFocus.current = opts.focus ?? false
    setFocused(next)
  }

  function onDayKey(e: React.KeyboardEvent) {
    const at = parseISO(focused)
    const to =
      e.key === "ArrowLeft" ? addDays(at, -1)
      : e.key === "ArrowRight" ? addDays(at, 1)
      : e.key === "ArrowUp" ? addDays(at, -7)
      : e.key === "ArrowDown" ? addDays(at, 7)
      : e.key === "Home" ? startOfWeek(at, WEEK)
      : e.key === "End" ? endOfWeek(at, WEEK)
      : e.key === "PageUp" ? addMonths(at, -1)
      : e.key === "PageDown" ? addMonths(at, 1)
      : null
    if (!to) return
    e.preventDefault()
    go(to, { focus: true })
  }

  const year = month.getFullYear()
  const pageStart = Math.floor(year / YEARS_PER_PAGE) * YEARS_PER_PAGE
  const step = (dir: 1 | -1) =>
    go(view === "days" ? addMonths(month, dir) : addYears(parseISO(focused), dir * (view === "months" ? 1 : YEARS_PER_PAGE)))
  const [previous, next] =
    view === "days" ? [t.previousMonth, t.nextMonth] : view === "months" ? [t.previousYear, t.nextYear] : [t.previousYears, t.nextYears]
  const title =
    view === "days" ? format(month, "LLLL yyyy", { locale }) : view === "months" ? String(year) : `${pageStart} – ${pageStart + YEARS_PER_PAGE - 1}`

  const weeks = eachDayOfInterval({ start: startOfWeek(month, WEEK), end: endOfWeek(endOfMonth(month), WEEK) })
  const animate = cn("animate-in duration-200 ease-out-soft fade-in-0", slide === "right" && "slide-in-from-right-3", slide === "left" && "slide-in-from-left-3")

  return (
    <div data-slot="calendar" className={cn("w-77", className)}>
      <div className="mb-2 flex items-center gap-1">
        {view === "years" ? (
          <span className="flex h-11 flex-1 items-center px-3 text-[0.95rem] font-semibold tabular-nums">{title}</span>
        ) : (
          <Button
            variant="ghost"
            size="lg"
            className="flex-1 justify-start px-3 font-semibold capitalize tabular-nums"
            aria-label={`${title}. ${view === "days" ? t.chooseMonth : t.chooseYear}`}
            onClick={() => { setSlide(null); setView(view === "days" ? "months" : "years") }}
          >
            {title}
          </Button>
        )}
        <Button variant="ghost" size="icon-lg" aria-label={previous} onClick={() => step(-1)}><ChevronLeftIcon /></Button>
        <Button variant="ghost" size="icon-lg" aria-label={next} onClick={() => step(1)}><ChevronRightIcon /></Button>
      </div>

      {view === "days" && (
        <div ref={grid} role="grid" aria-label={title} onKeyDown={onDayKey}>
          <div role="row" className="grid grid-cols-7">
            {weeks.slice(0, 7).map((d) => (
              <span key={d.getDay()} role="columnheader" aria-label={format(d, "EEEE", { locale })} className="flex h-8 items-center justify-center text-xs font-medium text-muted-foreground capitalize">
                {format(d, "EEEEEE", { locale })}
              </span>
            ))}
          </div>
          <div key={localYmd(month)} className={animate}>
            {Array.from({ length: weeks.length / 7 }, (_, w) => (
              <div key={w} role="row" className="grid grid-cols-7">
                {weeks.slice(w * 7, w * 7 + 7).map((d) => {
                  const ymd = localYmd(d)
                  const selected = ymd === value
                  return (
                    <div key={ymd} role="gridcell" aria-selected={selected}>
                      <button
                        type="button"
                        data-date={ymd}
                        tabIndex={ymd === focused ? 0 : -1}
                        disabled={!allowed(ymd)}
                        aria-label={format(d, "PPPP", { locale })}
                        aria-current={ymd === today ? "date" : undefined}
                        onClick={() => onSelect(ymd)}
                        className={cn(
                          cell,
                          "size-11",
                          !isSameMonth(d, month) && "text-muted-foreground/50",
                          ymd === today && !selected && "font-semibold text-primary ring-1 ring-primary/40 ring-inset",
                          selected && cellSelected,
                        )}
                      >
                        {d.getDate()}
                      </button>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {view === "months" && (
        <div key={year} className={cn("grid grid-cols-3 gap-1", animate)}>
          {Array.from({ length: 12 }, (_, m) => {
            const first = setMonth(month, m)
            const out = (!!max && localYmd(first) > max) || (!!min && localYmd(endOfMonth(first)) < min)
            return (
              <button
                key={m}
                type="button"
                disabled={out}
                aria-label={format(first, "LLLL yyyy", { locale })}
                aria-current={chosen?.getFullYear() === year && chosen.getMonth() === m ? "true" : undefined}
                onClick={() => { go(setMonth(parseISO(focused), m)); setSlide(null); setView("days") }}
                className={cn(cell, "h-12 capitalize", chosen?.getFullYear() === year && chosen.getMonth() === m && cellSelected)}
              >
                {format(first, "LLL", { locale }).replace(".", "")}
              </button>
            )
          })}
        </div>
      )}

      {view === "years" && (
        <div key={pageStart} className={cn("grid grid-cols-4 gap-1", animate)}>
          {Array.from({ length: YEARS_PER_PAGE }, (_, i) => {
            const y = pageStart + i
            const out = (!!max && `${y}-01-01` > max) || (!!min && `${y}-12-31` < min)
            return (
              <button
                key={y}
                type="button"
                disabled={out}
                aria-current={chosen?.getFullYear() === y ? "true" : undefined}
                onClick={() => { go(setYear(parseISO(focused), y)); setSlide(null); setView("months") }}
                className={cn(cell, "h-11", chosen?.getFullYear() === y && cellSelected)}
              >
                {y}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
