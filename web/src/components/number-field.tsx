"use client"

import { NumberField as NumberFieldPrimitive } from "@base-ui/react/number-field"
import { MinusIcon, PlusIcon } from "lucide-react"
import { useT } from "@/i18n"
import { cn } from "@/lib/utils"

const stepper =
  "flex w-11 shrink-0 items-center justify-center text-muted-foreground outline-none transition-[background-color,color] duration-150 ease-out select-none hover:bg-accent hover:text-foreground active:bg-accent focus-visible:bg-accent focus-visible:text-foreground disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4"

/**
 * Campo de número entero con botones − y + grandes para el dedo, en vez de las
 * flechitas del navegador. También se puede escribir el número.
 */
export function NumberField({ value, onValueChange, min = 0, max, step = 1, name, disabled, className, id, ...aria }: {
  value: number
  onValueChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  name?: string
  disabled?: boolean
  className?: string
  id?: string
  "aria-label"?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}) {
  const t = useT().common.number
  return (
    <NumberFieldPrimitive.Root
      id={id}
      name={name}
      value={value}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      // Con el campo vacío se queda el valor anterior hasta que se escriba otro.
      onValueChange={(next) => { if (next !== null) onValueChange(next) }}
    >
      <NumberFieldPrimitive.Group
        data-slot="number-field"
        className={cn(
          "flex h-10 w-full overflow-hidden rounded-lg border border-input bg-background transition-[border-color,box-shadow] duration-150 ease-out",
          "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20",
          "data-disabled:opacity-50 dark:bg-input/30",
          className,
        )}
      >
        <NumberFieldPrimitive.Decrement aria-label={t.decrease} className={cn(stepper, "border-r border-input")}><MinusIcon /></NumberFieldPrimitive.Decrement>
        <NumberFieldPrimitive.Input
          inputMode="numeric"
          className="min-w-0 flex-1 bg-transparent px-2 text-center text-base tabular-nums outline-none md:text-sm"
          {...aria}
        />
        <NumberFieldPrimitive.Increment aria-label={t.increase} className={cn(stepper, "border-l border-input")}><PlusIcon /></NumberFieldPrimitive.Increment>
      </NumberFieldPrimitive.Group>
    </NumberFieldPrimitive.Root>
  )
}
