"use client"

import { ShieldCheckIcon } from "lucide-react"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { useT } from "@/i18n"
import { cn } from "@/lib/utils"
import { useKioskStep } from "./kiosk-context"
import { bigButton, StepActions, StepHeader } from "./kiosk-parts"

/** Paso 2: las dos casillas, sin marcar, cada una con su texto legal a la vista, y el aviso de privacidad. */
export function KioskConsent() {
  const ctx = useKioskStep("consent")
  const t = useT().kiosk
  if (!ctx) return null
  const { state: { draft, saving, saveError }, actions: { update, back, submit }, meta: { config, syncing } } = ctx
  const c = t.consent

  return (
    <form
      noValidate
      className="flex w-full max-w-4xl flex-col gap-7"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <StepHeader title={c.title} step={2} />
      <div className="grid grid-cols-2 gap-5">
        <ConsentChoice
          label={c.sms}
          legal={config?.consent.sms}
          checked={draft.smsConsent}
          onChange={(v) => update("smsConsent", v)}
          missing={draft.phone.trim() ? undefined : c.needPhone}
        />
        <ConsentChoice
          label={c.email}
          legal={config?.consent.email}
          checked={draft.emailConsent}
          onChange={(v) => update("emailConsent", v)}
          missing={draft.email.trim() ? undefined : c.needEmail}
        />
      </div>
      <p className="flex gap-3 text-base leading-relaxed text-pretty text-muted-foreground">
        <ShieldCheckIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
        {c.privacy}
      </p>
      <p role="alert" className="min-h-6 text-base text-destructive">{saveError}</p>
      <StepActions>
        <Button type="button" variant="ghost" size="lg" className={bigButton} disabled={saving} onClick={back}>{c.back}</Button>
        <Button type="submit" size="lg" className={bigButton} disabled={saving || syncing}>{saving ? c.saving : c.submit}</Button>
      </StepActions>
    </form>
  )
}

/**
 * Una casilla con su texto legal: toda la tarjeta es la zona de toque.
 * Sin el dato (`missing`) queda deshabilitada y dice qué falta.
 */
function ConsentChoice({ label, legal, checked, onChange, missing }: {
  label: string
  legal?: string
  checked: boolean
  onChange: (v: boolean) => void
  missing?: string
}) {
  const id = useId()
  return (
    <label
      className={cn(
        "flex gap-4 rounded-2xl border bg-card p-5 shadow-sm transition-[border-color,background-color,box-shadow]",
        checked && "border-primary bg-primary/5",
        missing ? "bg-muted/40 shadow-none" : "cursor-pointer hover:border-primary/60",
      )}
    >
      <Checkbox
        checked={checked}
        onCheckedChange={onChange}
        disabled={!!missing}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-legal${missing ? ` ${id}-missing` : ""}`}
        className="mt-0.5 size-7 rounded-md [&_[data-slot=checkbox-indicator]>svg]:size-5"
      />
      <span className="grid min-w-0 gap-2">
        <span id={`${id}-label`} className={cn("text-lg font-medium leading-snug", missing && "text-muted-foreground")}>{label}</span>
        {missing && <span id={`${id}-missing`} className="text-base text-foreground">{missing}</span>}
        <span id={`${id}-legal`} className="text-sm leading-relaxed text-pretty text-muted-foreground">{legal}</span>
      </span>
    </label>
  )
}
