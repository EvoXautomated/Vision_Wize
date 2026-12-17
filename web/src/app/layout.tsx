import type { Metadata, Viewport } from "next"
import { cookies } from "next/headers"
import "./globals.css"
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE } from "@/i18n/dict"
import { Providers } from "./providers"

// Pantallas de arranque del iPad (las genera `npm run splash`). La consulta lleva
// el tamaño en puntos (la mitad de los píxeles), el factor 2 y la orientación.
const SPLASH_SIZES = [
  [1536, 2048],
  [1620, 2160],
  [1640, 2360],
  [1668, 2388],
  [2048, 2732],
] as const

const startupImage = SPLASH_SIZES.flatMap(([w, h]) =>
  (
    [
      ["portrait", w, h],
      ["landscape", h, w],
    ] as const
  ).map(([orientation, pw, ph]) => ({
    url: `/splash/splash-${pw}x${ph}.png`,
    media: `(device-width: ${w / 2}px) and (device-height: ${h / 2}px) and (-webkit-device-pixel-ratio: 2) and (orientation: ${orientation})`,
  })),
)

export const metadata: Metadata = {
  title: "Vision Wize · Clientes",
  description: "Clientes, visitas y agenda de la óptica",
  appleWebApp: { capable: true, title: "Vision Wize", statusBarStyle: "default", startupImage },
  icons: { icon: "/icon.png", apple: "/apple-touch-icon.png" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // iPad: evita que Safari amplíe la página al enfocar un campo. El zoom con
  // los dedos sigue funcionando (iOS no aplica este límite al gesto).
  maximumScale: 1,
  // La barra del navegador acompaña al tema (mismos tonos que --background).
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f1e8" },
    { media: "(prefers-color-scheme: dark)", color: "#14140e" },
  ],
  colorScheme: "light dark",
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // El idioma elegido en el dispositivo viaja en una cookie: la página ya sale en ese idioma.
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value
  const locale = isLocale(saved) ? saved : DEFAULT_LOCALE
  return (
    // next-themes pone la clase del tema antes de pintar: de ahí suppressHydrationWarning.
    <html lang={locale} suppressHydrationWarning>
      <body style={{ ["--font-heading" as string]: "var(--font-sans)" }}>
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  )
}
