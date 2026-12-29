"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { DateField } from "@/components/date-field"
import { SelectField } from "@/components/select-field"
import { FormField } from "@/components/form-field"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useT } from "@/i18n"
import { api } from "@/lib/api"
import { localYmd, VISIT_FLOW, VISIT_TARGETS } from "@/lib/format"
import { useSession } from "@/lib/session"
import type { User, Visit, VisitStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Siguiente paso natural de la visita que este rol puede dar. */
export function nextStep(v: Visit, role: User["role"]): VisitStatus | null {
  const i = VISIT_FLOW.indexOf(v.status)
  if (i < 0) return null
  const allowed = VISIT_TARGETS[role]
  return VISIT_FLOW.slice(i + 1).find((s) => allowed.includes(s)) ?? null
}

export function useVisitStatus() {
  const qc = useQueryClient()
  const t = useT()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: VisitStatus }) => api<Visit>(`/visits/${id}/status`, "POST", { status }),
    onSuccess: (v) => {
      qc.invalidateQueries({ queryKey: ["today"] })
      qc.invalidateQueries({ queryKey: ["client", v.client.id] })
      toast.success(t.visits.statusChanged(v.client.fullName, t.common.visit[v.status]))
    },
    onError: (e) => toast.error(e.message),
  })
}

/** Detalle de la visita: fecha del examen (médico), montura (venta), vendedora y notas. */
export function VisitDialog({ visit, onOpenChange }: { visit: Visit | null; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={!!visit} onOpenChange={onOpenChange}>
      {visit && <VisitForm key={visit.id} visit={visit} onOpenChange={onOpenChange} />}
    </Dialog>
  )
}

function VisitForm({ visit, onOpenChange }: { visit: Visit; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient()
  const t = useT()
  const { user, can } = useSession()
  const users = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users") })
  const [examDate, setExamDate] = useState(visit.examDate ?? "")
  const [frame, setFrame] = useState(visit.frame ?? "")
  const [sellerId, setSellerId] = useState(visit.seller?.id ?? "")
  const [notes, setNotes] = useState(visit.notes ?? "")

  const dirty = examDate !== (visit.examDate ?? "") || frame !== (visit.frame ?? "") || sellerId !== (visit.seller?.id ?? "") || notes !== (visit.notes ?? "")
  const patch = () => {
    const body: Record<string, unknown> = { sellerId: sellerId || null, notes }
    if (can("exam.write")) body.examDate = examDate || null
    if (can("sales.read")) body.frame = frame
    return api<Visit>(`/visits/${visit.id}`, "PATCH", body)
  }
  const refresh = (v: Visit) => {
    qc.invalidateQueries({ queryKey: ["today"] })
    qc.invalidateQueries({ queryKey: ["client", v.client.id] })
    onOpenChange(false)
  }

  const save = useMutation({
    mutationFn: patch,
    onSuccess: (v) => {
      toast.success(t.visits.saved)
      refresh(v)
    },
    onError: (e) => toast.error(e.message),
  })
  // Cambiar de estado cierra el cuadro: lo escrito se guarda antes, para que no se pierda.
  const move = useMutation({
    mutationFn: async (status: VisitStatus) => {
      if (dirty) await patch()
      return api<Visit>(`/visits/${visit.id}/status`, "POST", { status })
    },
    onSuccess: (v) => {
      toast.success(t.visits.statusChanged(v.client.fullName, t.common.visit[v.status]))
      refresh(v)
    },
    onError: (e) => toast.error(e.message),
  })
  const busy = save.isPending || move.isPending

  if (!user) return null
  const sellers = users.data?.filter((u) => u.active && (u.role === "seller" || u.role === "owner")) ?? []
  const targets = VISIT_TARGETS[user.role]

  return (
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            <Link href={`/clientes/${visit.client.id}`} className="hover:underline">{visit.client.fullName}</Link>
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap gap-1.5">
          {[...VISIT_FLOW, "cancelled" as const].map((s) => {
            const current = visit.status === s
            const enabled = !current && targets.includes(s)
            return (
              <button
                key={s}
                type="button"
                disabled={!enabled || busy}
                onClick={() => move.mutate(s)}
                className={cn(
                  "h-9 rounded-full border px-3 text-sm transition",
                  current && "border-primary bg-primary text-primary-foreground",
                  !current && enabled && "hover:bg-muted",
                  !current && !enabled && "opacity-40",
                  s === "cancelled" && !current && enabled && "text-destructive",
                )}
              >
                {t.common.visit[s]}
              </button>
            )
          })}
        </div>

        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label id="visit-exam-date-label" htmlFor="visit-exam-date" className="text-muted-foreground">{t.visits.examDate}</Label>
            {can("exam.write") ? (
              <div className="flex gap-2">
                <DateField id="visit-exam-date" clearable max={localYmd()} value={examDate} onValueChange={setExamDate} />
                <Button variant="outline" onClick={() => setExamDate(localYmd())}>{t.visits.today}</Button>
              </div>
            ) : (
              <p className="text-sm">{visit.examDate ?? t.visits.noExamYet}</p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">{t.visits.examHint}</p>
          </div>
          {can("sales.read") && (
            <FormField label={t.visits.frame}><Input placeholder={t.visits.framePlaceholder} value={frame} onChange={(e) => setFrame(e.target.value)} /></FormField>
          )}
          <FormField label={t.visits.seller}><SelectField value={sellerId} onValueChange={setSellerId} options={[{ value: "", label: t.visits.unassigned }, ...sellers.map((u) => ({ value: u.id, label: u.fullName }))]} /></FormField>
          <FormField label={t.visits.notes}><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></FormField>
        </div>

        <DialogFooter>
          <Button variant="outline" size="lg" onClick={() => onOpenChange(false)}>{t.common.close}</Button>
          <Button size="lg" disabled={busy} onClick={() => save.mutate()}>{t.common.save}</Button>
        </DialogFooter>
      </DialogContent>
  )
}
