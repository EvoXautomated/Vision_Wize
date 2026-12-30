# Puesta en producción · Fase 1

Tres piezas: una base **PostgreSQL 17**, la **API** (`api/`) y la **web** (`web/`). Las dos últimas tienen su `Dockerfile`; sirven en cualquier proveedor que ejecute contenedores. La web también se puede publicar sin contenedor en un servicio para Next.js.

## En Render

`render.yaml` crea las tres piezas en la región de Virginia: la base (`visionwize-db`), la API (`visionwize-api`) y la web (`visionwize-web`). La web llama a la API por la red privada a través de su puente `/api/v1`, así que no hay que configurar direcciones: la API toma la suya de Render y `APP_SECRET` se genera solo.

Después de crearlo:

1. Crear al dueño desde la *Shell* del servicio `visionwize-api`: `SEED_OWNER_PIN=<4 dígitos> SEED_DEMO=false npx prisma db seed`.
2. Seguir desde el punto 4 (primer acceso). La dirección pública de la API, para los webhooks de Twilio y Resend, es la del servicio `visionwize-api`.
3. Añadir las claves de Resend y Twilio en *Environment* del servicio `visionwize-api`.

El blueprint apunta a `main`. **Despliega el CI de GitHub**: cuando una subida a `main` pasa todas las comprobaciones, el trabajo «Desplegar en Render» de [ci.yml](.github/workflows/ci.yml) pide el despliegue del servicio cuya carpeta cambió (`api/` o `web/`). Si algo falla, no se despliega. Render no despliega por su cuenta (`autoDeployTrigger: off`), y los cambios de `render.yaml` se aplican desde el panel del blueprint (*Manual sync*).

Para que funcione hacen falta dos secretos en el repositorio (*Settings → Secrets and variables → Actions*), con la dirección que da cada servicio de Render en *Settings → Deploy Hook*: `RENDER_DEPLOY_HOOK_API` y `RENDER_DEPLOY_HOOK_WEB`. Sin ellos el trabajo avisa y hay que desplegar a mano (*Manual Deploy* en Render). Si un hook se filtra, se regenera en esa misma pantalla. Para volver a desplegar los dos servicios sin subir nada: en GitHub, *Actions → CI → Run workflow* sobre `main`.

Los apartados siguientes describen cada pieza, para Render o para cualquier otro proveedor.

## 1. Base de datos

- PostgreSQL 17 de pago (las gratuitas no tienen copias). Copias y restauración: [COPIAS.md](COPIAS.md).
- Una sola base y un usuario propio. La API aplica las migraciones al arrancar (`prisma migrate deploy`).

## 2. API

Una sola instancia: el envío de mensajes va con un reloj interno cada 10 minutos.

| Variable | Valor |
|---|---|
| `NODE_ENV` | `production` (la imagen ya lo pone) |
| `DATABASE_URL` | Conexión a la base |
| `PORT` | Puerto que pida el proveedor (por defecto 4000) |
| `APP_SECRET` | Aleatorio, 32 caracteres o más: `openssl rand -hex 32`. Firma los enlaces de baja; si se cambia, los enlaces ya enviados dejan de servir |
| `PUBLIC_API_URL` | Dirección pública de la API con `https://`, sin `/v1`. En Render no hace falta |
| `CORS_ORIGIN` | Dirección de la web con `https://`, o `none` si la web usa su puente |
| `SHOP_TZ` | Zona horaria de la tienda, p. ej. `America/New_York` |
| `SESSION_TTL_HOURS` | Horas que dura una sesión (por defecto 12) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Correo. El dominio del remitente debe estar verificado en Resend |
| `RESEND_WEBHOOK_SECRET` | Secreto `whsec_…` del webhook de Resend |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | SMS. `TWILIO_FROM` es el número o el Messaging Service (`MG…`) |

Sin `APP_SECRET`, `PUBLIC_API_URL` o `CORS_ORIGIN` válidos la API no arranca y dice cuál falta. Sin las claves de Resend o Twilio arranca, pero los mensajes de ese canal se quedan en modo prueba.

Comprobación de salud para el proveedor: `GET /health`.

**Una sola vez**, con la API ya desplegada, crear al dueño (elija un PIN que no sea `0000` ni `1234`):

```bash
SEED_OWNER_PIN=<4 dígitos> SEED_DEMO=false npx prisma db seed
```

## 3. Web

Por defecto la web llama a la API a través de su puente `/api/v1`: basta con darle `API_HOSTPORT` (`servidor:puerto` de la API en la red privada) al arrancar, y en la API poner `CORS_ORIGIN=none`. Si se prefiere que el navegador llame a la API directamente, su dirección se fija al construir y `CORS_ORIGIN` debe ser la dirección de la web:

