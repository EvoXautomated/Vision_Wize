"use client"

import { createContext, use } from "react"
import type { Locale } from "@/i18n"
import type { KioskDraft, KioskErrors } from "@/lib/kiosk"
import type { KioskConfig } from "@/lib/types"

export type KioskStep = "welcome" | "details" | "consent" | "done"

/** Si la pantalla puede atender: la configuración llegó, el iPad no está autorizado o no hay conexión. */
export type KioskStatus = "loading" | "ready" | "untrusted" | "offline"

export interface KioskState {
  step: KioskStep
  /** Idioma que eligió el cliente, solo para este registro. */
  locale: Locale
  draft: KioskDraft
  errors: KioskErrors
  saving: boolean
  /** Error del envío, ya redactado para el cliente. Si algo de «Sus datos» no valía, se ve en ese paso. */
  saveError: string | null
  /** Nombre con el que se le da las gracias. */
  name: string
}

export interface KioskActions {
  setLocale: (l: Locale) => void
  start: () => void
  update: <K extends keyof KioskDraft>(key: K, value: KioskDraft[K]) => void
  /** Valida «Sus datos» y pasa a «Avisos y privacidad», o enfoca el primer error. */
  next: () => void
  back: () => void
  submit: () => void
  /** Vacía todo y vuelve a la bienvenida, en español. */
  reset: () => void
  retry: () => void
}

export interface KioskMeta {
  status: KioskStatus
  /** Cambió el idioma y aún no llegó su texto legal: no se puede terminar el registro. */
  syncing: boolean
  config: KioskConfig | undefined
  form: React.RefObject<HTMLFormElement | null>
  idle: { warning: boolean; secondsLeft: number; stay: () => void }
}

export interface KioskContextValue {
  state: KioskState
  actions: KioskActions
  meta: KioskMeta
}

export const KioskContext = createContext<KioskContextValue | null>(null)

export function useKioskFlow() {
  const ctx = use(KioskContext)
  if (!ctx) throw new Error("useKioskFlow fuera de KioskFlow")
  return ctx
}

/** El contexto, solo si la pantalla está lista y en ese paso (cada paso se pinta a sí mismo cuando le toca). */
export function useKioskStep(step: KioskStep) {
  const ctx = useKioskFlow()
  return ctx.meta.status === "ready" && ctx.state.step === step ? ctx : null
}
