"use client"

import { useQuery } from "@tanstack/react-query"
import { BarChart3Icon, CalendarDaysIcon, ChevronDownIcon, LogOutIcon, MegaphoneIcon, MonitorSmartphoneIcon, PhoneIcon, SettingsIcon, SunIcon, TriangleAlertIcon, UsersIcon, WifiOffIcon, XIcon } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect } from "react"
import { LanguageSwitch, ThemeSwitch } from "@/components/appearance"
import { Avatar } from "@/components/avatar"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useT } from "@/i18n"
import { api } from "@/lib/api"
import { useKiosk } from "@/lib/kiosk"
import { usePrefetch } from "@/lib/prefetch"
import { useSession } from "@/lib/session"
import type { CallItem } from "@/lib/types"
import { BrandMark, BrandWordmark } from "@/components/brand"
import { fadeIn } from "@/components/ui/motion"
import { cn } from "@/lib/utils"

export function AppShell({ children }: { children: React.ReactNode }) {
  const t = useT()
  const { user, loading, offline, retry, can } = useSession()
  const router = useRouter()
  const path = usePathname()
  const prefetch = usePrefetch()
  // Modo registro: manda a /registro antes que cualquier otra cosa y no pinta nada.
  const kiosk = useKiosk()
  const calls = useQuery({
    queryKey: ["calls"],
    queryFn: () => api<CallItem[]>("/calls"),
    enabled: !!user && kiosk === false,
    refetchInterval: 60_000,
  })

  useEffect(() => {
    if (kiosk) router.replace("/registro")
  }, [kiosk, router])

  useEffect(() => {
    if (kiosk === false && !loading && !user && !offline) router.replace("/login")
  }, [kiosk, loading, user, offline, router])

  // Sin leer la marca (hidratación) o en modo registro no se pinta nada.
  if (kiosk !== false) return null

  if (!user && offline && !loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
        <span className="flex size-16 items-center justify-center rounded-2xl bg-muted">
          <WifiOffIcon className="size-7 text-muted-foreground" aria-hidden />
        </span>
        <div className="grid gap-1">
          <p className="text-lg font-semibold">{t.shell.offline.title}</p>
          <p className="text-muted-foreground">{t.shell.offline.body}</p>
        </div>
        <Button size="lg" onClick={retry}>{t.common.retry}</Button>
      </div>
    )
  }
  if (!user) return null

  const nav = [
    { href: "/", label: t.shell.nav.today, icon: SunIcon },
    { href: "/clientes", label: t.shell.nav.clients, icon: UsersIcon },
    { href: "/agenda", label: t.shell.nav.agenda, icon: CalendarDaysIcon },
    { href: "/llamar", label: t.shell.nav.calls, icon: PhoneIcon, count: calls.data?.length },
    ...(can("campaigns.send") ? [{ href: "/campanas", label: t.shell.nav.campaigns, icon: MegaphoneIcon }] : []),
    ...(can("settings.manage")
      ? [
          { href: "/panel", label: t.shell.nav.panel, icon: BarChart3Icon },
          { href: "/ajustes", label: t.shell.nav.settings, icon: SettingsIcon },
        ]
      : []),
  ]
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href))

  return (
    <div className="relative flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <BrandMark className="xl:hidden" />
            <BrandWordmark className="hidden h-5 xl:block" />
          </Link>
          <nav aria-label={t.shell.mainNav} className="scrollbar-none flex flex-1 gap-1 overflow-x-auto py-1">
            {nav.map(({ href, label, icon: Icon, count }) => (
              <Link
                key={href}
                href={href}
                onPointerDown={() => prefetch.section(href)}
                aria-current={active(href) ? "page" : undefined}
                aria-label={count ? `${label} (${count})` : label}
                className={cn(
                  "relative flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors duration-quick ease-enter",
                  // iPad en vertical: icono encima del nombre, como una barra de pestañas, para que quepan todas.
                  "md:max-lg:h-12 md:max-lg:flex-col md:max-lg:justify-center md:max-lg:gap-0.5 md:max-lg:px-2.5 md:max-lg:text-[11px] md:max-lg:leading-none",
                  "hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                  "aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary dark:aria-[current=page]:bg-primary/15",
                )}
              >
                <Icon className="size-[1.125rem]" aria-hidden />
                <span className="hidden md:inline">{label}</span>
                {!!count && (
                  <span className="min-w-5 rounded-full bg-warning px-1.5 text-center text-xs font-semibold text-warning-foreground tabular-nums md:max-lg:absolute md:max-lg:top-0 md:max-lg:right-0.5 md:max-lg:min-w-4 md:max-lg:px-1 md:max-lg:text-[10px] md:max-lg:leading-4">{count}</span>
                )}
              </Link>
            ))}
          </nav>
          <UserMenu />
        </div>
      </header>
      <WeakPinNotice />
      <main key={path} className={cn("mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-16 sm:px-6", fadeIn)}>{children}</main>
    </div>
  )
}

