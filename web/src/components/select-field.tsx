"use client"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type SelectOption<T extends string | number> = { value: T; label: string }

/**
 * Desplegable de una lista de opciones, con el aspecto de la app en vez del
 * selector del sistema. Para casos a medida (grupos, separadores) se componen
 * directamente las piezas de `ui/select`.
 */
export function SelectField<T extends string | number>({ options, value, onValueChange, name, disabled, className, ...trigger }: {
  options: readonly SelectOption<T>[]
  value: T
  onValueChange: (value: T) => void
  name?: string
  disabled?: boolean
  className?: string
  id?: string
  "aria-label"?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}) {
  return (
    <Select<T> items={options} value={value} name={name} disabled={disabled} onValueChange={(next) => { if (next !== null) onValueChange(next) }}>
      <SelectTrigger className={className} {...trigger}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
