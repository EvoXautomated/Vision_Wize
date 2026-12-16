"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { BrandLogo } from "@/components/brand"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n"
import { useKiosk } from "@/lib/kiosk"
import { useSession } from "@/lib/session"

/** Pantalla del cliente en modo registro. Por ahora solo el marco; el formulario llega después. */
export default function RegistroPage() {
  const t = useT()
  const router = useRouter()
  const { user, loading } = useSession()
  const kiosk = useKiosk()

  useEffect(() => {
    if (kiosk === false && !loading) router.replace(user ? "/" : "/login")
  }, [kiosk, loading, user, router])

  if (kiosk !== true) return null

  return (
    <main className="flex min-h-dvh flex-col items-center gap-8 p-6">
      <div className="flex flex-1 flex-col items-center justify-center gap-8 self-stretch">
        <BrandLogo className="w-72 max-w-full" />
        <h1 className="text-2xl font-semibold text-balance">{t.kiosk.title}</h1>
      </div>
      <footer>
        <Button variant="ghost" size="lg" onClick={() => router.push("/login")}>{t.kiosk.staff}</Button>
      </footer>
    </main>
  )
}
