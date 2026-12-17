"use client"

import { ShieldAlertIcon, WifiOffIcon } from "lucide-react"
import { BrandWordmark } from "@/components/brand"
import { Button } from "@/components/ui/button"
import { fadeIn, press } from "@/components/ui/motion"
import { useT } from "@/i18n"
import { cn } from "@/lib/utils"
import { useKioskFlow } from "./kiosk-context"
import { bigButton } from "./kiosk-parts"

/** Mientras llega la configuración: solo la marca, centrada. El nombre de la óptica aún no se pinta. */
function KioskLoading() {
  return (
    <div className="my-auto flex justify-center">
      <BrandWordmark className={cn("w-56", fadeIn)} />
    </div>
  )
}

/**
 * Lo que se ve si no se puede atender, a pantalla completa: el iPad no está
 * autorizado o no hay conexión (con «Reintentar»).
 */
function KioskProblem({ kind }: { kind: "untrusted" | "offline" }) {
  const { actions } = useKioskFlow()
  const t = useT().kiosk
  const Icon = kind === "untrusted" ? ShieldAlertIcon : WifiOffIcon
  return (
    <section role="alert" className={cn("my-auto flex max-w-xl flex-col items-center gap-6 py-6 text-center", fadeIn)}>
      <Icon aria-hidden strokeWidth={1.75} className="size-16 text-muted-foreground" />
      <div className="grid gap-3">
        <h1 className="text-step text-balance">{t[kind].title}</h1>
        <p className="text-kiosk text-muted-foreground text-pretty">{t[kind].body}</p>
      </div>
      {kind === "offline" && (
        <Button variant="outline" size="lg" className={cn(bigButton, "mt-2 min-w-48", press)} onClick={actions.retry}>{t.retry}</Button>
      )}
    </section>
  )
}

/** Lo que ocupa la pantalla cuando aún no se puede atender: la carga o un problema. Con todo listo, nada. */
export function KioskStatusScreen() {
  const { meta: { status } } = useKioskFlow()
  if (status === "loading") return <KioskLoading />
  if (status === "untrusted" || status === "offline") return <KioskProblem kind={status} />
  return null
}
