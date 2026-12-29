"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  CalendarPlusIcon,
  CombineIcon,
  DoorOpenIcon,
  MailIcon,
  MessageSquareIcon,
  PencilIcon,
  PhoneIcon,
  StoreIcon,
  Trash2Icon,
} from "lucide-react"
import { useParams, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { AppointmentDialog } from "@/components/appointment-dialog"
import { Avatar, nameInitials } from "@/components/avatar"
import { ExamBadge, SelfRegisteredBadge, TagBadge } from "@/components/badges"
import { EditClientDialog } from "@/components/client-form"
import { FamilyCard } from "@/components/family-card"
import { ClientPicker } from "@/components/client-picker"
import { QueryStatus } from "@/components/query-status"
import { RegistrationNotice } from "@/components/registration-notice"
import { VisitDialog } from "@/components/visit-dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { LOCALE_NAME, useFormat, useT } from "@/i18n"
import { api, ApiError } from "@/lib/api"
import { formatPhone } from "@/lib/format"
import { useSession } from "@/lib/session"
import type { Appointment, Client, ConsentSource, TimelineItem, Visit, VisitStatus } from "@/lib/types"

/** Pasos en los que el cliente sigue en la tienda: la API no abre otra visita mientras tanto. */
const IN_SHOP: VisitStatus[] = ["reception", "exam", "sale"]

export default function ClientPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const qc = useQueryClient()
  const { can } = useSession()
  const all = useT()
  const t = all.clients.detail
  const fmt = useFormat()
  const [editing, setEditing] = useState(false)
  const [booking, setBooking] = useState(false)
  const [appt, setAppt] = useState<Appointment | undefined>()
  const [visit, setVisit] = useState<Visit | null>(null)
  const [mergePick, setMergePick] = useState(false)
  const [mergeSource, setMergeSource] = useState<Client | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [note, setNote] = useState("")

  const client = useQuery({ queryKey: ["client", id], queryFn: () => api<Client>(`/clients/${id}`), retry: false })
  const timeline = useQuery({ queryKey: ["client", id, "timeline"], queryFn: () => api<TimelineItem[]>(`/clients/${id}/timeline`) })
  const visits = useQuery({ queryKey: ["client", id, "visits"], queryFn: () => api<Visit[]>(`/clients/${id}/visits`) })
  const appts = useQuery({ queryKey: ["client", id, "appointments"], queryFn: () => api<Appointment[]>(`/clients/${id}/appointments`) })

  // Con una visita en curso (la abre también el registro del iPad) no hay «Llegó»: se muestra por dónde va.
  const current = visits.data?.find((v) => IN_SHOP.includes(v.status))
  // Monturas de sus visitas, de la más reciente a la más antigua (la API solo las da a quien ve ventas).
  const frames = visits.data?.filter((v) => v.frame?.trim() && v.status !== "cancelled") ?? []

  // Ficha unida a otra: redirige a la que quedó.
  useEffect(() => {
    const e = client.error
    if (e instanceof ApiError && e.status === 409 && typeof e.body.mergedIntoId === "string") {
      router.replace(`/clientes/${e.body.mergedIntoId}`)
    }
  }, [client.error, router])

  const refresh = () => qc.invalidateQueries({ queryKey: ["client", id] })

  const addNote = useMutation({
    mutationFn: () => api(`/clients/${id}/notes`, "POST", { body: note }),
    onSuccess: () => { setNote(""); refresh() },
    onError: (e) => toast.error(e.message),
  })
  const startVisit = useMutation({
    mutationFn: () => api<Visit>("/visits", "POST", { clientId: id }),
    onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: ["today"] }); toast.success(t.visitOpened) },
    onError: (e) => toast.error(e.message),
  })
  const merge = useMutation({
    mutationFn: (sourceId: string) => api<Client>(`/clients/${id}/merge`, "POST", { sourceId }),
    // Si la ficha unida tenía otro teléfono o correo, queda como «Cambios por confirmar» (también en «Hoy»).
    onSuccess: () => { setMergeSource(null); refresh(); for (const queryKey of [["clients"], ["today"]]) qc.invalidateQueries({ queryKey }); toast.success(t.merged) },
    onError: (e) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: () => api(`/clients/${id}`, "DELETE"),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["clients"] }); router.replace("/clientes"); toast.success(t.deleted) },
    onError: (e) => toast.error(e.message),
  })

  if (client.isError && !(client.error instanceof ApiError && client.error.status === 409)) {
    return <QueryStatus query={client} label={t.loadLabel} />
  }
  const c = client.data
  if (!c) return <QueryStatus query={client} label={t.loadLabel} />
  const consent = (at: string | null, source?: ConsentSource | null) =>
    at ? t.contact.consentOn(fmt.day(at.slice(0, 10)), source ? t.contact.consentSource[source] : undefined) : t.contact.noConsent

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-4">
          <Avatar soft initials={nameInitials(c.fullName)} className="size-14 text-lg" />
          <div>
            <h1 className="text-step">{c.fullName}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {c.tags.map((tg) => <TagBadge key={tg.id} tag={tg} />)}
              {c.selfRegistered && <SelfRegisteredBadge />}
              {c.unsubscribedAt && <Badge variant="destructive">{t.unsubscribed}</Badge>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {current ? (
            <Button size="lg" variant="secondary" onClick={() => setVisit(current)}><StoreIcon aria-hidden /> {t.inShop(all.common.visit[current.status])}</Button>
          ) : (
            <Button size="lg" onClick={() => startVisit.mutate()} disabled={startVisit.isPending || visits.isPending}><DoorOpenIcon /> {t.arrived}</Button>
          )}
          {can("appointments.write") && (
            <Button size="lg" variant="outline" onClick={() => { setAppt(undefined); setBooking(true) }}><CalendarPlusIcon /> {t.book}</Button>
          )}
          {can("clients.write") && <Button size="lg" variant="outline" onClick={() => setEditing(true)}><PencilIcon /> {all.common.edit}</Button>}
          {can("clients.merge") && <Button size="lg" variant="outline" onClick={() => setMergePick(true)}><CombineIcon /> {t.mergeDuplicate}</Button>}
          {can("clients.delete") && <Button size="lg" variant="ghost" aria-label={t.deleteFile} onClick={() => setDeleting(true)}><Trash2Icon /></Button>}
        </div>
      </div>

      <RegistrationNotice client={c} />

      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <div className="grid content-start gap-4">
          <Card>
            <CardHeader><CardTitle>{t.contact.title}</CardTitle></CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {c.phone && <a href={`tel:+${c.phone}`} className="flex items-center gap-2 text-primary"><PhoneIcon className="size-4" /> {formatPhone(c.phone)}</a>}
              {c.email && <a href={`mailto:${c.email}`} className="flex items-center gap-2 text-primary"><MailIcon className="size-4" /> {c.email}</a>}
              <Row label={t.contact.birthday} value={fmt.day(c.birthDate, "dayLongYear")} />
              <Row label={t.contact.address} value={c.address} />
              <Row label={t.contact.contactPref} value={all.common.contact[c.contactPref]} />
              <Row label={t.contact.sms} value={consent(c.smsConsentAt, c.smsConsentSource)} />
              <Row label={t.contact.smsPromo} value={consent(c.smsPromoConsentAt, c.smsPromoConsentSource)} />
              <Row label={t.contact.email} value={consent(c.emailConsentAt, c.emailConsentSource)} />
              <Row label={t.contact.lang} value={LOCALE_NAME[c.lang]} />
              <Row label={t.contact.seller} value={c.seller?.fullName ?? t.contact.unassigned} />
              <Row label={t.contact.source} value={c.source} />
              <Row label={t.contact.since} value={fmt.day(c.createdAt.slice(0, 10))} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{t.exam.title}</CardTitle></CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <Row label={t.exam.last} value={c.lastExamAt ? fmt.day(c.lastExamAt) : t.exam.none} />
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{t.exam.next}</span>
                <ExamBadge nextExamDue={c.nextExamDue} />
              </div>
              <p className="text-xs text-muted-foreground">{t.exam.hint}</p>
            </CardContent>
          </Card>
          {frames.length > 0 && (
            <Card>
              <CardHeader><CardTitle>{t.frames}</CardTitle></CardHeader>
              <CardContent>
                <ul className="grid gap-2 text-sm">
                  {frames.map((v) => (
                    <li key={v.id} className="flex justify-between gap-3">
                      <span className="min-w-0 break-words">{v.frame}</span>
                      <span className="shrink-0 text-muted-foreground">{fmt.day(v.createdAt.slice(0, 10))}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          <FamilyCard client={c} />
        </div>

        <Tabs defaultValue="timeline">
          <TabsList>
            <TabsTrigger value="timeline">{t.tabs.timeline}</TabsTrigger>
            <TabsTrigger value="visits">{t.tabs.visits(visits.data?.length ?? 0)}</TabsTrigger>
            <TabsTrigger value="appointments">{t.tabs.appointments(appts.data?.length ?? 0)}</TabsTrigger>
          </TabsList>

          <TabsContent value="timeline" className="grid content-start gap-3">
            <form className="flex items-start gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate() }}>
              <Textarea rows={2} placeholder={t.notePlaceholder} value={note} onChange={(e) => setNote(e.target.value)} />
              <Button type="submit" size="lg" disabled={!note.trim() || addNote.isPending}>{all.common.save}</Button>
            </form>
            <ol className="grid gap-1">
              {timeline.data?.map((i, n) => (
                <li key={n} className="flex gap-3 rounded-lg p-2 hover:bg-muted/40">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary/60" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      {i.type === "note" && <MessageSquareIcon className="mr-1 inline size-3.5" />}
                      <span className={i.type === "note" ? "font-medium" : ""}>{i.title}</span>
                      {i.by && <span className="text-muted-foreground"> · {i.by}</span>}
                    </p>
                    {i.detail && <p className="text-sm whitespace-pre-wrap text-muted-foreground">{i.detail}</p>}
                  </div>
                  <time className="shrink-0 text-xs text-muted-foreground">{fmt.dateTime(i.at, "dateTimeYear")}</time>
                </li>
              ))}
            </ol>
          </TabsContent>

          <TabsContent value="visits">
            <ul className="divide-y rounded-2xl border bg-card">
              {visits.data?.map((v) => (
                <li key={v.id}>
                  <button className="flex w-full flex-wrap items-center gap-3 p-3 text-left hover:bg-muted/40" onClick={() => setVisit(v)}>
                    <span className="w-28 text-sm">{fmt.day(v.createdAt.slice(0, 10))}</span>
                    <Badge variant={v.status === "delivered" ? "outline" : "default"}>{all.common.visit[v.status]}</Badge>
                    <span className="flex-1 text-sm text-muted-foreground">
                      {[v.examDate && t.examOn(fmt.day(v.examDate)), v.frame, v.seller?.fullName].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
              {!visits.data?.length && <li className="p-6 text-center text-sm text-muted-foreground">{t.noVisits}</li>}
            </ul>
          </TabsContent>

          <TabsContent value="appointments">
            <ul className="divide-y rounded-2xl border bg-card">
              {appts.data?.map((a) => (
                <li key={a.id}>
                  <button className="flex w-full items-center gap-3 p-3 text-left hover:bg-muted/40" onClick={() => { setAppt(a); setBooking(true) }}>
                    <span className="flex-1 text-sm first-letter:uppercase">{fmt.dateTime(a.startsAt)}</span>
                    <Badge variant="outline">{all.common.appointment[a.status]}</Badge>
                  </button>
                </li>
              ))}
              {!appts.data?.length && <li className="p-6 text-center text-sm text-muted-foreground">{t.noAppointments}</li>}
            </ul>
          </TabsContent>
        </Tabs>
      </div>

      <EditClientDialog open={editing} onOpenChange={setEditing} client={c} onSaved={refresh} />
      <AppointmentDialog open={booking} onOpenChange={setBooking} client={c} appointment={appt} />
      <VisitDialog visit={visit} onOpenChange={(o) => { if (!o) { setVisit(null); refresh() } }} />
      <ClientPicker
        open={mergePick}
        onOpenChange={setMergePick}
        title={t.merge.pickTitle}
        excludeId={c.id}
        onPick={setMergeSource}
      />

      <AlertDialog open={!!mergeSource} onOpenChange={(o) => !o && setMergeSource(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.merge.title(mergeSource?.fullName ?? "")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.merge.body(mergeSource?.fullName ?? "", c.fullName)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{all.common.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={() => mergeSource && merge.mutate(mergeSource.id)}>{t.merge.confirm}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.remove.title(c.fullName)}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.remove.body}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{all.common.cancel}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => remove.mutate()}>{all.common.delete}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value || "—"}</span>
    </div>
  )
}
