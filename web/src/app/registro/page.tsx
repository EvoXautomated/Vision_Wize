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
    <main className="flex min-h-dvh flex-col gap-4 overflow-x-hidden px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-10">
      <KioskFlow>
        <KioskFlow.Header />
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
          <KioskFlow.Steps />
          <KioskFlow.Status />
        </div>
        <KioskFlow.IdleWarning />
        <KioskFlow.Staff />
      </KioskFlow>
    </main>
  )
}
