// Genera las pantallas de arranque del iPad (apple-touch-startup-image) con el
// Chromium de Playwright: fondo #f3f1e8 y el logo centrado a un tercio del ancho.
// Uso: npm --prefix web run splash
import { chromium } from "@playwright/test"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const outDir = join(root, "public", "splash")
const logo = `data:image/png;base64,${readFileSync(join(root, "public", "brand", "logo.png")).toString("base64")}`

// Color de la marca en tema claro: --brand-logo = --brand-gold, leído de theme.css
// (la primera declaración es la de :root en claro). Como en components/brand.tsx,
// el PNG es una máscara pintada con ese color.
const BRAND_LOGO = /--brand-gold:\s*([^;]+);/.exec(readFileSync(join(root, "src", "styles", "theme.css"), "utf8"))?.[1]
if (!BRAND_LOGO) throw new Error("No encuentro --brand-gold en src/styles/theme.css")

// Píxeles físicos (ancho × alto en vertical); el horizontal es el mismo par girado.
const SIZES = [
  [1536, 2048],
  [1620, 2160],
  [1640, 2360],
  [1668, 2388],
  [2048, 2732],
]

const sizes = SIZES.flatMap(([w, h]) => [[w, h], [h, w]])

mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch()
try {
  for (const [w, h] of sizes) {
    // Ventana de la mitad con deviceScaleFactor 2: el PNG sale con w×h píxeles exactos.
    const context = await browser.newContext({
      viewport: { width: w / 2, height: h / 2 },
      deviceScaleFactor: 2,
    })
    const page = await context.newPage()
    await page.setContent(
      `<!doctype html><meta charset="utf-8"><style>
        html,body{margin:0;height:100%;background:#f3f1e8}
        body{display:grid;place-items:center}
        div{width:33.3333vw;aspect-ratio:1200/234;background-color:${BRAND_LOGO};
          mask-image:url(${logo});mask-position:center;mask-repeat:no-repeat;mask-size:contain}
      </style><div></div>`,
    )
    // La máscara es una imagen: se espera a que esté decodificada antes de la captura.
    await page.evaluate((src) => Object.assign(new Image(), { src }).decode(), logo)
    const png = await page.screenshot({ type: "png" })
    writeFileSync(join(outDir, `splash-${w}x${h}.png`), png)
    await context.close()
  }
} finally {
  await browser.close()
}
