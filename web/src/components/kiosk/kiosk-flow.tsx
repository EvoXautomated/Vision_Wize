"use client"

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query"
import { ShieldAlertIcon, WifiOffIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { Segmented } from "@/components/appearance"
import { BrandWordmark } from "@/components/brand"
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { I18nScope, LOCALE_NAME, LOCALES, type Locale, useT } from "@/i18n"
import { MESSAGES } from "@/i18n/dict"
import { api, ApiError } from "@/lib/api"
import { localYmd } from "@/lib/format"
import { EMPTY_DRAFT, type KioskDraft, type KioskErrors, type KioskFormStep, kioskBody, kioskErrors, kioskFailure, kioskStepErrors, STEP_FIELDS, stepOfErrors, withConsent, withoutConsents } from "@/lib/kiosk"
import type { KioskConfig } from "@/lib/types"
import { useIdleReset } from "@/lib/use-idle-reset"
import { useKeyboardInset } from "@/lib/use-keyboard-inset"
import { cn } from "@/lib/utils"
import { type KioskActions, KioskContext, type KioskState, type KioskStatus, type KioskStep, useKioskFlow } from "./kiosk-context"
import { bigButton, gutter } from "./kiosk-parts"
import { KioskSteps } from "./kiosk-steps"

type Core = Omit<KioskState, "saving" | "saveError">

const INITIAL: Core = { step: "welcome", dir: "forward", locale: "es", draft: EMPTY_DRAFT, errors: {}, name: "", large: false }

/** Las pantallas con campos, en orden. */
const FORM_STEPS = Object.keys(STEP_FIELDS) as KioskFormStep[]
const isFormStep = (step: KioskStep): step is KioskFormStep => step in STEP_FIELDS

/** El control que se enfoca por cada error: la fecha, por el día. */
const controlOf = (field: keyof KioskErrors) => (field === "birthDate" ? "birthDay" : field)

const untrusted = (e: unknown) => e instanceof ApiError && e.status === 403 && e.body.code === "device_not_trusted"

/**
 * Estado del registro de un cliente en el iPad. Los textos de dentro salen en el idioma
 * que eligió el cliente (un `I18nScope` propio), sin tocar el de la app del equipo. Cambiar de
 * idioma no remonta nada: la pantalla, su foco y su transición siguen.
 */
function KioskFlowProvider({ children }: { children: React.ReactNode }) {
  const [core, setCore] = useState<Core>(INITIAL)
  const stage = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const keyboard = useKeyboardInset()
  const [bar, setBar] = useState(0)
  const { locale } = core

  const config = useQuery({
    queryKey: ["kiosk-config", locale],
    queryFn: () => api<KioskConfig>("/kiosk/config", "GET", undefined, { locale }),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    retry: (n, e) => !untrusted(e) && n < 2,
  })
  const status: KioskStatus = config.data ? "ready" : config.isPending ? "loading" : untrusted(config.error) ? "untrusted" : "offline"

  /** Un envío en marcha (se marca antes de `mutate`: un doble toque no lee un estado viejo). */
  const sending = useRef(false)
  /** Cada reinicio abre una vuelta nueva: la respuesta de un envío de la vuelta anterior se ignora. */
  const round = useRef(0)
  const save = useMutation({
    // La fecha de hoy, la del momento de enviar.
    mutationFn: (d: KioskDraft) => api<{ ok: true }>("/kiosk/registrations", "POST", kioskBody(d, localYmd()), { locale }),
    // Los datos del cliente no se quedan en la caché de mutaciones.
    gcTime: 0,
    onSettled: () => {
      sending.current = false
    },
  })
  // Mientras llega el texto legal del idioma nuevo, en pantalla sigue el anterior: no se envía hasta que coincidan.
  const syncing = config.isPlaceholderData
  const failure = save.error ? kioskFailure(save.error) : null
  const texts = MESSAGES[locale].kiosk
  const saveError = !failure
    ? null
    : failure.kind === "details" ? failure.message ?? texts.details.check
    : failure.kind === "consent" ? failure.message
    : failure.message ?? texts.consent.failed

  const reset = () => {
    round.current += 1
    save.reset()
    setCore(INITIAL)
  }

  const submit = () => {
    if (sending.current || syncing) return
    sending.current = true
    const mine = round.current
    save.mutate(core.draft, {
      // Lo escrito no se queda en pantalla: solo el nombre para dar las gracias.
      onSuccess: (_, d) => {
        if (mine === round.current) setCore((s) => ({ ...s, step: "done", dir: "forward", draft: EMPTY_DRAFT, errors: {}, name: d.firstName.trim() }))
      },
      onError: (e) => {
        if (mine !== round.current) return
        const f = kioskFailure(e)
        // Algún dato no vale: se vuelve a su pantalla (o a la del contacto, si aquí parecía bien) con el mensaje.
        if (f.kind === "details") {
          setCore((s) => {
            const today = localYmd()
            const step = stepOfErrors(kioskErrors(s.draft, today)) ?? "contact"
            return { ...s, step, dir: "back", errors: kioskStepErrors(step, s.draft, today) }
          })
        }
        // El texto legal cambió: el nuevo a la vista y las casillas sin marcar.
        if (f.kind === "consent") {
          setCore((s) => ({ ...s, draft: withoutConsents(s.draft) }))
          void config.refetch()
        }
      },
    })
  }

  const actions: KioskActions = {
    setLocale: (l: Locale) => {
      if (sending.current) return
      save.reset()
      // Lo aceptado fue el texto del otro idioma: las casillas se vuelven a marcar leyendo el nuevo.
      setCore((s) => (s.locale === l ? s : { ...s, locale: l, draft: withoutConsents(s.draft) }))
    },
    start: (l: Locale) => {
      save.reset()
      setCore((s) => ({ ...s, locale: l, draft: s.locale === l ? s.draft : withoutConsents(s.draft), step: "name", dir: "forward", errors: {} }))
    },
    update: (key, value) =>
      setCore((s) => {
        let draft: KioskDraft = { ...s.draft, [key]: value }
        // Cada casilla guarda el texto legal que se veía al marcarla.
        if (key === "smsConsent") draft = withConsent(draft, "sms", !!value, config.data?.consent.sms)
        if (key === "emailConsent") draft = withConsent(draft, "email", !!value, config.data?.consent.email)
        // Sin el dato, su casilla no puede quedar marcada.
        if (!draft.phone.trim()) draft = withConsent(draft, "sms", false, undefined)
        if (!draft.email.trim()) draft = withConsent(draft, "email", false, undefined)
        // Los errores se van según se corrigen; no aparecen nuevos (ni cambian) mientras se escribe.
        const now = kioskErrors(draft, localYmd())
        const errors: KioskErrors = Object.fromEntries(Object.entries(s.errors).filter(([k, v]) => now[k as keyof KioskErrors] === v))
        return { ...s, draft, errors }
      }),
    next: () => {
      const { step, draft } = core
      if (!isFormStep(step)) return
      const errors = kioskStepErrors(step, draft, localYmd())
      const first = STEP_FIELDS[step].find((f) => errors[f])
      if (first) {
        setCore((s) => ({ ...s, errors }))
        stage.current?.querySelector<HTMLElement>(`[name="${controlOf(first)}"]`)?.focus()
        return
      }
      if (step === "extras") return submit()
      save.reset()
      const to = FORM_STEPS[FORM_STEPS.indexOf(step) + 1]
      setCore((s) => ({ ...s, step: to, dir: "forward", errors: {} }))
      // El texto legal que se va a leer, recién pedido: la pantalla puede llevar horas abierta.
      if (to === "extras") void config.refetch()
    },
    back: () => {
      if (sending.current) return
      const i = isFormStep(core.step) ? FORM_STEPS.indexOf(core.step) : 0
      if (i === 0) return reset()
      save.reset()
      setCore((s) => ({ ...s, step: FORM_STEPS[i - 1], dir: "back", errors: {} }))
    },
    toggleLarge: () => setCore((s) => ({ ...s, large: !s.large })),
    reset,
    retry: () => void config.refetch(),
  }

  const idle = useIdleReset(isFormStep(core.step), reset)

  return (
    <KioskContext
      value={{
        state: { ...core, saving: save.isPending, saveError },
        actions,
        meta: { status, syncing, config: config.data, stage, scroller, idle, dock: { keyboard, bar, setBar } },
      }}
    >
      <I18nScope locale={locale} onLocaleChange={actions.setLocale}>
        {/* El idioma del cliente, no el de <html> (el de la app del equipo). */}
        <div lang={locale} className="contents">{children}</div>
      </I18nScope>
    </KioskContext>
  )
}

/**
 * Cabecera: la marca y el idioma del cliente. Con el teclado abierto se aparta
 * (se funde y deja su sitio al formulario, que solo tiene media pantalla).
 */
function KioskHeader() {
  const { state, actions, meta: { dock } } = useKioskFlow()
  const t = useT().kiosk
  const hidden = dock.keyboard > 0
  return (
    <header
      inert={hidden}
      aria-hidden={hidden || undefined}
      className={cn(gutter, "flex shrink-0 items-center justify-between gap-6 transition-opacity duration-quick ease-move", hidden && "h-0 overflow-hidden opacity-0")}
    >
      <BrandWordmark className="w-44" />
      {/* En «Gracias» no se cambia de idioma (reiniciaría la cuenta); mientras se guarda, tampoco. */}
      {state.step !== "done" && (
        <fieldset disabled={state.saving} className="w-64 disabled:opacity-50">
          <Segmented
            label={t.language}
            value={state.locale}
            onChange={actions.setLocale}
            options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAME[l] }))}
            className="[&>button]:h-12 [&>button]:text-base"
          />
        </fieldset>
      )}
    </header>
  )
}

