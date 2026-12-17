"use client"

import { Button } from "@/components/ui/button"
import { press } from "@/components/ui/motion"
import { useT } from "@/i18n"
import { formatPhone, KIOSK_MAX } from "@/lib/kiosk"
import { cn } from "@/lib/utils"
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
            <StepInput
              name="phone"
              type="tel"
              inputMode="tel"
              maxLength={KIOSK_MAX.phone}
              enterKeyHint="next"
              placeholder={d.phonePlaceholder}
              value={draft.phone}
              // Toma formato mientras se escribe al final; una corrección en medio se guarda tal cual
              // (el cursor no salta) y el formato llega al salir del campo.
              onChange={(e) => {
                const { value, selectionStart } = e.target
                update("phone", selectionStart === value.length ? formatPhone(value) : value)
              }}
              onBlur={() => {
                const formatted = formatPhone(draft.phone)
                if (formatted !== draft.phone) update("phone", formatted)
              }}
            />
          </StepField>
          <StepField label={d.email} error={errors.email && t.errors[errors.email]}>
            <StepInput name="email" type="email" inputMode="email" maxLength={KIOSK_MAX.email} autoCapitalize="none" enterKeyHint="done" placeholder={d.emailPlaceholder} value={draft.email} onChange={(e) => update("email", e.target.value)} />
          </StepField>
        </div>
        <StepActions>
          <Button type="button" variant="ghost" size="lg" className={cn(bigButton, press)} onClick={back}>{d.back}</Button>
          <Button type="submit" size="lg" className={cn(bigButton, press)}>{d.next}</Button>
        </StepActions>
      </StepCard>
    </StepForm>
  )
}
