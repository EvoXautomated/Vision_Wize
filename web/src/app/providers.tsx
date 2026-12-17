"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider } from "next-themes"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { Toaster } from "@/components/ui/sonner"
import { I18nProvider, type Locale } from "@/i18n"
import { useKioskTheme } from "@/lib/kiosk"
import { SessionProvider } from "@/lib/session"

export function Providers({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  // El registro del cliente tiene su propia apariencia (clara si nadie la cambia), sea cual
  // sea el modo del dispositivo o el tema de la app del equipo: se elige en su cabecera.
  const pathname = usePathname()
  const kioskTheme = useKioskTheme()
  const forcedTheme = pathname === "/registro" || pathname?.startsWith("/registro/") ? kioskTheme : undefined
  const [client] = useState(
    () =>
      new QueryClient({
        // Los datos se guardan media hora: al volver a una sección se ve lo último al
        // instante y se refresca por detrás, sin pasar otra vez por el esqueleto.
        defaultOptions: { queries: { staleTime: 15_000, gcTime: 30 * 60_000, refetchOnWindowFocus: true, retry: 1 } },
      }),
  )
  return (
    <ThemeProvider forcedTheme={forcedTheme} attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange storageKey="optica.theme">
      <I18nProvider initialLocale={locale}>
        <QueryClientProvider client={client}>
          <SessionProvider>{children}</SessionProvider>
          <Toaster position="top-center" richColors />
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>
  )
}
