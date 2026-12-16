"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CombineIcon, TriangleAlertIcon, UserCheckIcon, UsersIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createContext, use, useId, useState, type ReactNode } from "react"
import { toast } from "sonner"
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
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n"
import { api, ApiError } from "@/lib/api"
import { formatPhone } from "@/lib/format"
import { pendingRows, withdrawnConsents, type PendingRow } from "@/lib/registration"
import { useSession } from "@/lib/session"
import type { Client, Registration } from "@/lib/types"

interface NoticeContextValue {
  client: Client
  registration: Registration
  /** Tras resolver: «Hoy», la ficha y la lista de clientes cambian. */
  refresh: () => void
  /** Un 404 es que otra persona ya lo resolvió: basta con refrescar la ficha. */
  fail: (e: Error) => void
}

const NoticeContext = createContext<NoticeContextValue | null>(null)

function useNotice() {
  const ctx = use(NoticeContext)
  if (!ctx) throw new Error("RegistrationNotice.* va dentro de <RegistrationNotice>")
  return ctx
}

function RegistrationNoticeProvider({ client, registration, children }: { client: Client; registration: Registration; children: ReactNode }) {
  const qc = useQueryClient()
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["today"] })
    qc.invalidateQueries({ queryKey: ["client", client.id] })
    qc.invalidateQueries({ queryKey: ["clients"] })
  }
  const fail = (e: Error) => (e instanceof ApiError && e.status === 404 ? refresh() : toast.error(e.message))
  return <NoticeContext value={{ client, registration, refresh, fail }}>{children}</NoticeContext>
}

/** Aviso abierto del autorregistro en la ficha: cambios por confirmar o posible duplicado. */
export function RegistrationNotice({ client, children }: { client: Client; children?: ReactNode }) {
  const r = client.registration
  if (!r?.needsReview) return null
  return (
    <RegistrationNoticeProvider client={client} registration={r}>
      {children ?? (r.outcome === "possible_duplicate" ? <Duplicate /> : <Changes />)}
    </RegistrationNoticeProvider>
  )
}

function Frame({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-3 rounded-xl border border-warning bg-warning/10 p-4 text-sm">
      <h2 id={id} className="flex items-center gap-2 font-semibold"><TriangleAlertIcon aria-hidden className="size-4 shrink-0" /> {title}</h2>
      {children}
    </section>
  )
}

function Rows() {
  const { client, registration } = useNotice()
  const t = useT().clients.detail.notice
  const rows = pendingRows(client, registration.pending)
  if (!rows.length) return null
  const text = (row: PendingRow) => {
    switch (row.kind) {
      case "phone": return t.phone(formatPhone(row.from) || "—", formatPhone(row.to))
      case "email": return t.email(row.from ?? "—", row.to)
      default: return t[row.kind]
    }
  }
  return <ul className="grid gap-1">{rows.map((row) => <li key={row.kind} className="break-words">{text(row)}</li>)}</ul>
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>
}

/** Cambios de contacto que escribió alguien que ya era cliente. */
function Changes() {
  const { client, registration, refresh, fail } = useNotice()
  const { can } = useSession()
  const t = useT().clients.detail.notice
  const [taken, setTaken] = useState(false)
  const withdrawn = withdrawnConsents(client, registration.pending)

  const apply = useMutation({
    mutationFn: (force: boolean) => api(`/self-registrations/${registration.id}/apply`, "POST", { force }),
    onSuccess: () => { toast.success(t.applied); refresh() },
    onError: (e) => (e instanceof ApiError && e.status === 409 ? setTaken(true) : fail(e)),
  })
  const dismiss = useMutation({
    mutationFn: () => api(`/self-registrations/${registration.id}/dismiss`, "POST"),
    onSuccess: () => { toast.success(t.dismissed); refresh() },
    onError: fail,
  })
  const busy = apply.isPending || dismiss.isPending

  return (
    <Frame title={t.changesTitle}>
      <Rows />
      {withdrawn.map((ch) => <p key={ch} className="text-muted-foreground">{t.withdraw[ch]}</p>)}
      {taken && <p role="alert" className="font-medium text-destructive">{t.taken}</p>}
      {can("clients.write") && (
        <Actions>
          {taken
            ? <Button size="lg" variant="destructive" disabled={busy} onClick={() => apply.mutate(true)}>{t.applyAnyway}</Button>
            : <Button size="lg" disabled={busy} onClick={() => apply.mutate(false)}>{t.apply}</Button>}
          <Button size="lg" variant="outline" disabled={busy} onClick={() => dismiss.mutate()}>{t.dismiss}</Button>
        </Actions>
      )}
    </Frame>
  )
}

/** Ficha nueva que puede ser de alguien que ya estaba. */
function Duplicate() {
  const { client, registration, refresh, fail } = useNotice()
  const { can } = useSession()
  const qc = useQueryClient()
  const router = useRouter()
  const all = useT().clients.detail
  const t = all.notice
  const common = useT().common
  const [merging, setMerging] = useState(false)
  const other = registration.duplicateOf

  // Se conserva la ficha antigua: la nueva se une a ella.
  const merge = useMutation({
    mutationFn: (target: string) => api(`/clients/${target}/merge`, "POST", { sourceId: client.id }),
    onSuccess: (_, target) => { toast.success(all.merged); router.replace(`/clientes/${target}`); refresh() },
    onError: fail,
  })
  const family = useMutation({
    mutationFn: (memberId: string) => api(`/clients/${client.id}/family`, "POST", { memberId }),
    onSuccess: (_, memberId) => { toast.success(all.family.linked); qc.invalidateQueries({ queryKey: ["client", memberId] }); refresh() },
    onError: fail,
  })
  const distinct = useMutation({
    mutationFn: () => api(`/self-registrations/${registration.id}/distinct`, "POST"),
    onSuccess: () => { toast.success(t.distinctDone); refresh() },
    onError: fail,
  })
  const busy = merge.isPending || family.isPending || distinct.isPending

  if (!other) return <Frame title={t.duplicateHidden}><Rows /></Frame>
  return (
    <Frame title={t.duplicateTitle(other.fullName)}>
      <Link href={`/clientes/${other.id}`} className="w-fit py-1 text-primary underline-offset-4 hover:underline">{other.fullName}</Link>
      <Rows />
      {(can("clients.merge") || can("clients.write")) && <Actions>
        {can("clients.merge") && (
          <Button size="lg" disabled={busy} onClick={() => setMerging(true)}><CombineIcon /> {t.merge}</Button>
        )}
        {can("clients.write") && (
          <>
            <Button size="lg" variant="outline" disabled={busy} onClick={() => family.mutate(other.id)}><UsersIcon /> {t.family}</Button>
            <Button size="lg" variant="outline" disabled={busy} onClick={() => distinct.mutate()}><UserCheckIcon /> {t.distinct}</Button>
          </>
        )}
      </Actions>}

      <AlertDialog open={merging} onOpenChange={setMerging}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{all.merge.title(client.fullName)}</AlertDialogTitle>
            <AlertDialogDescription>{all.merge.body(client.fullName, other.fullName)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{common.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={() => merge.mutate(other.id)}>{all.merge.confirm}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Frame>
  )
}

/** Variantes explícitas: `<RegistrationNotice client={c}><RegistrationNotice.Changes /></RegistrationNotice>`. */
RegistrationNotice.Changes = Changes
RegistrationNotice.Duplicate = Duplicate
