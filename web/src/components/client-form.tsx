"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangleIcon } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { DateField } from "@/components/date-field"
import { SelectField } from "@/components/select-field"
import { FormField } from "@/components/form-field"
import { GuardedDialog, useDialogGuard, useUnsavedChanges } from "@/components/guarded-dialog"
import { Button } from "@/components/ui/button"
import { DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { LOCALE_NAME, LOCALES, useFormat, useLocale, useT } from "@/i18n"
import type { Messages } from "@/i18n/dict"
import { api, ApiError } from "@/lib/api"
import { consentLinks, consentParts } from "@/lib/kiosk"
import { formatPhone, localYmd } from "@/lib/format"
import { useSession } from "@/lib/session"
import type { Client, ConsentKind, ContactPref, LegalLinks, User } from "@/lib/types"

interface FormState {
  firstName: string
  lastName: string
  phone: string
  email: string
  birthDate: string
  address: string
  contactPref: ContactPref
  lang: Client["lang"]
  smsConsent: boolean
  smsPromoConsent: boolean
  emailConsent: boolean
  sellerId: string
  tags: string
  source: string
  priorExamAt: string
}

const empty: FormState = {
  firstName: "", lastName: "", phone: "", email: "", birthDate: "", address: "",
  contactPref: "sms", lang: "es", smsConsent: false, smsPromoConsent: false, emailConsent: false, sellerId: "", tags: "", source: "", priorExamAt: "",
}

const fromClient = (c: Client): FormState => ({
  firstName: c.firstName,
  lastName: c.lastName,
  phone: c.phone ? formatPhone(c.phone) : "",
  email: c.email ?? "",
  birthDate: c.birthDate ?? "",
  address: c.address ?? "",
  contactPref: c.contactPref,
  lang: c.lang,
  smsConsent: !!c.smsConsentAt,
  smsPromoConsent: !!c.smsPromoConsentAt,
  emailConsent: !!c.emailConsentAt,
  sellerId: c.seller?.id ?? "",
  tags: c.tags.map((t) => t.name).join(", "),
  source: c.source ?? "",
  priorExamAt: c.priorExamAt ?? "",
})

interface ClientDialogProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  onSaved?: (c: Client) => void
}

/** Alta de cliente. Mientras se escribe avisa si ya existe alguien parecido. */
export function NewClientDialog({ open, onOpenChange, onSaved }: ClientDialogProps) {
  return (
    <GuardedDialog open={open} onOpenChange={onOpenChange}>
      {open && <NewClientForm onSaved={onSaved} />}
    </GuardedDialog>
  )
}

/** Edición de la ficha de un cliente. */
export function EditClientDialog({ open, onOpenChange, client, onSaved }: ClientDialogProps & { client: Client }) {
  return (
    <GuardedDialog open={open} onOpenChange={onOpenChange}>
      {open && <EditClientForm key={client.id} client={client} onSaved={onSaved} />}
    </GuardedDialog>
  )
}

// ───────────── Lo que comparten el alta y la edición ─────────────

/** Estado del formulario: datos, errores por campo y validación al enviar. Avisa al diálogo de los cambios sin guardar. */
function useClientDraft(initial: FormState) {
  const messages = useT().clients.form.errors
  const [start] = useState(initial)
  const [f, setF] = useState(initial)
  useUnsavedChanges((Object.keys(start) as (keyof FormState)[]).some((k) => f[k] !== start[k]))
  const [errors, setErrors] = useState<FieldErrors>({})
  const form = useRef<HTMLFormElement>(null)
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }))
  /** Marca los errores junto a su campo y enfoca el primero. Devuelve si se puede enviar. */
  const check = () => {
    const found = validate(f, messages)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
    return !first
  }
  return { f, set, errors, form, check }
}

type Draft = ReturnType<typeof useClientDraft>

/** Cuerpo de la petición a partir del formulario. */
function clientBody(f: FormState, canSetExam: boolean) {
  return {
    firstName: f.firstName,
    lastName: f.lastName,
    phone: f.phone || null,
    email: f.email || null,
    birthDate: f.birthDate || null,
    address: f.address,
    contactPref: f.contactPref,
    lang: f.lang,
    smsConsent: f.smsConsent,
    smsPromoConsent: f.smsPromoConsent,
    emailConsent: f.emailConsent,
    sellerId: f.sellerId || null,
    tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
    source: f.source,
    ...(canSetExam ? { priorExamAt: f.priorExamAt || null } : {}),
  }
}