/** Franja bajo la cabecera: empuja el contenido en vez de taparlo y se queda hasta que se cierra. */
function WeakPinNotice() {
  const t = useT()
  const { weakPin, dismissWeakPin } = useSession()
  if (!weakPin) return null
  return (
    <div role="status" className="animate-in border-b border-warning/40 bg-warning/10 duration-300 ease-out-soft fade-in-0 slide-in-from-top-1">
      <div className="mx-auto flex max-w-6xl items-center gap-3 py-1 pr-2 pl-4 text-sm sm:pr-4 sm:pl-6">
        <TriangleAlertIcon aria-hidden className="size-4 shrink-0 text-warning" />
        <p className="min-w-0 flex-1 py-2">{t.common.weakPin}</p>
        <button
          type="button"
          aria-label={t.common.close}
          onClick={dismissWeakPin}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground outline-none transition-[background-color,color,scale] duration-150 hover:bg-warning/15 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95"
        >
          <XIcon aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  )
}

/** Quién está usando la app, la apariencia del dispositivo y el cambio de usuario. */
function UserMenu() {
  const t = useT()
  const { user, logout, enterKiosk } = useSession()
  const router = useRouter()
  if (!user) return null
  return (
    <Popover>
      <PopoverTrigger
        aria-label={t.shell.userMenu}
        className="group/user-menu flex h-11 items-center gap-2.5 rounded-xl pr-2 pl-1.5 text-sm outline-none transition-[background-color,scale] duration-150 ease-out hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98] aria-expanded:bg-muted"
      >
        <Avatar initials={user.initials} />
        <span className="hidden text-left leading-tight lg:block">
          <span className="block font-medium">{user.fullName}</span>
          <span className="block text-xs text-muted-foreground">{t.common.role[user.role]}</span>
        </span>
        <ChevronDownIcon className="size-4 text-muted-foreground transition-[rotate,color] duration-200 ease-out-soft group-aria-expanded/user-menu:rotate-180 group-aria-expanded/user-menu:text-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[22rem] gap-4 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <Avatar initials={user.initials} className="size-11 text-sm" />
          <div className="min-w-0 leading-tight">
            <p className="truncate font-semibold">{user.fullName}</p>
            <p className="text-sm text-muted-foreground">{t.common.role[user.role]}</p>
          </div>
        </div>
        <div className="grid gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t.shell.appearance.theme}</p>
          <ThemeSwitch />
        </div>
        <div className="grid gap-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t.shell.appearance.language}</p>
          <LanguageSwitch />
        </div>
        <Button
          variant="outline"
          size="lg"
          onClick={async () => { await logout(); router.replace("/login") }}
        >
          <LogOutIcon aria-hidden /> {t.shell.switchUser}
        </Button>
        <div className="grid gap-1.5">
          <Button
            variant="outline"
            size="lg"
            onClick={() => { enterKiosk(); router.replace("/registro") }}
          >
            <MonitorSmartphoneIcon aria-hidden /> {t.shell.kioskMode}
          </Button>
          <p className="text-xs text-muted-foreground text-pretty">{t.shell.kioskHint}</p>
        </div>
      </PopoverContent>
    </Popover>
  )
}
