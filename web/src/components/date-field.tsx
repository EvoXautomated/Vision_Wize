"use client"

import { CalendarIcon } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { fieldTriggerClass } from "@/components/ui/select"
import { useFormat, useT } from "@/i18n"
import { localYmd } from "@/lib/format"
import { cn } from "@/lib/utils"

/**
 * Campo de fecha con el calendario de la app en vez del selector del sistema.
 * El valor es una fecha de calendario ("2026-11-22") o "" si no hay.
 *
 * Dentro de `FormField` se nombra con la etiqueta y con la fecha elegida, para
 * que el lector de pantalla diga las dos cosas.
 */
export function DateField({ value, onValueChange, min, max, startView, clearable, name, disabled, className, id, ...aria }: {
  value: string
  onValueChange: (ymd: string) => void
  min?: string
  max?: string
  /** "years" para fechas lejanas (cumpleaños): abre por la lista de años. */
  startView?: "days" | "years"
  /** Añade «Borrar» para dejar el campo sin fecha. */
  clearable?: boolean
  name?: string
  disabled?: boolean
  className?: string
  id?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}) {
  const t = useT().common.calendar
  const fmt = useFormat()
  const [open, setOpen] = useState(false)
  const today = localYmd()
  // «Hoy» no pinta nada en un cumpleaños.
  const todayAllowed = startView !== "years" && (!min || today >= min) && (!max || today <= max)
  const pick = (ymd: string) => { onValueChange(ymd); setOpen(false) }

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<button type="button" />}
          id={id}
          disabled={disabled}
          data-slot="date-field"
          data-placeholder={value ? undefined : ""}
          aria-labelledby={id ? `${id}-label ${id}-value` : undefined}
          className={cn(fieldTriggerClass, className)}
          {...aria}
        >
          <span id={id ? `${id}-value` : undefined} className="min-w-0 flex-1 truncate">{value ? fmt.day(value) : t.placeholder}</span>
          <CalendarIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-colors duration-200 group-data-popup-open/select-trigger:text-foreground" />
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={6} className="w-auto gap-2 p-3">
          <Calendar value={value || undefined} onSelect={pick} min={min} max={max} startView={startView} autoFocus />
          {(todayAllowed || (clearable && value)) && (
            <div className="flex items-center justify-between border-t pt-2">
              {todayAllowed ? <Button variant="ghost" size="lg" onClick={() => pick(today)}>{t.today}</Button> : <span />}
              {clearable && value && <Button variant="ghost" size="lg" className="text-muted-foreground" onClick={() => pick("")}>{t.clear}</Button>}
            </div>
          )}
        </PopoverContent>
      </Popover>
      {name && <input type="hidden" name={name} value={value} />}
    </>
  )
}
