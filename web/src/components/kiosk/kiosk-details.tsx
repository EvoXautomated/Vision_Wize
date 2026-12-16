"use client"

import { DateField } from "@/components/date-field"
import { FormField } from "@/components/form-field"
import { SelectField } from "@/components/select-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useT } from "@/i18n"
import { localYmd } from "@/lib/format"
import { KIOSK_MAX, sourceLabel } from "@/lib/kiosk"
import { useKioskStep } from "./kiosk-context"
import { bigButton, bigField, bigLabel, StepActions, StepHeader } from "./kiosk-parts"

/** Sin autocompletar ni autocorregir: el iPad es de la tienda y lo usa un cliente tras otro. */
const plain = { autoComplete: "off", autoCorrect: "off", spellCheck: false } as const

/** Paso 1: nombre, apellidos, teléfono o correo, y lo opcional. */
export function KioskDetails() {
  const ctx = useKioskStep("details")
  const t = useT().kiosk
  if (!ctx) return null
  const { state: { draft, errors, saveError }, actions: { update, next, reset }, meta: { config, form } } = ctx
  const d = t.details
  const error = (key: keyof typeof errors) => (errors[key] ? t.errors[errors[key]] : undefined)
  const optional = (label: string) => (
    <>
      {label} <span className="font-normal text-muted-foreground/80">· {d.optional}</span>
    </>
  )

  return (
    <form
      ref={form}
      noValidate
      className="flex w-full max-w-4xl flex-col gap-8"
      onSubmit={(e) => {
        e.preventDefault()
        next()
      }}
    >
      <StepHeader title={d.title} step={1} />
      <div className="grid grid-cols-2 gap-x-6 gap-y-5">
        <FormField label={d.firstName} error={error("firstName")} className={bigLabel}>
          <Input name="firstName" maxLength={KIOSK_MAX.name} {...plain} autoCapitalize="words" aria-required className={bigField} value={draft.firstName} onChange={(e) => update("firstName", e.target.value)} />
        </FormField>
        <FormField label={d.lastName} error={error("lastName")} className={bigLabel}>
          <Input name="lastName" maxLength={KIOSK_MAX.name} {...plain} autoCapitalize="words" aria-required className={bigField} value={draft.lastName} onChange={(e) => update("lastName", e.target.value)} />
        </FormField>
        <FormField label={d.phone} error={error("phone")} className={bigLabel}>
          <Input name="phone" type="tel" maxLength={KIOSK_MAX.phone} inputMode="tel" {...plain} placeholder={d.phonePlaceholder} className={bigField} value={draft.phone} onChange={(e) => update("phone", e.target.value)} />
        </FormField>
        <FormField label={d.email} error={error("email")} className={bigLabel}>
          <Input name="email" type="email" maxLength={KIOSK_MAX.email} inputMode="email" {...plain} autoCapitalize="none" placeholder={d.emailPlaceholder} className={bigField} value={draft.email} onChange={(e) => update("email", e.target.value)} />
        </FormField>
        <FormField label={optional(d.birthDate)} className={bigLabel}>
          <DateField name="birthDate" startView="years" clearable max={localYmd()} className={bigField} value={draft.birthDate} onValueChange={(v) => update("birthDate", v)} />
        </FormField>
        <FormField label={optional(d.source)} className={bigLabel}>
          <SelectField
            name="source"
            className={bigField}
            value={draft.source}
            onValueChange={(v) => update("source", v)}
            options={[{ value: "", label: d.sourceNone }, ...(config?.sources ?? []).map((s) => ({ value: s, label: sourceLabel(s, d.sourceLabels) }))]}
          />
        </FormField>
      </div>
      {/* Lo que la API rechazó al terminar el registro (vuelve a este paso). */}
      {saveError && <p role="alert" className="-mt-2 text-base text-destructive">{saveError}</p>}
      <StepActions>
        <Button type="button" variant="ghost" size="lg" className={bigButton} onClick={reset}>{d.restart}</Button>
        <Button type="submit" size="lg" className={bigButton}>{d.next}</Button>
      </StepActions>
    </form>
  )
}
