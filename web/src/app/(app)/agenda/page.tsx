"use client"

import { useQuery } from "@tanstack/react-query"
import { addDays, parseISO, startOfWeek } from "date-fns"
import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react"
import { useState, useSyncExternalStore } from "react"
import { AgendaGrid, STATUS_STYLE } from "@/components/agenda-grid"
import { AppointmentDialog } from "@/components/appointment-dialog"
import { QueryStatus } from "@/components/query-status"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useFormat, useT } from "@/i18n"
import { api } from "@/lib/api"
import { localYmd } from "@/lib/format"
import { useSession } from "@/lib/session"
import type { Appointment } from "@/lib/types"
import { cn } from "@/lib/utils"

type View = "week" | "day"
const VIEWS: View[] = ["week", "day"]

/** En pantallas estrechas (iPad en vertical) siete columnas no caben bien: se abre por el día. */
const WIDE = "(min-width: 1024px)"
const subscribeWide = (onChange: () => void) => {
  const query = window.matchMedia(WIDE)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => true)

/** Qué se abre en el diálogo: una cita que ya existe o una nueva en un día y hora. */
type Editing = { appointment: Appointment } | { date?: string; time?: string }

export default function AgendaPage() {
  const t = useT()
  const fmt = useFormat()
  const { can } = useSession()
  const wide = useWide()
  const [chosenView, setView] = useState<View | null>(null)
  const view = chosenView ?? (wide ? "week" : "day")
  const [anchor, setAnchor] = useState(() => localYmd())
  const [picking, setPicking] = useState(false)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Editing>({})
  const edit = (next: Editing) => { setEditing(next); setOpen(true) }

  const first = view === "week" ? startOfWeek(parseISO(anchor), { weekStartsOn: 1 }) : parseISO(anchor)
  const days = Array.from({ length: view === "week" ? 7 : 1 }, (_, i) => addDays(first, i))
  const from = localYmd(days[0])
  const to = localYmd(days[days.length - 1])
  const move = (dir: 1 | -1) => setAnchor(localYmd(addDays(parseISO(anchor), dir * days.length)))

  const appts = useQuery({
    queryKey: ["appointments", from, to],
    queryFn: () => api<Appointment[]>(`/appointments?from=${from}&to=${to}`),
    refetchInterval: 30_000,
    // Al cambiar de semana se queda la anterior a la vista hasta que llega la nueva.
    placeholderData: (prev) => prev,
  })
  const canWrite = can("appointments.write")

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-2xl font-semibold">{t.agenda.title}</h1>
          <Button variant="outline" size="icon-lg" aria-label={view === "week" ? t.agenda.previousWeek : t.agenda.previousDay} onClick={() => move(-1)}><ChevronLeftIcon /></Button>
          <Button variant="outline" size="lg" onClick={() => setAnchor(localYmd())}>{t.agenda.today}</Button>
          <Button variant="outline" size="icon-lg" aria-label={view === "week" ? t.agenda.nextWeek : t.agenda.nextDay} onClick={() => move(1)}><ChevronRightIcon /></Button>
          <Popover open={picking} onOpenChange={setPicking}>
            <PopoverTrigger
              render={<Button variant="ghost" size="lg" className="font-medium first-letter:uppercase" />}
              aria-label={`${view === "week" ? t.agenda.range(fmt.day(from, "dayMonth"), fmt.day(to)) : fmt.day(anchor, "dayLong")}. ${t.agenda.goToDate}`}
            >
              <CalendarDaysIcon aria-hidden className="text-muted-foreground" />
              {view === "week" ? t.agenda.range(fmt.day(from, "dayMonth"), fmt.day(to)) : fmt.day(anchor, "dayLong")}
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={6} className="w-auto p-3">
              <Calendar value={anchor} onSelect={(ymd) => { setAnchor(ymd); setPicking(false) }} autoFocus />
            </PopoverContent>
          </Popover>
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label={t.agenda.view} className="flex rounded-lg border bg-muted/60 p-0.5">
            {VIEWS.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={cn(
                  "h-10 rounded-md px-3.5 text-sm font-medium text-muted-foreground outline-none transition-[background-color,color,box-shadow] duration-200 ease-out-soft select-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                  view === v && "bg-card text-foreground shadow-sm",
                )}
              >
                {t.agenda.views[v]}
              </button>
            ))}
          </div>
          {canWrite && <Button size="lg" onClick={() => edit({})}><PlusIcon /> {t.agenda.newAppointment}</Button>}
        </div>
      </div>

      <QueryStatus query={appts} label={t.agenda.queryLabel} />

      <AgendaGrid
        key={view}
        days={days}
        appointments={appts.data ?? []}
        onOpen={(appointment) => edit({ appointment })}
        onSlot={canWrite ? (date, time) => edit({ date, time }) : undefined}
        onDay={view === "week" ? (ymd) => { setAnchor(ymd); setView("day") } : undefined}
      />

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted-foreground">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {(Object.keys(STATUS_STYLE) as (keyof typeof STATUS_STYLE)[]).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span aria-hidden className={cn("size-2.5 rounded-full", STATUS_STYLE[s].dot)} />
              {t.common.appointment[s]}
            </li>
          ))}
        </ul>
        <p>{canWrite ? t.agenda.hint : t.agenda.hintReadOnly}</p>
      </div>

      <AppointmentDialog
        open={open}
        onOpenChange={setOpen}
        appointment={"appointment" in editing ? editing.appointment : undefined}
        defaultDate={"appointment" in editing ? undefined : editing.date}
        defaultTime={"appointment" in editing ? undefined : editing.time}
      />
    </div>
  )
}