/**
 * Lo que se desplaza: la pantalla, los avisos y «Personal». Deja libre por abajo
 * el alto del teclado y el de la barra de acciones acoplada, para que lo último se
 * pueda subir por encima y el campo enfocado se centre en lo que queda a la vista.
 */
function KioskBody({ children }: { children: React.ReactNode }) {
  const { meta: { dock, scroller } } = useKioskFlow()
  const covered = dock.keyboard + dock.bar
  return (
    <div
      ref={scroller}
      className={cn(gutter, "flex min-h-0 flex-1 flex-col items-center overflow-x-hidden overflow-y-auto overscroll-contain scrollbar-none")}
      style={{ paddingBottom: `calc(${covered}px + max(1rem, env(safe-area-inset-bottom)))`, scrollPaddingBottom: covered + 16, scrollPaddingTop: 16 }}
    >
      {children}
    </div>
  )
}

/** Lo que se ve si no se puede atender: iPad sin autorizar o sin conexión. Mientras carga, nada. */
function KioskStatusMessage() {
  const { meta, actions } = useKioskFlow()
  const t = useT().kiosk
  if (meta.status !== "untrusted" && meta.status !== "offline") return null
  const Icon = meta.status === "untrusted" ? ShieldAlertIcon : WifiOffIcon
  return (
    <section role="alert" className="my-auto flex max-w-xl flex-col items-center gap-6 text-center">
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
  const { state, meta: { idle } } = useKioskFlow()
  const t = useT().kiosk.idle
  return (
    <AlertDialog open={idle.warning} onOpenChange={(open) => { if (!open) idle.stay() }}>
      <AlertDialogContent lang={state.locale} className="gap-6 p-8 data-[size=default]:max-w-md data-[size=default]:sm:max-w-md">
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

/** «Personal»: lleva al PIN. Va dentro del flujo, así que sale en el idioma del cliente. */
function KioskStaff() {
  const t = useT().kiosk
  const router = useRouter()
  return (
    <footer className="flex w-full shrink-0 justify-end pt-4">
      <Button variant="ghost" size="lg" className="text-muted-foreground" onClick={() => router.push("/login")}>{t.staff}</Button>
    </footer>
  )
}

/**
 * El registro del cliente: bienvenida, tres pantallas cortas y «Gracias».
 *
 * <KioskFlow>
 *   <KioskFlow.Header />
 *   <KioskFlow.Body>
 *     <KioskFlow.Steps />
 *     <KioskFlow.Status />
 *     <KioskFlow.Staff />
 *   </KioskFlow.Body>
 *   <KioskFlow.IdleWarning />
 * </KioskFlow>
 */
export const KioskFlow = Object.assign(KioskFlowProvider, {
  Header: KioskHeader,
  Body: KioskBody,
  Steps: KioskSteps,
  Status: KioskStatusMessage,
  IdleWarning: KioskIdleWarning,
  Staff: KioskStaff,
})
