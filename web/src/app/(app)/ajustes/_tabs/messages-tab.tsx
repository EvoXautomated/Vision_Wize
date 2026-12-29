"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { AlertTriangleIcon } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { FormField } from "@/components/form-field"
import { NumberField as NumberStepper } from "@/components/number-field"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Segmented } from "@/components/appearance"
import { LOCALE_NAME, LOCALES, type Locale, useLocale, useT } from "@/i18n"
import { api } from "@/lib/api"
import { smsParts } from "@/lib/gsm"
import { cn } from "@/lib/utils"
import type { Settings } from "@/lib/types"
import { useSettings } from "./use-settings"

const AUTO_KINDS = ["exam_reminder", "appt_confirmation", "appt_reminder", "ready", "welcome", "birthday", "review"]
const TEMPLATE_KINDS = ["exam_reminder", "exam_reminder_2", "appt_confirmation", "appt_reminder", "ready", "welcome", "birthday", "review"]

export function MessagesTab() {
  const { settings, save } = useSettings()
  return settings ? <MessagesForm key={JSON.stringify(settings.messages)} settings={settings} save={save} /> : null
}

function MessagesForm({ settings, save }: { settings: Settings; save: ReturnType<typeof useSettings>["save"] }) {
  const qc = useQueryClient()
  const { settings: { messages: t }, common } = useT()
  const { locale } = useLocale()
  const [draft, setDraft] = useState<Settings>(() => structuredClone(settings))
  const recent = useQuery({
    queryKey: ["messages"],
    queryFn: () => api<{ id: string; kind: string; channel: string; status: string; error: string | null; createdAt: string; client: { firstName: string; lastName: string } | null }[]>("/messages"),
  })
  const run = useMutation({
    mutationFn: () => api<{ created: number; reminders: number; sent: number }>("/messages/run", "POST"),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["messages"] }); qc.invalidateQueries({ queryKey: ["calls"] }); toast.success(t.runDone(r.created + r.reminders, r.sent)) },
    onError: (e) => toast.error(e.message),
  })
  const m = draft.messages
  // Los textos se editan en un idioma a la vez; cada cliente recibe los del idioma de su ficha.
  const [tplLang, setTplLang] = useState<Locale>("es")
  const tplKey = tplLang === "en" ? "templatesEn" : "templates"
  const tpl = m[tplKey]
  const setM = (patch: Partial<Settings["messages"]>) => setDraft({ ...draft, messages: { ...m, ...patch } })

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t.title}</CardTitle>
          <CardDescription>
            {t.description}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2 sm:grid-cols-2">
            {AUTO_KINDS.map((k) => (
              <label key={k} className="flex items-center justify-between rounded-lg border p-3">
                <span className="text-sm">{common.messageKind[k]}</span>
                <Switch checked={m.enabled[k] !== false} onCheckedChange={(v) => setM({ enabled: { ...m.enabled, [k]: v } })} />
              </label>
            ))}
          </div>
          {m.enabled.review !== false && !draft.business.googleReviewUrl.trim() && (
            <Alert><AlertTriangleIcon aria-hidden /><AlertDescription>{t.reviewNoUrl}</AlertDescription></Alert>
          )}
          <div className="grid gap-3 sm:grid-cols-4">
            <NumberField label={t.examMonths} value={draft.examReminderMonths} onChange={(v) => setDraft({ ...draft, examReminderMonths: v })} />
            <NumberField label={t.secondReminderDays} value={draft.secondReminderDays} onChange={(v) => setDraft({ ...draft, secondReminderDays: v })} />
            <NumberField label={t.sendFrom} max={24} value={m.sendFromHour} onChange={(v) => setM({ sendFromHour: v })} />
            <NumberField label={t.sendTo} max={24} value={m.sendToHour} onChange={(v) => setM({ sendToHour: v })} />
          </div>
          <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <span>
              <span className="block text-sm">{t.plainSms}</span>
              <span className="block text-xs text-muted-foreground">
                {t.plainSmsHint}
              </span>
            </span>
            <Switch checked={m.smsPlainText} onCheckedChange={(v) => setM({ smsPlainText: v })} />
          </label>
          <div className="grid gap-1.5">
            <FormField label={t.signature}><Input name="signature" autoComplete="off" placeholder={draft.business.name} value={m.signature} onChange={(e) => setM({ signature: e.target.value })} /></FormField>
            <p className="text-xs text-muted-foreground text-pretty">{t.signatureHint}</p>
          </div>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Segmented label={t.templatesLang} value={tplLang} onChange={setTplLang} options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAME[l] }))} className="max-w-xs" />
              <p className="text-xs text-muted-foreground text-pretty">{t.templatesLangHint}</p>
            </div>
            <p className="text-sm text-muted-foreground">{t.variables}</p>
            {TEMPLATE_KINDS.map((k) => (
              <div key={`${tplLang}-${k}`} className="grid gap-1">
                <FormField label={common.messageKind[k]}><Textarea rows={2} lang={tplLang} value={tpl[k] ?? ""} onChange={(e) => setM({ [tplKey]: { ...tpl, [k]: e.target.value } })} /></FormField>
                <SmsCount text={tpl[k] ?? ""} kind={k} lang={tplLang} plain={m.smsPlainText} signature={m.signature || draft.business.name} phone={draft.business.phone} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" disabled={save.isPending} onClick={() => save.mutate({
              messages: draft.messages,
              examReminderMonths: draft.examReminderMonths,
              secondReminderDays: draft.secondReminderDays,
            })}>{common.save}</Button>
            <Button size="lg" variant="outline" disabled={run.isPending} onClick={() => run.mutate()}>{t.runNow}</Button>
          </div>
        </CardContent>
      </Card>
      <WeeklySummaryCard />
      <Card>
        <CardHeader><CardTitle>{t.recent}</CardTitle></CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">
            {recent.data?.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="w-36 text-muted-foreground">{new Date(x.createdAt).toLocaleString(locale === "es" ? "es-US" : "en-US", { dateStyle: "short", timeStyle: "short" })}</span>
                <span className="flex-1">{x.client ? `${x.client.firstName} ${x.client.lastName}` : "—"} · {common.messageKind[x.kind] ?? x.kind}</span>
                <Badge variant="outline">{t.channel[x.channel] ?? x.channel}</Badge>
                <Badge variant={x.status === "failed" ? "destructive" : x.status === "skipped" ? "secondary" : "default"}>
                  {t.status[x.status]}
                </Badge>
                {x.error && <span className="w-full text-xs text-muted-foreground">{x.error}</span>}
              </li>
            ))}
            {!recent.data?.length && <li className="py-4 text-muted-foreground">{t.recentEmpty}</li>}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}

