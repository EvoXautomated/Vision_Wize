"use client"

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query"
import { ShieldAlertIcon, WifiOffIcon } from "lucide-react"
import { useRef, useState } from "react"
import { Segmented } from "@/components/appearance"
import { BrandWordmark } from "@/components/brand"
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { I18nProvider, LOCALE_NAME, LOCALES, type Locale, useT } from "@/i18n"
import { MESSAGES } from "@/i18n/dict"
import { api, ApiError } from "@/lib/api"
import { EMPTY_DRAFT, type KioskDraft, type KioskErrors, kioskBody, kioskErrors } from "@/lib/kiosk"
import type { KioskConfig } from "@/lib/types"
import { useIdleReset } from "@/lib/use-idle-reset"
import { type KioskActions, KioskContext, type KioskState, type KioskStatus, useKioskFlow } from "./kiosk-context"
import { KioskConsent } from "./kiosk-consent"
import { KioskDetails } from "./kiosk-details"
import { KioskDone } from "./kiosk-done"
import { bigButton } from "./kiosk-parts"
import { KioskWelcome } from "./kiosk-welcome"

type Core = Omit<KioskState, "saving" | "saveError">

const INITIAL: Core = { step: "welcome", locale: "es", draft: EMPTY_DRAFT, errors: {}, name: "" }

/** Orden en que se enfoca el primer error. */
const FIELDS = ["firstName", "lastName", "phone", "email"] as const

const untrusted = (e: unknown) => e instanceof ApiError && e.status === 403 && e.body.code === "device_not_trusted"

/**
 * Estado del registro de un cliente en el iPad. Los textos de dentro salen en el idioma
 * que eligió el cliente (un `I18nProvider` propio), sin tocar el de la app del equipo.
 */
function KioskFlowProvider({ children }: { children: React.ReactNode }) {
  const [core, setCore] = useState<Core>(INITIAL)
  const form = useRef<HTMLFormElement>(null)
  const { locale } = core

  const config = useQuery({
    queryKey: ["kiosk-config", locale],
    queryFn: () => api<KioskConfig>("/kiosk/config", "GET", undefined, { locale }),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    retry: (n, e) => !untrusted(e) && n < 2,
  })
  const status: KioskStatus = config.data ? "ready" : config.isPending ? "loading" : untrusted(config.error) ? "untrusted" : "offline"

  const save = useMutation({
    mutationFn: (d: KioskDraft) => api<{ ok: true }>("/kiosk/registrations", "POST", kioskBody(d), { locale }),
    // Lo escrito no se queda en pantalla: solo el nombre para dar las gracias.
    onSuccess: (_, d) => setCore((s) => ({ ...s, step: "done", draft: EMPTY_DRAFT, name: d.firstName.trim() })),
  })
  const saveError = save.error
    ? save.error instanceof ApiError && save.error.status === 429 ? save.error.message : MESSAGES[locale].kiosk.consent.failed
    : null

  const reset = () => {
    save.reset()
    setCore(INITIAL)
  }

  const actions: KioskActions = {
    setLocale: (l: Locale) => {
      save.reset()
      setCore((s) => ({ ...s, locale: l }))
    },
    start: () => setCore((s) => ({ ...s, step: "details" })),
    update: (key, value) =>
      setCore((s) => {
        const draft = { ...s.draft, [key]: value }
        // Sin el dato, su casilla no puede quedar marcada.
        if (!draft.phone.trim()) draft.smsConsent = false
        if (!draft.email.trim()) draft.emailConsent = false
        // Los errores se van según se corrigen; no aparecen nuevos (ni cambian) mientras se escribe.
        const now = kioskErrors(draft)
        const errors: KioskErrors = Object.fromEntries(Object.entries(s.errors).filter(([k, v]) => now[k as keyof KioskErrors] === v))
        return { ...s, draft, errors }
      }),
    next: () => {
      const errors = kioskErrors(core.draft)
      const first = FIELDS.find((f) => errors[f])
      setCore((s) => ({ ...s, errors, step: first ? s.step : "consent" }))
      if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      else save.reset()
    },
    back: () => setCore((s) => ({ ...s, step: "details" })),
    submit: () => {
      if (!save.isPending) save.mutate(core.draft)
    },
    reset,
    retry: () => void config.refetch(),
  }

  const idle = useIdleReset(core.step === "details" || core.step === "consent", reset)

  return (
    <KioskContext
      value={{
        state: { ...core, saving: save.isPending, saveError },
        actions,
        meta: { status, config: config.data, form, idle },
      }}
    >
      <I18nProvider key={locale} initialLocale={locale}>{children}</I18nProvider>
    </KioskContext>
  )
}

