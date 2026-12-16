"use client"

import { useMemo } from "react"
import { SelectField } from "@/components/select-field"
import { useFormat } from "@/i18n"
import { timeSlots } from "@/lib/agenda"

/**
 * Campo de hora: una lista de horas de cuarto en cuarto, con el formato del
 * idioma («4:30 p. m.»), en vez del selector del sistema. El valor es "HH:mm".
 * Si ya trae una hora que no cae en un cuarto (una cita antigua), se añade a la
 * lista para no cambiarla sin querer.
 */
export function TimeField({ value, onValueChange, step = 15, ...field }: {
  value: string
  onValueChange: (hhmm: string) => void
  /** Minutos entre una hora y la siguiente. */
  step?: number
  name?: string
  disabled?: boolean
  className?: string
  id?: string
  "aria-label"?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}) {
  const fmt = useFormat()
  const options = useMemo(
    () => [...new Set([...timeSlots(step), value])].filter(Boolean).sort().map((hhmm) => ({ value: hhmm, label: fmt.clock(hhmm) })),
    [fmt, step, value],
  )
  return <SelectField options={options} value={value} onValueChange={onValueChange} {...field} />
}
