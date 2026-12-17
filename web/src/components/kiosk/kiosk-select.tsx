"use client"

import type { SelectOption } from "@/components/select-field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"
import { bigField } from "./kiosk-parts"

/**
 * Desplegable del registro: las piezas de `ui/select`, como `SelectField`, con la
 * lista a la medida del cliente. La lista sale fuera de `<main>` (a `<body>`), así
 * que lleva aquí los colores del registro (`kiosk`) y el idioma del cliente, como
 * «¿Sigue ahí?»; sus opciones, de 56 px y con letra grande.
 */
export function KioskSelect({ options, value, onValueChange, name, className, ...trigger }: {
  options: readonly SelectOption<string>[]
  value: string
  onValueChange: (value: string) => void
  name?: string
  className?: string
  id?: string
  "aria-label"?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}) {
  const { state: { locale } } = useKioskFlow()
  return (
    <Select<string> items={options} value={value} name={name} onValueChange={(next) => { if (next !== null) onValueChange(next) }}>
      <SelectTrigger className={cn(bigField, className)} {...trigger}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent lang={locale} className="kiosk max-h-[min(var(--available-height),30rem)] rounded-panel p-1.5">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="min-h-14 rounded-control pr-12 pl-4 text-lg">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
