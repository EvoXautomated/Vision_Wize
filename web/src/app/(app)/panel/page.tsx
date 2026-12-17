"use client"

import { useQuery } from "@tanstack/react-query"
import { ChevronRightIcon, CircleAlertIcon, TriangleAlertIcon } from "lucide-react"
import Link from "next/link"
import { TagBadge } from "@/components/badges"
import { QueryStatus } from "@/components/query-status"
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useFormat, useT } from "@/i18n"
import { api } from "@/lib/api"
import { useSession } from "@/lib/session"
import { cn } from "@/lib/utils"

interface Dashboard {
  date: string
  clients: { total: number; newThisMonth: number }
  visits: { thisMonth: number; deliveredThisMonth: number; weekly: { week: string; visits: number }[] }
  exams: { overdue: number; dueNextMonth: number }
  appointments: { next7Days: number; noShowRate30: number | null }
  messages: { sent30: number; delivered30: number; failed30: number; pending: number; pendingCalls: number; unsubscribed30: number }
  sellers: { id: string; fullName: string; deliveredThisMonth: number; newClientsThisMonth: number }[]
  tags: { name: string; color: string; clients: number }[]
}

const focusRing = "outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

export default function PanelPage() {
  const t = useT().panel
  const fmt = useFormat()
  const { can } = useSession()
  const d = useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("/dashboard"), enabled: can("settings.manage"), refetchInterval: 60_000 })
  if (!can("settings.manage")) return <p className="p-8 text-center text-muted-foreground">{t.ownerOnly}</p>
  const data = d.data
  if (!data) return d.isError ? <QueryStatus query={d} label={t.queryLabel} /> : <PanelSkeleton label={t.loading} />

  const weekly = data.visits.weekly
  const maxWeek = Math.max(1, ...weekly.map((w) => w.visits))
  const totalWeeks = weekly.reduce((sum, w) => sum + w.visits, 0)
  const maxSeller = Math.max(0, ...data.sellers.map((s) => s.deliveredThisMonth))
  const m = data.messages

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h1 className="text-step">{t.title}</h1>
          <p className="text-muted-foreground first-letter:uppercase">{fmt.day(data.date, "month")}</p>
        </div>
        <p className="text-sm text-muted-foreground tabular-nums">{t.updatedAt(fmt.time(new Date(d.dataUpdatedAt).toISOString()))}</p>
      </header>

      {/* Las cuatro cifras del mes en una sola superficie: las separa una línea, no cuatro tarjetas. */}
      <Card className="gap-0 py-0">
        <dl className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
          <Stat label={t.clients} value={fmt.number(data.clients.total)} hint={t.newThisMonth(data.clients.newThisMonth)} />
          <Stat label={t.visitsThisMonth} value={fmt.number(data.visits.thisMonth)} hint={t.glassesDelivered(data.visits.deliveredThisMonth)} />
          <Stat
            label={t.overdueExams}
            value={fmt.number(data.exams.overdue)}
            hint={t.dueNextMonth(data.exams.dueNextMonth)}
            href="/clientes?revision=overdue"
            warn={data.exams.overdue > 0}
          />
          <Stat
            label={t.upcomingAppointments}
            value={fmt.number(data.appointments.next7Days)}
            hint={data.appointments.noShowRate30 == null ? t.noNoShowData : t.noShowRate(Math.round(data.appointments.noShowRate30 * 100))}
            href="/agenda"
          />
        </dl>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <Title>{t.weeklyVisits}</Title>
            <CardDescription>{t.weeklyVisitsTotal(totalWeeks, weekly.length)}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col">
            <div className="flex flex-1 flex-col" role="img" aria-label={t.weeklyVisitsAria(weekly.map((w) => w.visits).join(", "))}>
              <div className="relative flex min-h-36 flex-1 items-end gap-2 border-b border-border">
                {totalWeeks === 0 && <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">{t.noVisits}</p>}
                {weekly.map((w) => (
                  <Tooltip key={w.week}>
                    <TooltipTrigger render={<div className="flex flex-1 flex-col justify-end self-stretch" />}>
                      {w.visits > 0 && <span className="pb-1 text-center text-xs font-medium tabular-nums">{fmt.number(w.visits)}</span>}
                      {w.visits > 0 && <div className="mx-auto w-full max-w-10 rounded-t-[4px] bg-brand-olive" style={{ height: `${(w.visits / maxWeek) * 82}%`, minHeight: 4 }} />}
                    </TooltipTrigger>
                    <TooltipContent>{t.weekOf(fmt.day(w.week, "dayMonth"), w.visits)}</TooltipContent>
                  </Tooltip>
                ))}
              </div>
              <div className="mt-1.5 flex gap-2">
                {weekly.map((w, i) => (
                  <span key={w.week} className={cn("flex-1 text-center text-xs whitespace-nowrap text-muted-foreground", i === weekly.length - 1 && "font-medium text-foreground")}>
                    {fmt.day(w.week, "dayMonth")}
                  </span>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><Title>{t.sellersThisMonth}</Title></CardHeader>
          <CardContent>
            {!data.sellers.length ? (
              <p className="text-sm text-muted-foreground">{t.noSellers}</p>
            ) : (
              <table className="w-full table-fixed text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th scope="col" className="pb-2 font-medium">{t.colSeller}</th>
                    {maxSeller > 0 && <td aria-hidden className="w-[28%]" />}
                    <th scope="col" className="w-20 pb-2 text-right font-medium whitespace-nowrap">{t.colDeliveries}</th>
                    <th scope="col" className="w-32 pb-2 text-right font-medium whitespace-nowrap">{t.colNewClients}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sellers.map((s) => (
                    <tr key={s.id} className="border-t border-border">
                      <th scope="row" className="truncate py-3 text-left font-medium" title={s.fullName}>{s.fullName}</th>
                      {maxSeller > 0 && (
                        <td aria-hidden className="pl-4">
                          <div className="h-1.5 rounded-full bg-brand-gold" style={{ width: `${(s.deliveredThisMonth / maxSeller) * 100}%` }} />
                        </td>
                      )}
                      <td className="py-3 text-right tabular-nums">{fmt.number(s.deliveredThisMonth)}</td>
                      <td className="py-3 text-right tabular-nums">{fmt.number(s.newClientsThisMonth)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Esta fila no se estira: una lista larga de etiquetas no deja un hueco en la tarjeta de mensajes. */}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <Title>{t.messages}</Title>
            <CardDescription>{t.last30}</CardDescription>
          </CardHeader>
          <CardContent>
            {/* La segunda columna lleva la etiqueta más larga («SMS entregados»): algo más ancha para que no se corte. */}
            <dl className="grid grid-cols-[1fr_1.35fr_1fr_1fr] divide-x divide-border">
              <Figure label={t.sent} value={fmt.number(m.sent30)} />
              <Figure label={t.delivered} value={fmt.number(m.delivered30)} />
              <Figure label={t.failed} value={fmt.number(m.failed30)} alert={m.failed30 > 0} />
              <Figure label={t.unsubscribed} value={fmt.number(m.unsubscribed30)} />
            </dl>
          </CardContent>
          {/* Lo que está pendiente ahora no es de los 30 días: va aparte, con su acceso. */}
          <CardFooter className="justify-between gap-4 py-0 pr-2">
            <span className="text-sm text-muted-foreground">{t.queuedNow(m.pending)}</span>
            <Link href="/llamar" className={cn("flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium transition-colors hover:bg-muted active:bg-muted", focusRing)}>
              {t.toCallNow(m.pendingCalls)}
              <ChevronRightIcon className="size-4 text-muted-foreground/60" aria-hidden />
            </Link>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader><Title>{t.tags}</Title></CardHeader>
          <CardContent>
            {!data.tags.length ? (
              <p className="text-sm text-muted-foreground">{t.noTags}</p>
            ) : (
              <ul className="-my-1 divide-y divide-border">
                {data.tags.map((tag) => (
                  <li key={tag.name}>
                    <Link
                      href={`/clientes?etiqueta=${encodeURIComponent(tag.name)}`}
                      className={cn("-mx-2 flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm transition-colors hover:bg-muted active:bg-muted", focusRing)}
                    >
                      <span className="flex min-w-0 flex-1"><TagBadge tag={tag} /></span>
                      <span className="tabular-nums text-muted-foreground">{t.clientCount(tag.clients, fmt.number(tag.clients))}</span>
                      <ChevronRightIcon className="size-4 text-muted-foreground/60" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function Title({ children }: { children: React.ReactNode }) {
  return <h2 className="font-heading text-base leading-snug font-medium">{children}</h2>
}

/** Una cifra del mes. Con `href` toda la celda es un enlace a la lista que hay detrás del número. */
function Stat({ label, value, hint, href, warn }: { label: string; value: string; hint: string; href?: string; warn?: boolean }) {
  const body = (
    <>
      <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {warn && (
          <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-warning text-warning-foreground">
            <TriangleAlertIcon className="size-2.5" strokeWidth={2.5} aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {href && <ChevronRightIcon className="size-4 shrink-0 opacity-60" aria-hidden />}
      </dt>
      <dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className="mt-0.5 text-sm text-muted-foreground">{hint}</dd>
    </>
  )
  return href ? (
    <Link href={href} className={cn("block bg-card p-4 transition-colors hover:bg-muted/60 active:bg-muted focus-visible:ring-inset", focusRing)}>{body}</Link>
  ) : (
    <div className="bg-card p-4">{body}</div>
  )
}

function Figure({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className="px-3 first:pl-0 last:pr-0">
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 flex items-center gap-1.5 text-xl font-semibold tabular-nums", alert && "text-destructive")}>
        {value}
        {alert && <CircleAlertIcon className="size-4" aria-hidden />}
      </dd>
    </div>
  )
}

/** La misma forma que el panel, para que nada salte al llegar los datos. */
function PanelSkeleton({ label }: { label: string }) {
  return (
    <div aria-live="polite" className="grid gap-5">
      <span className="sr-only">{label}</span>
      <div className="grid gap-2">
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-5 w-40" />
      </div>
      <Skeleton className="h-[7.25rem] rounded-2xl" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Skeleton className="h-60 rounded-2xl" />
        <Skeleton className="h-60 rounded-2xl opacity-80" />
        <Skeleton className="h-44 rounded-2xl opacity-60" />
        <Skeleton className="h-44 rounded-2xl opacity-40" />
      </div>
    </div>
  )
}
