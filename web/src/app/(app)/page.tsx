"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRightIcon, CalendarCheckIcon, PhoneIcon, PlusIcon, StoreIcon, TabletSmartphoneIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { BrandArt } from "@/components/brand-art"
import { ClientPicker } from "@/components/client-picker"
import { QueryStatus } from "@/components/query-status"
import { nextStep, useVisitStatus, VisitDialog } from "@/components/visit-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { useFormat, useT } from "@/i18n"
import { api } from "@/lib/api"
import { formatPhone } from "@/lib/format"
import { usePrefetch } from "@/lib/prefetch"
import { registrationLabel } from "@/lib/registration"
import { useSession } from "@/lib/session"
import type { Appointment, Client, Registration, Settings, Visit, VisitStatus } from "@/lib/types"

interface Today {
  date: string
  visits: Visit[]
  appointments: Appointment[]
  pendingCalls: number
  /** Registros del modo registro de todo el día, resueltos o no, del más antiguo al más reciente. */
  registrations: (Registration & { client: { id: string; fullName: string } })[]
}

const COLUMNS: VisitStatus[] = ["reception", "exam", "sale", "lab", "ready"]

export default function TodayPage() {
  const qc = useQueryClient()
  const t = useT()
  const fmt = useFormat()
  const { user, can } = useSession()
  const prefetch = usePrefetch()
  const today = useQuery({ queryKey: ["today"], queryFn: () => api<Today>("/today"), refetchInterval: 20_000 })
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => api<Settings>("/settings"), enabled: can("settings.manage") })
  const missingBusiness = settings.data && (!settings.data.business.phone || settings.data.business.name === "Mi Óptica")
  const [picking, setPicking] = useState(false)
  const [open, setOpen] = useState<Visit | null>(null)
  const status = useVisitStatus()

  const startVisit = useMutation({
    mutationFn: (body: { clientId: string; appointmentId?: string }) => api<Visit>("/visits", "POST", body),
    onSuccess: (v) => {
      qc.invalidateQueries({ queryKey: ["today"] })
      toast.success(t.today.inReception(v.client.fullName))
    },
    onError: (e) => toast.error(e.message),
  })

  const apptStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api(`/appointments/${id}/status`, "POST", { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["today"] }),
    onError: (e) => toast.error(e.message),
  })

  if (!user) return null
  const data = today.data
  const delivered = data?.visits.filter((v) => v.status === "delivered") ?? []
  const inShop = data?.visits.some((v) => COLUMNS.includes(v.status)) ?? false

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-step">{t.today.title}</h1>
          <p className="text-muted-foreground first-letter:uppercase">{data && fmt.day(data.date, "dayLong")}</p>
        </div>
        <div className="flex gap-2">
          {!!data?.pendingCalls && (
            <Button variant="outline" size="lg" render={<Link href="/llamar" />}>
              <PhoneIcon /> {t.today.pendingCalls(data.pendingCalls)}
            </Button>
          )}
          <Button size="lg" onClick={() => setPicking(true)}><PlusIcon /> {t.today.clientArrived}</Button>
        </div>
      </div>

      <QueryStatus query={today} label={t.today.queryLabel}>
        {/* La forma del tablero: cinco columnas. */}
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          {COLUMNS.map((col) => <Skeleton key={col} className="h-40 rounded-2xl" />)}
        </div>
      </QueryStatus>

      {missingBusiness && (
        <Link href="/ajustes" className="rounded-lg border border-warning bg-warning/10 p-4 text-sm">
          <b>{t.today.missingBusiness.strong}</b> {t.today.missingBusiness.rest}
        </Link>
      )}

      {data && !inShop && (
        <Empty className="min-h-40 rounded-2xl bg-muted/60 py-10">
          <BrandArt.Empty />
          <EmptyHeader>
            <EmptyMedia variant="icon" className="size-12 rounded-2xl bg-primary/10 text-primary [&_svg:not([class*='size-'])]:size-6"><StoreIcon aria-hidden /></EmptyMedia>
            <EmptyTitle className="text-lg">{t.today.emptyTitle}</EmptyTitle>
            <EmptyDescription className="text-base text-pretty">{t.today.emptyHint}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {inShop && (
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
        {COLUMNS.map((col) => {
          const items = data?.visits.filter((v) => v.status === col) ?? []
          return (
            <section key={col} className="flex min-h-40 flex-col gap-2 rounded-2xl bg-muted/60 p-3">
              <h2 className="flex items-center justify-between px-1 text-sm font-semibold">
                {t.common.visit[col]} <span className="text-muted-foreground">{items.length}</span>
              </h2>
              {items.map((v) => {
                const next = nextStep(v, user.role)
                return (
                  <Card key={v.id} size="sm" className="rounded-md">
                    <CardContent className="grid gap-2">
                      <button
                        type="button"
                        className="-m-1 rounded-md p-1 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
                        onClick={() => setOpen(v)}
                      >
                        <span className="block truncate font-medium">{v.client.fullName}</span>
                        <span className="block text-xs text-muted-foreground">
                          {fmt.ago(v.statusAt)}{v.seller ? ` · ${v.seller.fullName}` : ""}
                        </span>
                      </button>
                      {next && (
                        <Button
                          variant="secondary"
                          size="lg"
                          disabled={status.isPending}
                          onClick={() => status.mutate({ id: v.id, status: next })}
                        >
                          {t.common.visit[next]} <ArrowRightIcon />
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </section>
          )
        })}
      </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="flex items-center gap-2"><CalendarCheckIcon className="size-4" /> {t.today.appointmentsToday}</CardTitle></CardHeader>
          <CardContent>
            {data && !data.appointments.length && <p className="text-sm text-muted-foreground">{t.today.noAppointments}</p>}
            <ul className="divide-y">
              {data?.appointments.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="w-20 font-medium tabular-nums">{fmt.time(a.startsAt)}</span>
                  <Link href={`/clientes/${a.client.id}`} onPointerDown={() => prefetch.client(a.client.id)} className="flex-1 hover:underline">
                    {a.client.fullName}
                    <span className="block text-xs text-muted-foreground">{formatPhone(a.client.phone)}{a.notes ? ` · ${a.notes}` : ""}</span>
                  </Link>
                  <Badge variant={a.status === "confirmed" ? "default" : "outline"}>{t.common.appointment[a.status]}</Badge>
                  {(a.status === "scheduled" || a.status === "confirmed") && (
                    <div className="flex gap-2">
                      <Button size="lg" onClick={() => startVisit.mutate({ clientId: a.client.id, appointmentId: a.id })}>{t.today.arrived}</Button>
                      {can("appointments.write") && (
                        <Button size="lg" variant="ghost" onClick={() => apptStatus.mutate({ id: a.id, status: "no_show" })}>{t.today.noShow}</Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <div className="grid content-start gap-4">
          {!!data?.registrations.length && (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><TabletSmartphoneIcon aria-hidden className="size-4" /> {t.today.registrations.title}</CardTitle></CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {data.registrations.map((r) => {
                    const label = registrationLabel(r)
                    return (
                      <li key={r.id}>
                        <Link href={`/clientes/${r.client.id}`} onPointerDown={() => prefetch.client(r.client.id)} aria-label={t.today.registrations.row(r.client.fullName, t.today.registrations.label[label])} className="flex min-h-11 items-center gap-3 py-2 hover:underline">
                          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{fmt.time(r.createdAt)}</span>
                          <span className="min-w-0 flex-1 truncate">{r.client.fullName}</span>
                          <Badge variant={r.needsReview ? "default" : "outline"}>{t.today.registrations.label[label]}</Badge>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle>{t.today.deliveredToday}</CardTitle></CardHeader>
            <CardContent>
              {data && !delivered.length && <p className="text-sm text-muted-foreground">{t.today.noneYet}</p>}
              <ul className="grid gap-2">
                {delivered.map((v) => (
                  <li key={v.id}><Link href={`/clientes/${v.client.id}`} className="hover:underline">{v.client.fullName}</Link></li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      <ClientPicker
        open={picking}
        onOpenChange={setPicking}
        title={t.today.pickerTitle}
        onPick={(c: Client) => startVisit.mutate({ clientId: c.id })}
      />
      <VisitDialog visit={open} onOpenChange={(o) => !o && setOpen(null)} />
    </div>
  )
}
