import { describe, expect, it } from "vitest"
import { DEFAULT_LOCALE, isLocale, LOCALE_NAME, LOCALES, MESSAGES } from "./dict"

/** Forma de un árbol de textos: las mismas claves, y funciones con los mismos argumentos. */
const shape = (v: unknown): unknown => {
  if (typeof v === "function") return `fn(${v.length})`
  if (Array.isArray(v)) return v.map(shape)
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, shape(x)]))
  return typeof v
}

const leaves = (v: unknown, path = ""): [string, string][] => {
  if (typeof v === "string") return [[path, v]]
  if (v && typeof v === "object") return Object.entries(v).flatMap(([k, x]) => leaves(x, path ? `${path}.${k}` : k))
  return []
}

describe("textos de la interfaz", () => {
  it("el inglés tiene exactamente los mismos textos que el español", () => {
    expect(shape(MESSAGES.en)).toEqual(shape(MESSAGES.es))
  })

  it("no queda ningún texto vacío", () => {
    for (const locale of LOCALES) {
      const empty = leaves(MESSAGES[locale]).filter(([, text]) => !text.trim()).map(([path]) => path)
      expect(empty, locale).toEqual([])
    }
  })

  it("en español se usa «…» y no tres puntos", () => {
    const dots = leaves(MESSAGES.es).filter(([, text]) => text.includes("...")).map(([path]) => path)
    expect(dots).toEqual([])
  })

  it("reconoce los idiomas disponibles", () => {
    expect(DEFAULT_LOCALE).toBe("es")
    expect(isLocale("en")).toBe(true)
    expect(isLocale("fr")).toBe(false)
    expect(isLocale(null)).toBe(false)
    expect(Object.keys(LOCALE_NAME)).toEqual([...LOCALES])
  })
})
