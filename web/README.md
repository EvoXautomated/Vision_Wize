# Vision Wize · web

Aplicación de la tienda (Next.js + shadcn/ui, PWA para iPad). La instalación, las variables de entorno y el despliegue están en el [README](../README.md) y en [DESPLIEGUE.md](../DESPLIEGUE.md) de la raíz.

```bash
npm run dev        # desarrollo en http://localhost:3010
npx tsc --noEmit   # tipos
npx eslint src     # lint
npm test           # pruebas unitarias (utilidades, textos, puente hacia la API)
npm run build      # build de producción
npm run test:e2e   # pruebas de navegador (necesita el Postgres local)
```
