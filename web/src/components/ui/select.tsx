"use client"

import * as React from "react"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import { popupMotion, popupSurface } from "@/components/ui/popup"
import { cn } from "@/lib/utils"
import { CheckIcon, ChevronDownIcon } from "lucide-react"

const Select = SelectPrimitive.Root

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("scroll-my-1 p-1", className)}
      {...props}
    />
  )
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn("min-w-0 flex-1 truncate", className)}
      {...props}
    />
  )
}

/** Aspecto del campo que abre algo flotante (desplegable, calendario): lo comparten para que se vean iguales. */
const fieldTriggerClass = cn(
  // Solo cambian color, sombra y escala: el toque responde al instante y sin saltos.
  "group/select-trigger flex h-10 w-full min-w-0 cursor-default items-center justify-between gap-2 rounded-lg border border-input bg-background pr-2.5 pl-3 text-left text-sm outline-none select-none",
  "transition-[background-color,border-color,box-shadow,scale] duration-150 ease-out",
  "hover:bg-accent/50 active:scale-[0.985] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
  "data-popup-open:border-ring data-popup-open:ring-3 data-popup-open:ring-ring/30",
  "disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground",
  "dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
)

function SelectTrigger({ className, children, ...props }: SelectPrimitive.Trigger.Props) {
  return (
    <SelectPrimitive.Trigger data-slot="select-trigger" className={cn(fieldTriggerClass, className)} {...props}>
      {children}
      <SelectPrimitive.Icon className="pointer-events-none flex shrink-0 text-muted-foreground transition-[rotate,color] duration-200 ease-out-soft group-data-popup-open/select-trigger:rotate-180 group-data-popup-open/select-trigger:text-foreground">
        <ChevronDownIcon className="size-4" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

function SelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 6,
  align = "start",
  alignOffset = 0,
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<SelectPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset">) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        // Siempre debajo (o encima) del campo: igual con el dedo que con el ratón.
        alignItemWithTrigger={false}
        collisionPadding={12}
        className="isolate z-50"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            "max-h-[min(var(--available-height),22rem)] w-max max-w-[min(var(--available-width),24rem)] min-w-(--anchor-width) overflow-x-hidden overflow-y-auto overscroll-contain rounded-xl p-1",
            popupSurface,
            popupMotion,
            className
          )}
          {...props}
        >
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn("px-1.5 py-1 text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}

function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex min-h-11 w-full cursor-default items-center rounded-lg py-2 pr-10 pl-3 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-medium",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="min-w-0 flex-1 truncate">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator
        render={
          <span className="pointer-events-none absolute right-3 flex size-4 animate-in items-center justify-center text-primary duration-200 ease-out-soft fade-in-0 zoom-in-50" />
        }
      >
        <CheckIcon aria-hidden className="size-4" strokeWidth={2.5} />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  )
}

export {
  fieldTriggerClass,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
