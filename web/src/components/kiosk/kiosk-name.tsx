"use client"

import { Button } from "@/components/ui/button"
import { press } from "@/components/ui/motion"
import { useT } from "@/i18n"
import { KIOSK_MAX } from "@/lib/kiosk"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"
import { bigButton, StepActions, StepCard, StepField, StepForm, StepInput } from "./kiosk-parts"

/** Pantalla 1: nombre y apellidos. */
export function KioskName() {
  const { state: { draft, errors }, actions: { update, back } } = useKioskFlow()
  const t = useT().kiosk
  const d = t.details
  return (
    <StepForm>
      <StepCard title={t.name.title}>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <StepField label={d.firstName} error={errors.firstName && t.errors[errors.firstName]}>
            <StepInput name="firstName" maxLength={KIOSK_MAX.name} autoCapitalize="words" enterKeyHint="next" aria-required value={draft.firstName} onChange={(e) => update("firstName", e.target.value)} />
          </StepField>
          <StepField label={d.lastName} error={errors.lastName && t.errors[errors.lastName]}>
            <StepInput name="lastName" maxLength={KIOSK_MAX.name} autoCapitalize="words" enterKeyHint="done" aria-required value={draft.lastName} onChange={(e) => update("lastName", e.target.value)} />
          </StepField>
        </div>
        <StepActions>
          <Button type="button" variant="ghost" size="lg" className={cn(bigButton, press)} onClick={back}>{d.restart}</Button>
          <Button type="submit" size="lg" className={cn(bigButton, press)}>{d.next}</Button>
        </StepActions>
      </StepCard>
    </StepForm>
  )
}
