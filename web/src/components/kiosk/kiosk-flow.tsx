"use client"

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query"
import { MoonIcon, SunIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { Segmented } from "@/components/appearance"
import { BrandWordmark } from "@/components/brand"
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { countdown, press } from "@/components/ui/motion"
import { I18nScope, LOCALE_NAME, LOCALES, type Locale, useT } from "@/i18n"
import { MESSAGES } from "@/i18n/dict"
import { api, ApiError } from "@/lib/api"
import { localYmd } from "@/lib/format"
import { EMPTY_DRAFT, FORM_STEPS, type KioskDraft, type KioskErrors, type KioskFormStep, kioskBody, kioskErrors, kioskFailure, kioskStepErrors, kioskThemeStore, STEP_FIELDS, stepOfErrors, useKioskTheme, withConsent, withoutConsents } from "@/lib/kiosk"
import type { KioskConfig } from "@/lib/types"
import { IDLE, useIdleReset } from "@/lib/use-idle-reset"
import { useKeyboardInset } from "@/lib/use-keyboard-inset"
import { cn } from "@/lib/utils"
import { type KioskActions, KioskContext, type KioskState, type KioskStatus, type KioskStep, useKioskFlow } from "./kiosk-context"
import { KioskAura } from "./kiosk-aura"
import { bigButton, gutter } from "./kiosk-parts"
import { KioskStatusScreen } from "./kiosk-status"
import { KioskSteps } from "./kiosk-steps"

type Core = Omit<KioskState, "saving" | "saveError">

const INITIAL: Core = { step: "welcome", dir: "forward", locale: "es", draft: EMPTY_DRAFT, errors: {}, thanks: null, large: false }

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
        if (mine === round.current) setCore((s) => ({ ...s, step: "done", dir: "forward", draft: EMPTY_DRAFT, errors: {}, thanks: { name: d.firstName.trim(), locale: s.locale } }))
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

  // «Aa»: todo lo medido en rem crece a la vez. Solo para este cliente: se quita en `reset` y al salir.
  useEffect(() => {
    if (!core.large) return
    const root = document.documentElement
    root.style.fontSize = "125%"
    return () => {
      root.style.removeProperty("font-size")
    }
  }, [core.large])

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
 * Cabecera: la marca y, a la derecha, el idioma (solo en las tres pantallas), claro u
 * oscuro y «Aa» (en la bienvenida y las pantallas). Mientras carga no se pinta: la marca va al
 * centro (`KioskFlow.Status`). Con el teclado abierto se aparta (se funde y deja
 * su sitio al formulario, que solo tiene media pantalla; `-mb-4` devuelve la separación de `main`).
 */
function KioskHeader() {
  const { state, actions, meta: { dock, status } } = useKioskFlow()
  const t = useT().kiosk
  if (status === "loading") return null
  const ready = status === "ready"
  const hidden = dock.keyboard > 0
  return (
    <header
      inert={hidden}
      aria-hidden={hidden || undefined}
      className={cn(gutter, "flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-3 transition-opacity duration-quick ease-move", hidden && "-mb-4 h-0 min-h-0 overflow-hidden opacity-0")}
    >
      {/* En la bienvenida el logo va en el centro, grande: aquí no se repite. */}
      {!(ready && state.step === "welcome") && <BrandWordmark className="w-36 shrink-0 sm:w-44" />}
      {ready && state.step !== "done" && (
        // En un teléfono, con la letra grande, bajan a una segunda línea.
        <div className="ml-auto flex items-center gap-3">
          {/* Mientras se guarda no se cambia de idioma. */}
          {isFormStep(state.step) && (
            <fieldset disabled={state.saving} className="disabled:opacity-50">
              <Segmented
                label={t.language}
                value={state.locale}
                onChange={actions.setLocale}
                options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAME[l] }))}
                className="[&>button]:h-12 [&>button]:px-4 [&>button]:text-lg"
              />
            </fieldset>
          )}
          <ThemeToggle />
          <TextSize />
        </div>
      )}
    </header>
  )
}

/**
 * Claro u oscuro: la apariencia del registro en este iPad. Enseña a qué cambia (la luna
 * en claro, el sol en oscuro) y se queda puesta para los siguientes clientes.
 */
function ThemeToggle() {
  const t = useT().kiosk
  const theme = useKioskTheme()
  const dark = theme === "dark"
  const Icon = dark ? SunIcon : MoonIcon
  return (
    <Button
      variant="outline"
      size="lg"
      aria-pressed={dark}
      aria-label={t.darkMode}
      className={cn("h-14 w-16 rounded-control", press)}
      onClick={() => kioskThemeStore.set(dark ? "light" : "dark")}
    >
      <Icon aria-hidden className="size-6" />
    </Button>
  )
}

