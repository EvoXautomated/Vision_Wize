import { describe, expect, it } from "vitest"
import { cn } from "./utils"

describe("cn", () => {
  it("la escala del registro es un tamaño de letra, no un color", () => {
    expect(cn("text-kiosk", "text-muted-foreground")).toBe("text-kiosk text-muted-foreground")
    expect(cn("text-display text-balance", "text-foreground")).toBe("text-display text-balance text-foreground")
    expect(cn("text-sm", "text-step")).toBe("text-step")
  })
})