/** Tras guardar: refresca las listas y la ficha. */
function useClientSaved() {
  const qc = useQueryClient()
  return (c: Client) => {
    qc.invalidateQueries({ queryKey: ["clients"] })
    qc.invalidateQueries({ queryKey: ["client", c.id] })
  }
}

const duplicatesOf = (e: Error) =>
  e instanceof ApiError && e.status === 409 && Array.isArray(e.body.duplicates) ? (e.body.duplicates as Client[]) : null

interface ClientFieldsProps extends Pick<Draft, "f" | "set" | "errors"> {
  /** Bajo cada casilla: cuándo se dio el consentimiento (en la edición). */
  hints?: Partial<Record<ConsentKind, string>>
  /** Texto que vio el cliente cuando dio su consentimiento (en la edición). */
  given?: Partial<Record<ConsentKind, string | null>>
}

function ClientFields({ f, set, errors, hints, given }: ClientFieldsProps) {
  const { can } = useSession()
  const all = useT()
  const t = all.clients.form
  const { locale } = useLocale()
  // El texto legal lo da la API: el mismo que se guarda con el consentimiento.
  const texts = useQuery({
    queryKey: ["consent-texts", locale],
    queryFn: () => api<Record<ConsentKind, string> & { legal: LegalLinks }>("/clients/consent-texts"),
    staleTime: 5 * 60_000,
  })
  // Ya aceptado: el texto que leyó entonces, tal cual. Si no, el vigente, para enseñárselo.
  const legal = (kind: ConsentKind, checked: boolean) => {
    const accepted = checked && given?.[kind]
    return accepted ? { note: t.consent.acceptedLabel, text: accepted } : { note: t.consent.shownLabel, text: consentParts(texts.data?.[kind]).body }
  }
  // Una sola vez para todas: los de Ajustes o, si no hay, los del texto («Términos: dirección»).
  const ownLinks = [
    { label: t.consent.privacyPolicy, url: texts.data?.legal.privacyUrl.trim() },
    { label: t.consent.terms, url: texts.data?.legal.termsUrl.trim() },
  ].filter((l) => l.url)
  const links = ownLinks.length ? ownLinks : consentLinks(texts.data).map((link) => {
    const [label, address] = link.split(": ")
    return { label, url: `https://${address}` }
  })
  const users = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users") })
  const sellers = users.data?.filter((u) => u.active && (u.role === "seller" || u.role === "owner")) ?? []
  return (
    <>
      <FormField label={t.firstName} error={errors.firstName}><Input name="firstName" autoComplete="off" aria-required value={f.firstName} onChange={(e) => set("firstName", e.target.value)} /></FormField>
      <FormField label={t.lastName} error={errors.lastName}><Input name="lastName" autoComplete="off" aria-required value={f.lastName} onChange={(e) => set("lastName", e.target.value)} /></FormField>
      <FormField label={t.phone} error={errors.phone}><Input name="phone" type="tel" autoComplete="off" placeholder="(305) 555-0100…" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></FormField>
      <FormField label={t.email} error={errors.email}><Input name="email" type="email" autoComplete="off" spellCheck={false} value={f.email} onChange={(e) => set("email", e.target.value)} /></FormField>
      <FormField label={t.birthday}><DateField name="birthDate" startView="years" clearable max={localYmd()} value={f.birthDate} onValueChange={(v) => set("birthDate", v)} /></FormField>
      <FormField label={t.seller}>
        <SelectField name="sellerId" value={f.sellerId} onValueChange={(v) => set("sellerId", v)} options={[{ value: "", label: t.unassigned }, ...sellers.map((u) => ({ value: u.id, label: u.fullName }))]} />
      </FormField>
      <FormField label={t.address} className="sm:col-span-2"><Input name="address" autoComplete="off" value={f.address} onChange={(e) => set("address", e.target.value)} /></FormField>
      <FormField label={t.contactPref}>
        <SelectField name="contactPref" value={f.contactPref} onValueChange={(v) => set("contactPref", v)} options={(Object.keys(all.common.contact) as ContactPref[]).map((k) => ({ value: k, label: all.common.contact[k] }))} />
      </FormField>
      <FormField label={t.lang}>
        <SelectField name="lang" value={f.lang} onValueChange={(v) => set("lang", v)} options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAME[l] }))} />
      </FormField>
      <FormField label={t.tags}><Input name="tags" autoComplete="off" placeholder={t.tagsPlaceholder} value={f.tags} onChange={(e) => set("tags", e.target.value)} /></FormField>
      <FormField label={t.source}><Input name="source" autoComplete="off" value={f.source} onChange={(e) => set("source", e.target.value)} /></FormField>
      {can("exam.write") && (
        <FormField label={t.priorExam}><DateField name="priorExamAt" clearable max={localYmd()} value={f.priorExamAt} onValueChange={(v) => set("priorExamAt", v)} /></FormField>
      )}

      <div className="grid gap-3 rounded-lg border p-3 sm:col-span-2">
        <div>
          <p className="text-sm font-medium">{t.consent.title}</p>
          <p className="text-xs text-muted-foreground">{t.consent.optional}</p>
        </div>
        {/* Cada permiso se pregunta y se guarda por separado. */}
        <Consent checked={f.smsConsent} onChange={(v) => set("smsConsent", v)} label={t.consent.sms} hint={hints?.sms ?? t.consent.smsHint} legal={legal("sms", f.smsConsent)} />
        <Consent checked={f.smsPromoConsent} onChange={(v) => set("smsPromoConsent", v)} label={t.consent.smsPromo} hint={hints?.smsPromo} legal={legal("smsPromo", f.smsPromoConsent)} />
        <Consent checked={f.emailConsent} onChange={(v) => set("emailConsent", v)} label={t.consent.email} hint={hints?.email} legal={legal("email", f.emailConsent)} />
        {links.length > 0 && (
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {links.map((l) => (
              <a key={l.label} href={l.url} target="_blank" rel="noreferrer" className="rounded-sm text-primary underline outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{l.label}</a>
            ))}
          </p>
        )}
      </div>
    </>
  )
}