/** Cabecera: la marca y el idioma del cliente. */
function KioskHeader() {
  const { state, actions } = useKioskFlow()
  const t = useT().kiosk
  return (
    <header className="flex items-center justify-between gap-6">
      <BrandWordmark className="w-44" />
      <Segmented
        label={t.language}
        value={state.locale}
        onChange={actions.setLocale}
        options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAME[l] }))}
        className="w-64 [&>button]:h-12 [&>button]:text-base"
      />
    </header>
  )
}

/** Lo que se ve si no se puede atender: iPad sin autorizar o sin conexión. Mientras carga, nada. */
function KioskStatusMessage() {
  const { meta, actions } = useKioskFlow()
  const t = useT().kiosk
  if (meta.status !== "untrusted" && meta.status !== "offline") return null
  const Icon = meta.status === "untrusted" ? ShieldAlertIcon : WifiOffIcon
  return (
    <section role="alert" className="flex max-w-xl flex-col items-center gap-6 text-center">
      <Icon aria-hidden className="size-14 text-muted-foreground" />
      <p className="text-2xl font-medium text-balance">{meta.status === "untrusted" ? t.untrusted : t.offline}</p>
      {meta.status === "offline" && (
        <Button variant="outline" size="lg" className={bigButton} onClick={actions.retry}>{t.retry}</Button>
      )}
    </section>
  )
}

/** «¿Sigue ahí?»: tras un minuto quieto, 15 segundos para seguir antes de borrar la pantalla. */
function KioskIdleWarning() {
  const { idle } = useKioskFlow().meta
  const t = useT().kiosk.idle
  return (
    <AlertDialog open={idle.warning} onOpenChange={(open) => { if (!open) idle.stay() }}>
      <AlertDialogContent className="gap-6 p-8 data-[size=default]:max-w-md data-[size=default]:sm:max-w-md">
        <AlertDialogHeader className="place-items-center text-center sm:group-data-[size=default]/alert-dialog-content:place-items-center sm:group-data-[size=default]/alert-dialog-content:text-center">
          <AlertDialogTitle className="text-2xl font-semibold">{t.title}</AlertDialogTitle>
          <AlertDialogDescription className="text-lg tabular-nums">{t.body(idle.secondsLeft)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="-mx-8 -mb-8 justify-center p-6 sm:justify-center">
          <Button size="lg" className={bigButton} onClick={idle.stay}>{t.stay}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * El registro del cliente en tres pantallas. Cada paso se pinta solo cuando le toca:
 *
 * <KioskFlow>
 *   <KioskFlow.Header />
 *   <KioskFlow.Status />
 *   <KioskFlow.Welcome /> <KioskFlow.Details /> <KioskFlow.Consent /> <KioskFlow.Done />
 *   <KioskFlow.IdleWarning />
 * </KioskFlow>
 */
export const KioskFlow = Object.assign(KioskFlowProvider, {
  Header: KioskHeader,
  Status: KioskStatusMessage,
  Welcome: KioskWelcome,
  Details: KioskDetails,
  Consent: KioskConsent,
  Done: KioskDone,
  IdleWarning: KioskIdleWarning,
})