/** «Aa»: letra más grande para este cliente. Pulsado, en el oliva de la marca. */
function TextSize() {
  const { state, actions } = useKioskFlow()
  const t = useT().kiosk
  return (
    <Button
      variant="outline"
      size="lg"
      aria-pressed={state.large}
      aria-label={t.textSize}
      className={cn(
        "h-14 w-16 gap-0 rounded-control font-semibold",
        "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90",
        press,
      )}
      onClick={actions.toggleLarge}
    >
      <span aria-hidden className="text-lg leading-none">A</span>
      <span aria-hidden className="text-2xl leading-none">a</span>
    </Button>
  )
}

/**
 * Lo que se desplaza: la pantalla, los avisos y «Personal». Deja libre por abajo
 * el alto del teclado y el de la barra de acciones acoplada, para que lo último se
 * pueda subir por encima y el campo enfocado se centre en lo que queda a la vista.
 * El margen seguro de abajo lo pone la barra cuando la hay; si no, va aquí.
 */
function KioskBody({ children }: { children: React.ReactNode }) {
  const { meta: { dock, scroller } } = useKioskFlow()
  const covered = dock.keyboard + dock.bar
  return (
    <div
      ref={scroller}
      className={cn(gutter, "flex min-h-0 flex-1 flex-col items-center overflow-x-hidden overflow-y-auto overscroll-contain scrollbar-none")}
      style={{ paddingBottom: dock.bar > 0 ? `calc(${covered}px + 1rem)` : `calc(${covered}px + max(1rem, env(safe-area-inset-bottom)))`, scrollPaddingBottom: covered + 16, scrollPaddingTop: 16 }}
    >
      {children}
    </div>
  )
}

/** Lo que dura el anillo de «¿Sigue ahí?»: los segundos de gracia. */
const GRACE_S = IDLE.graceMs / 1000

/**
 * «¿Sigue ahí?»: tras un minuto quieto, 15 segundos para seguir antes de borrar la
 * pantalla. El número va dentro de un anillo que se vacía en ese tiempo. Lo que se
 * lee en voz alta es el aviso tal como apareció, una vez; la cuenta no se anuncia.
 */
function KioskIdleWarning() {
  const { state, meta: { idle } } = useKioskFlow()
  const t = useT().kiosk.idle
  return (
    <AlertDialog open={idle.warning} onOpenChange={(open) => { if (!open) idle.stay() }}>
      <AlertDialogContent lang={state.locale} className="kiosk gap-6 p-8 data-[size=default]:max-w-md data-[size=default]:sm:max-w-md">
        <AlertDialogHeader className="place-items-center text-center sm:group-data-[size=default]/alert-dialog-content:place-items-center sm:group-data-[size=default]/alert-dialog-content:text-center">
          <span aria-hidden className="relative mb-2 grid size-24 place-items-center">
            <svg viewBox="0 0 48 48" className="absolute inset-0 size-full -rotate-90">
              <circle cx="24" cy="24" r="21" fill="none" strokeWidth="3" className="stroke-muted" />
              <circle cx="24" cy="24" r="21" fill="none" strokeWidth="3" strokeLinecap="round" pathLength={1} className={cn("stroke-primary", countdown)} style={{ animationDuration: `${IDLE.graceMs}ms` }} />
            </svg>
            <span className="text-step tabular-nums">{idle.secondsLeft}</span>
          </span>
          <AlertDialogTitle className="text-step">{t.title}</AlertDialogTitle>
          <AlertDialogDescription className="text-kiosk text-muted-foreground">
            <span aria-hidden className="tabular-nums">{t.body(idle.secondsLeft)}</span>
            <span className="sr-only">{t.body(GRACE_S)}</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="-mx-8 -mb-8 justify-center p-6 sm:justify-center">
          <Button size="lg" className={cn(bigButton, press)} onClick={idle.stay}>{t.stay}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** «Personal»: lleva al PIN. Va dentro del flujo, así que sale en el idioma del cliente. */
function KioskStaff() {
  const { meta } = useKioskFlow()
  const t = useT().kiosk
  const router = useRouter()
  // Mientras carga, solo la marca.
  if (meta.status === "loading") return null
  return (
    <footer className="flex w-full shrink-0 justify-end pt-4">
      <Button variant="ghost" size="lg" className="h-12 text-lg text-muted-foreground" onClick={() => router.push("/login")}>{t.staff}</Button>
    </footer>
  )
}

/**
 * El registro del cliente: bienvenida, tres pantallas cortas y «Gracias».
 *
 * <KioskFlow>
 *   <KioskFlow.Aura />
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
  Aura: KioskAura,
  Header: KioskHeader,
  Body: KioskBody,
  Steps: KioskSteps,
  Status: KioskStatusScreen,
  IdleWarning: KioskIdleWarning,
  Staff: KioskStaff,
})