```bash
docker build --build-arg NEXT_PUBLIC_API_URL=https://<api>/v1 web
```

Debe servirse por `https` para que el iPad la instale como app («Añadir a pantalla de inicio»).

## 4. Primer acceso

1. Abrir la web **en el iPad de la tienda** y entrar como dueño. Ese primer PIN correcto autoriza el iPad; hasta entonces cualquiera que conozca la dirección podría probar el PIN, así que hágalo en cuanto esté desplegado.
2. En *Ajustes → Equipo*: cambiar el PIN del dueño si hace falta, añadir al equipo y generar un código por cada dispositivo adicional.
3. En *Ajustes → La óptica*: nombre y teléfono (salen en los mensajes). En *Ajustes → Mensajes*: revisar textos y horario de envío.
4. Si se pierde el único dispositivo autorizado: arrancar la API con `DEVICE_TRUST=false`, entrar, y volver a quitar la variable.

## 5. Mensajes

**Twilio (SMS)**

- Registro **A2P 10DLC** de la marca y la campaña: sin él los operadores de EE. UU. bloquean los SMS. Tarda días; conviene empezarlo ya. Antes de enviarlo:
  - En *Ajustes → La óptica*, el nombre de la marca registrada y los enlaces a la política de privacidad y a los términos (son los de la ficha del equipo). Los textos de las casillas llevan la marca y los enlaces fijos, en `api/src/common/consent.ts`: deben coincidir con los de la campaña. En *Ajustes → Mensajes*, la firma vacía o igual a la marca.
  - La política debe decir que los números móviles no se comparten con terceros, la frecuencia de los mensajes y que pueden aplicar tarifas.
  - El registro se hace en el iPad y Twilio no puede abrirlo: subir capturas de sus pantallas a una dirección pública y ponerla en la descripción del consentimiento.
  - Comprobar en Twilio que el número responde a HELP y a STOP.
- En el número o el Messaging Service, *A message comes in* → `POST {PUBLIC_API_URL}/v1/public/twilio/inbound`. El estado de entrega llega solo.

**Resend (correo)**

- Verificar el dominio de `EMAIL_FROM` (registros DNS que indica Resend).
- Crear un webhook a `POST {PUBLIC_API_URL}/v1/public/resend/webhook` con los eventos `email.delivered`, `email.bounced` y `email.complained`, y copiar su secreto en `RESEND_WEBHOOK_SECRET`. Un rebote marca el mensaje como fallido; una queja de spam da de baja al cliente.

**Prueba real antes de abrir**: en *Campañas*, crear un borrador y usar «Enviar prueba» a un teléfono y a un correo propios. En *Ajustes → Mensajes* debe aparecer como enviado y, al poco, como entregado.

## 6. Datos

- Importar los clientes desde *Ajustes → Importar y exportar*. La columna «Notas» no se importa salvo que se active, y nunca las notas con graduaciones, diagnósticos o seguros (cláusula 10.4).
- Los importados no reciben marketing hasta que den su consentimiento.

## 7. Avisos y vigilancia

Tres piezas, de la más rápida a la más independiente:

- **Avisos por correo de la propia API.** Poner en `ALERT_EMAIL` (panel de Render, servicio de la API) la dirección de quien mantiene el sistema; admite varias separadas por comas. Llega un correo cuando hay un error interno, cuando fallan envíos de SMS o correo (con la causa: «Twilio 401», «Resend 422», sin conexión…) y cuando falla el reloj de los mensajes. Como mucho uno por causa y hora. Salen por Resend, así que necesitan `RESEND_API_KEY` y `EMAIL_FROM`; sin ellas solo quedan en el registro de Render. No llevan datos de clientes.
- **Monitor externo** ([monitor.yml](.github/workflows/monitor.yml)). Cada 15 minutos GitHub comprueba que la web responde y que `GET /health/deep` de la API da 200. Esa ruta responde 503 si falla la base de datos, si el reloj de los mensajes lleva 25 minutos sin correr, si hay mensajes en cola desde hace más de un día, si en la última hora fallaron tres envíos o más (y no salieron más de los que fallaron) o si hubo cinco errores internos en 15 minutos. Cuando falla, GitHub avisa por correo: en GitHub, *Settings → Notifications → Actions*, activar el correo para ejecuciones fallidas. No depende de Resend, así que también detecta que el correo esté caído. Solo corre desde `main`, y GitHub lo pausa tras 60 días sin actividad en el repositorio.
- **Render.** En *Workspace Settings → Notifications*, activar los avisos de despliegue fallido y de servicio caído.

Para probar el monitor a mano: pestaña *Actions → Monitor → Run workflow*. Las direcciones se pueden cambiar con las variables `WEB_URL` y `API_URL` del repositorio.
