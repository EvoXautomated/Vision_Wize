"use client"

import { createContext, use } from "react"
import type { Locale } from "@/i18n"
import type { KioskDraft, KioskErrors, KioskFormStep } from "@/lib/kiosk"
import type { KioskConfig } from "@/lib/types"

export type KioskStep = "welcome" | KioskFormStep | "done"

/** Si la pantalla puede atender: la configuración llegó, el iPad no está autorizado o no hay conexión. */
export type KioskStatus = "loading" | "ready" | "untrusted" | "offline"

export interface KioskState {
  step: KioskStep
  /** Hacia dónde se movió el cliente la última vez: decide de qué lado entra la pantalla. */
  dir: "forward" | "back"
  /** Idioma que eligió el cliente, solo para este registro. */
  locale: Locale
  draft: KioskDraft
  errors: KioskErrors
  saving: boolean
  /** Error del envío, ya redactado para el cliente. Se ve en la pantalla a la que se volvió. */
  saveError: string | null
  /**
   * Con qué nombre y en qué idioma se le dan las gracias. Sobrevive a `reset`
   * (la «Gracias» que sale se sigue viendo igual mientras se funde) y se vacía
   * en `start`: no se ve en ninguna otra pantalla.
   */
  thanks: { name: string; locale: Locale } | null
  /** Letra más grande, solo para este cliente. */
  large: boolean
}

export interface KioskActions {
  setLocale: (l: Locale) => void
  /** Elige idioma y abre «name». */
  start: (l: Locale) => void
  update: <K extends keyof KioskDraft>(key: K, value: KioskDraft[K]) => void
  /** Valida la pantalla actual; con errores enfoca el primero; sin errores avanza, y en «extras» envía. */
  next: () => void
  /** Pantalla anterior; en «name» equivale a `reset`. */
  back: () => void
  toggleLarge: () => void
  /** Vacía todo (menos `thanks`) y vuelve a la bienvenida, en español y con la letra normal. */
  reset: () => void
  retry: () => void
}

export interface KioskMeta {
  status: KioskStatus
  /** Cambió el idioma y aún no llegó su texto legal: no se puede terminar el registro. */
  syncing: boolean
  config: KioskConfig | undefined
  /** La pantalla viva del escenario (la que sale no cuenta): ahí se busca el campo con error. */
  stage: React.RefObject<HTMLDivElement | null>
  /** Lo que se desplaza detrás de la barra acoplada (`KioskFlow.Body`): vuelve arriba al cambiar de pantalla. */
  scroller: React.RefObject<HTMLDivElement | null>
  idle: { warning: boolean; secondsLeft: number; stay: () => void }
  dock: KioskDock
}

/** El pie de la pantalla: el teclado en pantalla, la barra de acciones acoplada y lo que se desplaza detrás. */
export interface KioskDock {
  /** Px que tapa el teclado en pantalla (0 si está cerrado). */
  keyboard: number
  /** Alto de la barra de acciones (0 si la pantalla no tiene). Lo mide `StepBar`. */
  bar: number
  setBar: (px: number) => void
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
