"use client"

import { createContext, use, useEffect, useMemo, useRef, useState } from "react"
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
import { Dialog } from "@/components/ui/dialog"
import { useT } from "@/i18n"

interface Guard {
  /** El formulario dice si tiene cambios sin guardar. */
  setDirty: (dirty: boolean) => void
  /** Cerrar como lo haría la persona («Cancelar»): pregunta si hay cambios. */
  requestClose: () => void
  /** Cerrar sin preguntar (ya se guardó). */
  close: () => void
}

const GuardContext = createContext<Guard | null>(null)

export function useDialogGuard() {
  const ctx = use(GuardContext)
  if (!ctx) throw new Error("useDialogGuard fuera de GuardedDialog")
  return ctx
}

/** Avisa al diálogo de si el formulario tiene cambios sin guardar. */
export function useUnsavedChanges(dirty: boolean) {
  const { setDirty } = useDialogGuard()
  useEffect(() => setDirty(dirty), [dirty, setDirty])
}

/**
 * Un diálogo con formulario que no pierde lo escrito: al cerrarlo con Escape, con
 * su botón o con «Cancelar», si hay cambios sin guardar pregunta antes de descartarlos.
 */
export function GuardedDialog({ open, onOpenChange, children }: { open: boolean; onOpenChange: (o: boolean) => void; children: React.ReactNode }) {
  const t = useT().common.discard
  const dirty = useRef(false)
  const [asking, setAsking] = useState(false)

  const guard = useMemo<Guard>(() => {
    const close = () => {
      dirty.current = false
      setAsking(false)
      onOpenChange(false)
    }
    return {
      setDirty: (d) => { dirty.current = d },
      requestClose: () => (dirty.current ? setAsking(true) : close()),
      close,
    }
  }, [onOpenChange])

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : guard.requestClose())}>
        <GuardContext value={guard}>{children}</GuardContext>
      </Dialog>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.title}</AlertDialogTitle>
            <AlertDialogDescription>{t.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.keep}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={guard.close}>{t.confirm}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