/** Resumen semanal al dueño: a quién llega, vista previa y envío al momento. */
function WeeklySummaryCard() {
  const qc = useQueryClient()
  const t = useT().settings.messages.weekly
  const [open, setOpen] = useState(false)
  const summary = useQuery({
    queryKey: ["weekly-summary"],
    queryFn: () => api<{ subject: string; body: string; recipients: string[] }>("/messages/weekly-summary"),
  })
  const send = useMutation({
    mutationFn: () => api("/messages/weekly-summary", "POST"),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["messages"] }); toast.success(t.sent) },
    onError: (e) => toast.error(e.message),
  })
  const recipients = summary.data?.recipients ?? []
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
        {summary.data && (
          <CardDescription>{recipients.length ? t.description(recipients.join(", ")) : t.noRecipients}</CardDescription>
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        {open && summary.data && (
          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="font-medium">{summary.data.subject}</p>
            <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{summary.data.body}</p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="lg" variant="outline" disabled={!summary.data} onClick={() => setOpen(!open)}>{open ? t.hide : t.preview}</Button>
          <Button size="lg" variant="outline" disabled={!recipients.length || send.isPending} onClick={() => send.mutate()}>{t.sendNow}</Button>
        </div>
      </CardContent>
    </Card>
  )
}

const MARKETING_KINDS = ["exam_reminder", "exam_reminder_2", "welcome", "birthday", "review"]

/** Cuántos SMS cuesta un texto automático, con valores de ejemplo en las variables. */
function SmsCount({ text, kind, lang, plain, signature, phone }: { text: string; kind: string; lang: Locale; plain: boolean; signature: string; phone: string }) {
  const t = useT().settings.messages
  // Valores de ejemplo para medir el texto: van en el idioma de las plantillas, no en el de la app.
  const sample: Record<string, string> = {
    nombre: "María",
    optica: signature || "Mi Óptica",
    telefono: phone || "(305) 555-0100",
    fecha: lang === "en" ? "Monday, November 24" : "lunes 24 de noviembre",
    hora: lang === "en" ? "10:00 AM" : "10:00 a. m.",
    resena: "https://g.page/r/xxxxxxxx",
  }
  const filled = text.replace(/\{(\w+)\}/g, (x, v: string) => sample[v] ?? x)
  const { parts, len } = smsParts(filled, { plain, footer: MARKETING_KINDS.includes(kind) })
  return (
    <span className={cn("text-xs", parts > 1 ? "text-warning-foreground" : "text-muted-foreground")}>
      {t.smsCount(len, parts)}
    </span>
  )
}

function NumberField({ label, value, onChange, min = 0, max }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <FormField label={label}><NumberStepper min={min} max={max} value={value} onValueChange={onChange} /></FormField>
  )
}
