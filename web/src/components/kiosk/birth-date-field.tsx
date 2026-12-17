"use client"

import { Input } from "@/components/ui/input"
import { useT } from "@/i18n"
import type { KioskDraft } from "@/lib/kiosk"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"
import { bigField, StepInput, useStepField } from "./kiosk-parts"
import { KioskSelect } from "./kiosk-select"

/** Los doce meses en el idioma del cliente, con la inicial en mayúscula: «Enero», «January». */
function monthNames(locale: string) {
  const format = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" })
  return Array.from({ length: 12 }, (_, i) => {
    const name = format.format(new Date(Date.UTC(2000, i, 1)))
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1)
  })
}

/**
 * Fecha de nacimiento en tres controles (día, mes y año), dentro de un `StepField`:
 * se escribe sin calendario y sin pelear con el formato. La etiqueta del campo
 * nombra el grupo; tocarla enfoca el día. El mes nunca se recorta: si los tres no
 * caben en una línea (un teléfono, la letra grande), el año baja a la siguiente.
 */
export function BirthDateField() {
  const { state: { draft, locale }, actions: { update } } = useKioskFlow()
  const field = useStepField()
  const d = useT().kiosk.details
  const digits = (key: keyof Pick<KioskDraft, "birthDay" | "birthYear">) => (e: React.ChangeEvent<HTMLInputElement>) => update(key, e.target.value.replace(/\D/g, ""))
  return (
    <div role="group" aria-labelledby={field.labelId} aria-describedby={field.describedBy} className="flex min-w-0 flex-wrap gap-2 sm:gap-3">
      <StepInput name="birthDay" inputMode="numeric" maxLength={2} enterKeyHint="next" aria-label={d.day} placeholder={d.day} className="w-16 shrink-0 px-3 tabular-nums" value={draft.birthDay} onChange={digits("birthDay")} />
      {/* Lo que ocupa «Septiembre» entero, en rem: crece con «Aa». */}
      <KioskSelect
        name="birthMonth"
        aria-label={d.month}
        aria-invalid={field.invalid || undefined}
        aria-describedby={field.describedBy}
        className="min-w-38 grow basis-38 px-3 sm:px-4"
        value={draft.birthMonth}
        onValueChange={(v) => update("birthMonth", v)}
        options={[{ value: "", label: d.month }, ...monthNames(locale).map((label, i) => ({ value: String(i + 1), label }))]}
      />
      <Input name="birthYear" inputMode="numeric" maxLength={4} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-label={d.year} aria-invalid={field.invalid || undefined} aria-describedby={field.describedBy} placeholder={d.year} className={cn(bigField, "w-20 shrink-0 px-3 tabular-nums")} value={draft.birthYear} onChange={digits("birthYear")} />
    </div>
  )
}
