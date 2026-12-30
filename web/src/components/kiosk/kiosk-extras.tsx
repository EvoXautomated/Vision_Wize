"use client"

import { ShieldCheckIcon } from "lucide-react"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { press } from "@/components/ui/motion"
import { useT } from "@/i18n"
import { consentLinks, consentNeeds, consentParts, sourceLabel } from "@/lib/kiosk"
import { CONSENT_KINDS } from "@/lib/types"
import { useBusyLabel } from "@/lib/use-busy-label"
import { cn } from "@/lib/utils"
import { BirthDateField } from "./birth-date-field"
import { useKioskFlow } from "./kiosk-context"
import { bigButton, StepActions, StepCard, StepField, StepForm, useStepField } from "./kiosk-parts"
import { KioskSelect } from "./kiosk-select"

/** Pantalla 3: lo opcional (fecha y cómo nos conoció) y las tres casillas, cada una con su texto legal. */
export function KioskExtras() {
  const { state: { draft, errors, saving }, actions: { update, back }, meta: { config, syncing } } = useKioskFlow()
  const t = useT().kiosk
  const d = t.details
  const c = t.consent
  // «Guardando…» solo si tarda; el doble toque lo frena el flujo, no el botón.
  const busy = useBusyLabel(saving)
  const linksId = useId()
  const links = consentLinks(config?.consent)
  return (
    <StepForm>
      <StepCard title={t.extras.title} className="max-w-5xl">
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <StepField label={d.birthDate} note={d.optional} error={errors.birthDate && t.errors[errors.birthDate]}>
            <BirthDateField />
          </StepField>
          <StepField label={d.source} note={d.optional}>
            <SourceSelect options={[{ value: "", label: d.sourceNone }, ...(config?.sources ?? []).map((s) => ({ value: s, label: sourceLabel(s, d.sourceLabels) }))]} />
          </StepField>
        </div>
        {/* Cada permiso se da por separado: avisos de la óptica, promociones y correos. */}
        <div className="grid gap-3">
          {CONSENT_KINDS.map((kind) => (
            <ConsentChoice
              key={kind}
              label={c[kind]}
              legal={consentParts(config?.consent[kind]).body}
              linksId={consentParts(config?.consent[kind]).links.length ? linksId : undefined}
              checked={draft[`${kind}Consent`]}
              onChange={(v) => update(`${kind}Consent`, v)}
              missing={draft[consentNeeds(kind)].trim() ? undefined : consentNeeds(kind) === "phone" ? c.needPhone : c.needEmail}
            />
          ))}
        </div>
        <p className="flex gap-3 text-[1.0625rem] leading-relaxed text-pretty text-muted-foreground">
          <ShieldCheckIcon aria-hidden className="mt-1 size-5 shrink-0 text-primary" strokeWidth={1.75} />
          <span className="grid gap-2">
            <span>{c.privacy}</span>
            {/* Una sola vez para todas las casillas. Escritos y no como enlaces: el iPad está en modo registro y no debe salir de él. */}
            {links.length > 0 && (
              <span id={linksId} translate="no" className="flex flex-wrap gap-x-6 gap-y-1 text-foreground">
                {links.map((link) => <span key={link} className="min-w-0 break-words">{link}</span>)}
              </span>
            )}
          </span>
        </p>
        <StepActions>
          <Button type="button" variant="ghost" size="lg" className={cn(bigButton, press)} disabled={busy} onClick={back}>{d.back}</Button>
          <Button type="submit" size="lg" className={cn(bigButton, "sm:min-w-56", press)} disabled={busy || syncing} aria-busy={saving || undefined}>
            {busy ? c.saving : c.submit}
          </Button>
        </StepActions>
      </StepCard>
    </StepForm>
  )
}

/** «¿Cómo nos conoció?», unido a la etiqueta de su `StepField`. */
function SourceSelect({ options }: { options: { value: string; label: string }[] }) {
  const { state: { draft }, actions: { update } } = useKioskFlow()
  const field = useStepField()
  return <KioskSelect id={field.id} name="source" value={draft.source} onValueChange={(v) => update("source", v)} options={options} />
}

/**
 * Una casilla con su texto legal: toda la tarjeta es la zona de toque.
 * Sin el dato (`missing`) queda deshabilitada y dice qué falta.
 */
function ConsentChoice({ label, legal, linksId, checked, onChange, missing }: {
  label: string
  legal?: string
  /** Los enlaces a términos y privacidad, si el texto los lleva: están debajo de las casillas. */
  linksId?: string
  checked: boolean
  onChange: (v: boolean) => void
  missing?: string
}) {
  const id = useId()
  return (
    <label
      className={cn(
        "flex gap-4 rounded-panel border bg-background p-5 transition-[border-color,background-color,box-shadow] duration-quick",
        checked && "border-primary bg-primary/5 ring-2 ring-primary/20",
        missing ? "bg-muted/40" : "cursor-pointer hover:border-primary/60",
      )}
    >
      <Checkbox
        checked={checked}
        onCheckedChange={onChange}
        disabled={!!missing}
        aria-labelledby={`${id}-label`}
        aria-describedby={cn(`${id}-legal`, linksId, missing && `${id}-missing`)}
        className="mt-0.5 size-7 rounded-tight [&_[data-slot=checkbox-indicator]>svg]:size-5"
      />
      <span className="grid min-w-0 gap-2">
        <span id={`${id}-label`} className={cn("text-lg leading-snug font-medium", missing && "text-muted-foreground")}>{label}</span>
        {missing && <span id={`${id}-missing`} className="text-lg leading-snug text-foreground">{missing}</span>}
        <span id={`${id}-legal`} className="text-[1.0625rem] leading-relaxed text-pretty text-muted-foreground">{legal}</span>
      </span>
    </label>
  )
}
