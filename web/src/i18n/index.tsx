"use client"

import { format, formatDistanceToNowStrict, parseISO } from "date-fns"
import { enUS, es as esLocale } from "date-fns/locale"
import { createContext, use, useCallback, useMemo, useState } from "react"
import { DEFAULT_LOCALE, isLocale, type Locale, LOCALE_COOKIE, MESSAGES, type Messages } from "./dict"

export { LOCALE_NAME, LOCALES, type Locale, type Messages } from "./dict"

const DATE_LOCALE = { es: esLocale, en: enUS }

/** Patrones de fecha con nombre: cada idioma ordena el día y el mes a su manera. En español la hora va con «a.m.»/«p.m.» (`aaaa`), como en el iPad. */
const PATTERNS = {
  es: { day: "d MMM yyyy", dayLong: "EEEE d 'de' MMMM", dayLongYear: "d 'de' MMMM 'de' yyyy", dateTimeYear: "d MMM yyyy, h:mm aaaa", dayShort: "EEE d MMM", dayMonth: "d MMM", weekday: "EEE d", weekdayShort: "EEE", monthYear: "MMM yyyy", month: "MMMM yyyy", dateTime: "EEE d MMM, h:mm aaaa", time: "h:mm aaaa" },
  en: { day: "MMM d, yyyy", dayLong: "EEEE, MMMM d", dayLongYear: "MMMM d, yyyy", dateTimeYear: "MMM d, yyyy, h:mm a", dayShort: "EEE, MMM d", dayMonth: "MMM d", weekday: "EEE d", weekdayShort: "EEE", monthYear: "MMM yyyy", month: "MMMM yyyy", dateTime: "EEE, MMM d, h:mm a", time: "h:mm a" },
} satisfies Record<Locale, Record<string, string>>
export type DatePattern = keyof (typeof PATTERNS)["es"]

function formatters(locale: Locale) {
  const l = { locale: DATE_LOCALE[locale] }
  const p = PATTERNS[locale]
  return {
    /** "2026-11-22" (fecha de calendario, sin zona) → "22 nov 2026" */
    day: (ymd?: string | null, pattern: DatePattern = "day") => (ymd ? format(parseISO(ymd), p[pattern], l) : ""),
    dateTime: (iso: string, pattern: DatePattern = "dateTime") => format(new Date(iso), p[pattern], l),
    time: (iso: string) => format(new Date(iso), p.time, l),
    /** "16:30" (hora de reloj, sin fecha) → "4:30 p. m." */
    clock: (hhmm: string) => {
      const [h, m] = hhmm.split(":").map(Number)
      return format(new Date(2000, 0, 1, h, m), p.time, l)
    },
    /** «hace 5 minutos». Menos de un minuto (o un reloj del iPad algo atrasado) es «hace un momento», no «en 0 segundos». */
    ago: (iso: string, now = Date.now()) =>
      now - new Date(iso).getTime() < 60_000 ? MESSAGES[locale].common.justNow : formatDistanceToNowStrict(new Date(iso), { ...l, addSuffix: true }),
    number: (n: number) => n.toLocaleString(locale === "es" ? "es-US" : "en-US"),
  }
}

interface I18nValue {
  locale: Locale
  setLocale: (l: Locale) => void
  t: Messages
  fmt: ReturnType<typeof formatters>
}

const I18nContext = createContext<I18nValue | null>(null)

// Para el código que vive fuera de React (`api`): el idioma activo es el de <html lang>,
// que pone el servidor y actualiza `setLocale`.
export function currentLocale(): Locale {
  const lang = typeof document === "undefined" ? null : document.documentElement.lang
  return isLocale(lang) ? lang : DEFAULT_LOCALE
}
export const currentMessages = () => MESSAGES[currentLocale()]

/** El idioma se guarda en una cookie del dispositivo: el servidor ya pinta la página en ese idioma. */
export function I18nProvider({ initialLocale, children }: { initialLocale: Locale; children: React.ReactNode }) {
  const [locale, setLocaleState] = useState(initialLocale)

  const setLocale = useCallback((l: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`
    document.documentElement.lang = l
    setLocaleState(l)
  }, [])

  const value = useMemo(() => ({ locale, setLocale, t: MESSAGES[locale], fmt: formatters(locale) }), [locale, setLocale])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/**
 * Un idioma propio para un subárbol (el del cliente en el registro), sin tocar la cookie
 * ni <html lang> de la app del equipo. Lo controla quien lo pone: elegir idioma dentro
 * llama a `onLocaleChange`, y el subárbol no se remonta al cambiar.
 */
export function I18nScope({ locale, onLocaleChange, children }: { locale: Locale; onLocaleChange: (l: Locale) => void; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, setLocale: onLocaleChange, t: MESSAGES[locale], fmt: formatters(locale) }), [locale, onLocaleChange])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

function useI18n() {
  const ctx = use(I18nContext)
  if (!ctx) throw new Error("useI18n fuera de I18nProvider")
  return ctx
}

/** Textos del idioma activo: `const t = useT()` y `t.clients.title`. */
export const useT = () => useI18n().t
/** Fechas y números en el idioma activo: `const fmt = useFormat()` y `fmt.day(ymd)`. */
export const useFormat = () => useI18n().fmt
/** El idioma para date-fns (nombres de meses y días), para lo que arma sus propias fechas. */
export const useDateLocale = () => DATE_LOCALE[useI18n().locale]
export function useLocale() {
  const { locale, setLocale } = useI18n()
  return { locale, setLocale }
}
