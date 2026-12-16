"use client"

import { Button } from "@/components/ui/button"
import { useT } from "@/i18n"
import { formatPhone, KIOSK_MAX } from "@/lib/kiosk"
import { useKioskFlow } from "./kiosk-context"
import { bigButton, StepActions, StepCard, StepField, StepForm, StepInput } from "./kiosk-parts"

/** Pantalla 2: teléfono o correo (uno de los dos). */
export function KioskContact() {
  const { state: { draft, errors }, actions: { update, back } } = useKioskFlow()
  const t = useT().kiosk
  const d = t.details
  return (
    <StepForm>
      <StepCard title={t.contact.title}>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <StepField label={d.phone} error={errors.phone && t.errors[errors.phone]}>
            <StepInput name="phone" type="tel" inputMode="tel" maxLength={KIOSK_MAX.phone} enterKeyHint="next" placeholder={d.phonePlaceholder} value={draft.phone} onChange={(e) => update("phone", formatPhone(e.target.value))} />
          </StepField>
          <StepField label={d.email} error={errors.email && t.errors[errors.email]}>
            <StepInput name="email" type="email" inputMode="email" maxLength={KIOSK_MAX.email} autoCapitalize="none" enterKeyHint="done" placeholder={d.emailPlaceholder} value={draft.email} onChange={(e) => update("email", e.target.value)} />
          </StepField>
        </div>
        <StepActions>
          <Button type="button" variant="ghost" size="lg" className={bigButton} onClick={back}>{d.back}</Button>
          <Button type="submit" size="lg" className={bigButton}>{d.next}</Button>
        </StepActions>
      </StepCard>
    </StepForm>
  )
}