function DuplicatesNotice({ dups, onOpenFile }: { dups: Client[]; onOpenFile: () => void }) {
  const t = useT().clients.form.duplicates
  if (!dups.length) return null
  return (
    <div className="rounded-lg border border-warning bg-warning/10 p-3 sm:col-span-2" aria-live="polite">
      <p className="flex items-center gap-2 text-sm font-medium">
        <AlertTriangleIcon aria-hidden className="size-4" /> {t.title}
      </p>
      <ul className="mt-2 grid gap-1 text-sm">
        {dups.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-words">
              <b>{d.fullName}</b>{d.restricted ? "" : ` · ${formatPhone(d.phone)} ${d.email ?? ""}`}
              <span className="text-muted-foreground">{t.matches(d.matches?.map((m) => t.field[m]) ?? [])}</span>
            </span>
            {d.restricted ? (
              <span className="text-muted-foreground">{t.fileOf(d.seller?.fullName)}</span>
            ) : (
              <Link className="text-primary underline" href={`/clientes/${d.id}`} onClick={onOpenFile}>{t.open}</Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

interface ClientFormProps {
  onSaved?: (c: Client) => void
}

// ───────────── Alta ─────────────

function NewClientForm({ onSaved }: ClientFormProps) {
  const { can } = useSession()
  const { close: onClose, requestClose } = useDialogGuard()
  const all = useT()
  const t = all.clients.form
  const { f, set, errors, form, check } = useClientDraft(empty)
  const [dups, setDups] = useState<Client[]>([])
  const refresh = useClientSaved()

  // Aviso en vivo de posibles duplicados mientras se escribe.
  useEffect(() => {
    const timer = setTimeout(async () => {
      const q = new URLSearchParams()
      if (f.phone.replace(/\D/g, "").length >= 10) q.set("phone", f.phone)
      if (f.email.includes("@")) q.set("email", f.email)
      if (f.firstName && f.lastName) {
        q.set("firstName", f.firstName)
        q.set("lastName", f.lastName)
      }
      setDups([...q.keys()].length ? await api<Client[]>(`/clients/duplicates?${q}`).catch(() => []) : [])
    }, 350)
    return () => clearTimeout(timer)
  }, [f.phone, f.email, f.firstName, f.lastName])

  const save = useMutation({
    mutationFn: (force: boolean) => {
      // En el alta los datos vacíos se omiten.
      const body = Object.fromEntries(Object.entries({ ...clientBody(f, can("exam.write")), force }).filter(([, v]) => v !== null && v !== ""))
      return api<Client>("/clients", "POST", body)
    },
    onSuccess: (c) => {
      refresh(c)
      toast.success(t.registered)
      onClose()
      onSaved?.(c)
    },
    onError: (e) => {
      setDups(duplicatesOf(e) ?? dups)
      toast.error(e.message)
    },
  })
  const submit = (force: boolean) => check() && save.mutate(force)

  return (
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{t.newTitle}</DialogTitle></DialogHeader>
      <form ref={form} noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit(false) }}>
        <ClientFields f={f} set={set} errors={errors} />
        <DuplicatesNotice dups={dups} onOpenFile={onClose} />
        <DialogFooter className="sm:col-span-2">
          <Button type="button" variant="outline" size="lg" onClick={requestClose}>{all.common.cancel}</Button>
          {dups.length > 0 ? (
            <Button type="button" size="lg" variant="secondary" disabled={save.isPending} onClick={() => submit(true)}>
              {t.duplicates.registerAnyway}
            </Button>
          ) : (
            <Button type="submit" size="lg" disabled={save.isPending}>{save.isPending ? t.registering : t.register}</Button>
          )}
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

// ───────────── Edición ─────────────

function EditClientForm({ client, onSaved }: ClientFormProps & { client: Client }) {
  const { can } = useSession()
  const { close: onClose, requestClose } = useDialogGuard()
  const all = useT()
  const t = all.clients.form
  const fmt = useFormat()
  const consentDate = (iso: string | null) => (iso ? t.consent.givenOn(fmt.dateTime(iso, "day")) : undefined)
  const { f, set, errors, form, check } = useClientDraft(fromClient(client))
  const [dups, setDups] = useState<Client[]>([])
  const refresh = useClientSaved()

  const save = useMutation({
    // null en PATCH borra el dato.
    mutationFn: () => api<Client>(`/clients/${client.id}`, "PATCH", { ...clientBody(f, can("exam.write")), force: false }),
    onSuccess: (c) => {
      refresh(c)
      toast.success(t.updated)
      onClose()
      onSaved?.(c)
    },
    onError: (e) => {
      setDups(duplicatesOf(e) ?? [])
      toast.error(e.message)
    },
  })

  return (
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{t.editTitle}</DialogTitle></DialogHeader>
      <form ref={form} noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (check()) save.mutate() }}>
        <ClientFields
          f={f}
          set={set}
          errors={errors}
          hints={{ sms: consentDate(client.smsConsentAt), smsPromo: consentDate(client.smsPromoConsentAt), email: consentDate(client.emailConsentAt) }}
          given={{ sms: client.smsConsentText, smsPromo: client.smsPromoConsentText, email: client.emailConsentText }}
        />
        <DuplicatesNotice dups={dups} onOpenFile={onClose} />
        <DialogFooter className="sm:col-span-2">
          <Button type="button" variant="outline" size="lg" onClick={requestClose}>{all.common.cancel}</Button>
          <Button type="submit" size="lg" disabled={save.isPending}>{save.isPending ? all.common.saving : all.common.save}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

type FieldErrors = Partial<Record<"firstName" | "lastName" | "phone" | "email", string>>

function validate(f: FormState, messages: Messages["clients"]["form"]["errors"]): FieldErrors {
  const errors: FieldErrors = {}
  if (!f.firstName.trim()) errors.firstName = messages.firstName
  if (!f.lastName.trim()) errors.lastName = messages.lastName
  const digits = f.phone.replace(/\D/g, "").length
  if (f.phone.trim() && (digits < 10 || digits > 15)) errors.phone = messages.phone
  if (f.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) errors.email = messages.email
  return errors
}

interface ConsentProps {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  hint?: string
  /** Aviso legal que se muestra al cliente y se guarda con su consentimiento. */
  legal: { note: string; text?: string }
}

function Consent({ checked, onChange, label, hint, legal }: ConsentProps) {
  return (
    <div className="grid gap-2">
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-sm">{label}</span>
          {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
        </span>
        <Switch checked={checked} onCheckedChange={onChange} />
      </label>
      {legal.text && (
        <p className="rounded-md bg-muted/60 p-2.5 text-xs leading-relaxed text-pretty whitespace-pre-line text-muted-foreground">
          <span className="font-medium text-foreground">{legal.note}</span> {legal.text}
        </p>
      )}
    </div>
  )
}
