"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { KioskFlow } from "@/components/kiosk/kiosk-flow"
import { useKiosk } from "@/lib/kiosk"
import { useSession } from "@/lib/session"

/** Pantalla del cliente en modo registro. «Personal» lleva al PIN. */
export default function RegistroPage() {
  const router = useRouter()
  const { user, loading } = useSession()
  const kiosk = useKiosk()

  useEffect(() => {
    if (kiosk === false && !loading) router.replace(user ? "/" : "/login")
  }, [kiosk, loading, user, router])

  if (kiosk !== true) return null

  return (
    // Fija a la pantalla: el teclado en pantalla no empuja la página; lo que se desplaza es `KioskFlow.Body`.
    // `kiosk`: los colores del registro, con su texto a 7:1 (theme.css).
    <main className="kiosk fixed inset-0 flex flex-col gap-4 overflow-hidden pt-[max(1.5rem,env(safe-area-inset-top))]">
      <KioskFlow>
        <KioskFlow.Aura />
        <KioskFlow.Header />
        <KioskFlow.Body>
          <KioskFlow.Steps />
          <KioskFlow.Status />
          <KioskFlow.Staff />
        </KioskFlow.Body>
        <KioskFlow.IdleWarning />
      </KioskFlow>
    </main>
  )
}
