"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { UserPlusIcon, XIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { ExamBadge } from "@/components/badges"
import { ClientPicker } from "@/components/client-picker"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useT } from "@/i18n"
import { api } from "@/lib/api"
import { useSession } from "@/lib/session"
import type { Client, Family } from "@/lib/types"

/** Familia vinculada de un cliente: sus miembros, añadir uno y quitarlo. */
export function FamilyCard({ client }: { client: Client }) {
  const qc = useQueryClient()
  const { can } = useSession()
  const t = useT().clients.detail.family
  const [picking, setPicking] = useState(false)
  const key = ["client", client.id, "family"]
  const family = useQuery({ queryKey: key, queryFn: () => api<Family>(`/clients/${client.id}/family`) })

  // Cambia la familia de las dos fichas: se refrescan todas las que estén en caché.
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "client" && q.queryKey[2] === "family" })
  const link = useMutation({
    mutationFn: (memberId: string) => api<Family>(`/clients/${client.id}/family`, "POST", { memberId }),
    onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: ["client", client.id, "timeline"] }); toast.success(t.linked) },
    onError: (e) => toast.error(e.message),
  })
  // Quitar no pide confirmación: se puede deshacer desde el aviso.
  const unlink = useMutation({
    mutationFn: (memberId: string) => api<Family>(`/clients/${memberId}/family`, "DELETE"),
    onSuccess: (_, memberId) => {
      refresh()
      toast.success(t.unlinked, { action: { label: t.undo, onClick: () => link.mutate(memberId) } })
    },
    onError: (e) => toast.error(e.message),
  })

  const members = family.data?.members ?? []
  const hidden = family.data?.hidden ?? 0
  const editable = can("clients.write")

  return (
    <Card>
      <CardHeader><CardTitle>{t.title}</CardTitle></CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {members.length > 0 && (
          <ul className="grid gap-1">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-2">
                <Link href={`/clientes/${m.id}`} className="min-w-0 flex-1 truncate py-2 text-primary underline-offset-4 hover:underline">
                  {m.fullName}
                </Link>
                <ExamBadge nextExamDue={m.nextExamDue} />
                {editable && (
                  <Button
                    size="icon-lg"
                    variant="ghost"
                    aria-label={t.remove(m.fullName)}
                    disabled={unlink.isPending}
                    onClick={() => unlink.mutate(m.id)}
                  >
                    <XIcon />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {hidden > 0 && <p className="text-muted-foreground">{t.hidden(hidden)}</p>}
        {!members.length && !hidden && family.isSuccess && <p className="text-muted-foreground">{t.empty}</p>}
        {editable && (
          <Button size="lg" variant="outline" disabled={link.isPending} onClick={() => setPicking(true)}>
            <UserPlusIcon /> {t.add}
          </Button>
        )}
      </CardContent>
      <ClientPicker
        open={picking}
        onOpenChange={setPicking}
        title={t.pickTitle(client.firstName)}
        onPick={(m) => (m.id === client.id ? toast.error(t.pickOther) : link.mutate(m.id))}
      />
    </Card>
  )
}
