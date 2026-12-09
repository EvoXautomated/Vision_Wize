import type { MetadataRoute } from "next"

/** PWA: se instala en el iPad desde Safari con «Añadir a pantalla de inicio». */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vision Wize · Clientes",
    short_name: "Vision Wize",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f1e8",
    theme_color: "#f3f1e8",
    orientation: "any",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
