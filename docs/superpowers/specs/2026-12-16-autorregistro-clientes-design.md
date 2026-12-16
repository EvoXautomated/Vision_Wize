# Autorregistro de clientes en el iPad de la tienda

Fecha: 2026-12-16 · Estado: pendiente de aprobación

## Para qué

Hoy toda ficha la crea alguien del equipo con su PIN. En la tienda el flujo real es otro: el cliente llega, toma el iPad y se registra solo, sin que nadie lo atienda. Su ficha entra al sistema al momento y el equipo la ve en «Clientes» y en «Hoy» como cualquier otra.

Recepción no debe quedar cargada con una cola de fichas por aprobar. Solo interviene en las excepciones: un cliente ya registrado que cambia un dato de contacto, o un posible duplicado.

## Objetivos

- Un «modo registro» en el iPad que el cliente usa sin sesión del equipo.
- La ficha se crea siempre y al momento, con consentimientos de SMS y correo guardados con fecha, texto exacto y origen.
- Un cliente que ya existe no genera una segunda ficha y no ve ningún dato de la ficha existente.
- El equipo ve quién se registró hoy y resuelve las excepciones con un toque.

## Fuera de alcance

- Registro desde la casa del cliente o desde el sitio web (Fase 3, origen `web`).
- Verificación del teléfono con un código por SMS.
- Que el cliente consulte o edite su ficha existente en pantalla.
- Pedir cita desde el quiosco.
- Fichas de menores con tutor: cada persona se registra por separado; si comparten teléfono, el sistema sugiere vincularlas como familia.

## Lo que haría fracasar esto aunque «funcione»

- Que el quiosco revele, directa o indirectamente, si un teléfono, correo o nombre ya está en el sistema.
- Que alguien sin PIN salga del modo registro y llegue a las fichas.
- Que los datos de un cliente queden en pantalla para el siguiente.
- Que un consentimiento quede guardado sin el texto que se mostró.
- Que se pida o se guarde graduación, diagnóstico o seguro médico (contrato, cláusula 10.4).

## Enfoques considerados

1. **Modo registro en el mismo iPad, puerta por dispositivo autorizado (elegido).** El equipo activa el modo, la sesión se cierra y la pantalla solo puede crear registros. La API acepta el registro por el token del dispositivo, no por un usuario. Reutiliza el concepto de dispositivo autorizado que ya existe y no añade un rol ni un PIN compartido.
2. **Un quinto rol «cliente» con su propia sesión.** Encaja con la frase «rol de cliente», pero una sesión abierta en un iPad sin vigilancia es un token que da acceso a la API; habría que recortarle permiso por permiso todo lo demás. Más superficie de ataque para el mismo resultado.
3. **Enlace o código QR al teléfono del cliente.** Evita compartir el iPad, pero abre el registro a internet (hace falta captcha, límites, verificación) y deja fuera a quien no trae móvil. Es la Fase 3.

Sobre los ya registrados se consideró una cola de revisión para todo y un código por SMS. Se descartaron: la primera carga a recepción, el segundo cuesta un SMS por registro y bloquea a quien no tiene el móvil a mano. Decidido con el dueño: la ficha se crea siempre; solo los cambios de datos de contacto esperan confirmación.

## Cómo lo vive cada uno

### El equipo: entrar y salir del modo registro

- En el menú de la persona (arriba a la derecha) hay una acción «Modo registro». Cualquier rol puede activarla.
- Al activarla se cierra la sesión de esa persona, el iPad recuerda que está en modo registro y abre `/registro`.
- Mientras el iPad esté en modo registro, abrir la app, recargar o ir a cualquier otra dirección vuelve a `/registro`.
- Para salir hay un botón discreto «Personal» en una esquina. Abre la pantalla normal de «¿Quién eres?» y PIN. Un PIN correcto quita el modo registro y entra a la app. Cancelar vuelve al registro.
- La app no puede impedir que alguien cierre el navegador o cambie de aplicación en el iPad. Para eso se documenta en el README el «Acceso guiado» de iPadOS, que fija el iPad a la app.

### El cliente: tres pantallas

Pensado para iPad horizontal (1180×820), objetivos táctiles grandes y trato de usted.

1. **Bienvenida.** Nombre de la óptica, «Regístrese en un minuto», selector Español / English y un botón «Comenzar».
2. **Sus datos.** Nombre y apellidos (obligatorios), teléfono móvil, correo, fecha de nacimiento y «¿Cómo nos conoció?» (opcionales). Hace falta teléfono o correo, al menos uno. Sin dirección: menos que teclear.
3. **Avisos y privacidad.** Dos casillas separadas y sin marcar, SMS y correo, cada una con su texto legal completo a la vista (el mismo que da la API y se guarda). La casilla de SMS solo se puede marcar si escribió teléfono; la de correo, si escribió correo. Debajo, el aviso de privacidad breve y el botón «Terminar registro».
4. **Gracias.** «Gracias, {nombre}. Ya está registrado. En un momento le atendemos.» Vuelve sola a la bienvenida a los 8 segundos.

```
┌──────────────────────────────────────────────────────────────┐
│  Vision Wize                                  Español | English │
│                                                              │
│  Sus datos                                        Paso 1 de 2 │
│  ┌ Nombre ───────────────┐  ┌ Apellidos ─────────────────┐   │
│  └───────────────────────┘  └────────────────────────────┘   │
│  ┌ Teléfono móvil ───────┐  ┌ Correo ─────────────────────┐  │
│  └───────────────────────┘  └────────────────────────────┘   │
│  ┌ Fecha de nacimiento ──┐  ┌ ¿Cómo nos conoció? ────────┐   │
│  └───────────────────────┘  └────────────────────────────┘   │
│                                                              │
│  [ Empezar de nuevo ]                          [ Continuar ] │
│                                                    Personal  │
└──────────────────────────────────────────────────────────────┘
```

Reglas de la pantalla:

- Nunca muestra datos de una ficha existente ni dice si el cliente ya existía. El mensaje final es idéntico en todos los casos.
- Se vacía al terminar, al tocar «Empezar de nuevo» y tras 60 segundos sin actividad (antes muestra «¿Sigue ahí?» con 15 segundos de cuenta atrás).
- Los campos llevan `autocomplete="off"`; el teléfono usa teclado numérico y el correo teclado de correo, sin autocorrección.
- El idioma elegido por el cliente vale solo para ese registro y vuelve a español al reiniciarse. Decide el idioma del texto legal que se guarda.
- Si falla la conexión, el formulario conserva lo escrito y muestra «No se pudo guardar. Inténtelo de nuevo o avise al personal».

Texto del aviso de privacidad (mi propuesta; conviene que lo valide quien lleve lo legal):

> Usamos sus datos para atenderle y, solo si lo acepta, para enviarle avisos. No los vendemos ni los compartimos con terceros. Puede pedir que los corrijamos o eliminemos en cualquier momento.

### El equipo: qué ve después

- **«Hoy»** gana una sección «Se registraron hoy»: cada registro del día con nombre, hora y una etiqueta según el caso («Nuevo», «Ya era cliente», «Cambios por confirmar», «Posible duplicado»). Tocar uno abre la ficha. Desde ahí se inicia la visita como siempre.
- **La ficha** de un cliente autorregistrado lleva la etiqueta «Autorregistro · sin confirmar». Se quita sola la primera vez que alguien del equipo edita la ficha o le abre una visita. No bloquea nada: la ficha es completa desde el primer momento (búsqueda, citas, mensajes).
- **Cambios por confirmar.** Si un cliente ya registrado escribió un teléfono o correo distinto al de su ficha, la ficha muestra un aviso con el valor actual y el nuevo, y dos botones: «Aplicar cambios» y «Descartar».
- **Posible duplicado.** La ficha nueva muestra un aviso con la otra ficha y tres salidas: «Unir fichas» (quien tenga el permiso), «Vincular como familia» y «Son personas distintas».
- **«Clientes»** tiene un filtro «Por revisar» con las fichas que tienen un aviso abierto.

## Reglas de coincidencia

Al recibir un registro, la API busca entre las fichas vivas (no borradas ni unidas a otra). Los nombres se comparan sin tildes ni mayúsculas (`searchKey`), el teléfono normalizado y el correo en minúsculas.

| Caso | Condición | Qué pasa |
|---|---|---|
| **Nuevo** | Ninguna ficha comparte nombre, teléfono ni correo | Se crea la ficha |
| **Es la misma persona** | Exactamente una ficha con el mismo nombre completo **y** el mismo teléfono, correo o fecha de nacimiento | No se crea ficha; se registra la llegada sobre la existente |
| **Dudoso** | Cualquier otra coincidencia: mismo teléfono o correo con otro nombre, mismo nombre sin otro dato en común, o más de una ficha candidata | Se crea la ficha nueva con aviso de posible duplicado apuntando a la candidata más parecida |

Cuando es la misma persona:

- **Datos que la ficha no tenía** (teléfono, correo, fecha de nacimiento, «cómo nos conoció»): se rellenan al momento.
- **Teléfono o correo distintos a los de la ficha:** no se tocan. Quedan como cambio por confirmar.
- **Fecha de nacimiento distinta:** no se toca y no genera aviso (es dato de identidad, no de contacto; lo corrige el personal si hace falta).
- **Nombre:** no se cambia nunca (ya coincide salvo tildes).
- **Consentimientos:** marcar una casilla que la ficha no tenía lo da al momento, con origen `kiosk`, siempre que el canal coincida con el de la ficha. Si el teléfono (o correo) escrito es distinto al de la ficha, ese consentimiento viaja con el cambio pendiente y se guarda al aplicarlo, con la fecha y el texto del momento en que el cliente lo marcó. Dejar una casilla sin marcar **no** retira un consentimiento anterior.
- **El consentimiento vale para el dato para el que se dio.** Si el cliente escribe un teléfono distinto y marca la casilla de SMS, ese consentimiento viaja siempre con el cambio pendiente, aunque la ficha ya tuviera uno para el número anterior. Al aplicar un cambio de teléfono, el consentimiento de SMS de la ficha pasa a ser el que viajaba con el cambio; si no viajaba ninguno, se retira (el anterior era para otro número) y el aviso lo advierte antes de aplicar. Igual con el correo.
- **Cliente dado de baja** (`unsubscribedAt`): el quiosco no revierte la baja. Si marca una casilla, queda como aviso «quiere volver a recibir mensajes» para que el personal lo gestione (un STOP por SMS solo lo revierte el cliente escribiendo START).

La baja vale por canal, no solo por ficha: un STOP da de baja a todas las fichas con ese teléfono. Por eso, **en cualquier caso** (nuevo, dudoso o misma persona), si el teléfono escrito ya figura en una ficha dada de baja, el consentimiento de SMS no se guarda y queda el mismo aviso «quiere volver a recibir mensajes». Lo mismo con el correo.

## Datos

- `ConsentSource` gana el valor `kiosk` («en el iPad de la tienda, por el propio cliente»).
- `Client` gana `selfRegisteredAt` y `confirmedAt` (ambos opcionales). «Sin confirmar» es `selfRegisteredAt` con valor y `confirmedAt` vacío. `confirmedAt` se pone al editar la ficha un miembro del equipo o al crearle una visita.
- Tabla nueva `SelfRegistration`, una fila por envío del quiosco:
  - `clientId` (la ficha creada o la existente), `deviceId`, `lang`, `createdAt`
  - `outcome`: `created` | `matched` | `possible_duplicate`
  - `duplicateOfId`: la ficha candidata, en `possible_duplicate`
  - `pending` (JSON): lo que espera confirmación: `phone`, `email`, `smsConsent`, `emailConsent` (con su texto) y `resubscribe`. Vacío si no hay nada.
  - `resolvedAt`, `resolvedById`, `resolution` (`applied` | `dismissed` | `merged` | `family` | `distinct`)
  - `needsReview`: el registro tiene un aviso abierto (`pending` no vacío o `possible_duplicate`, sin resolver).
- Cada alta, relleno y resolución se anota en `AuditLog`. Las acciones del quiosco van sin `actorId` y con `via: 'kiosk'` y el dispositivo en `changes`.
- Al unir fichas, los registros de la ficha absorbida pasan a la que queda y sus avisos de duplicado se dan por resueltos.
- No se añade ningún dato clínico ni de seguros.

## API

Rutas del quiosco, sin sesión, con el dispositivo como puerta (`X-Device-Token` de un dispositivo autorizado; si aún no hay ninguno autorizado, se rechazan; con `DEVICE_TRUST=false` pasan, como el resto):

- `GET /kiosk/config` → nombre de la óptica, textos de consentimiento en el idioma pedido y opciones de «cómo nos conoció». No devuelve datos de clientes.
- `POST /kiosk/registrations` → siempre `201 { "ok": true }` cuando los datos son válidos, sea cual sea el caso. Los errores de validación (400) hablan solo de lo que el cliente escribió.
- Límite: 30 registros por dispositivo cada 10 minutos, contados sobre `SelfRegistration` (sin dependencia nueva y válido con varias instancias). Al pasarlo, 429.

Rutas del equipo (con sesión):

- `GET /today` añade `registrations`: los de hoy, con su ficha resumida, `outcome` y si necesita atención.
- `GET /clients/:id` añade `selfRegistered` (sin confirmar) y `registration` (el aviso abierto, si lo hay).
- `GET /clients?review=1` filtra las fichas con aviso abierto.
- `POST /self-registrations/:id/apply` y `/dismiss` (permiso `clients.write`): aplica o descarta los cambios pendientes. Aplicar pasa por las mismas validaciones que editar una ficha: si el teléfono o correo ya es de otro cliente responde 409, y el personal puede repetir con `force` («Aplicar de todos modos»), igual que al editar. Descartar no toca la ficha y el consentimiento que viajaba con el cambio se pierde (se dio para un dato que no se aceptó).
- `POST /self-registrations/:id/distinct` (permiso `clients.write`): «son personas distintas». Unir y vincular como familia usan las rutas que ya existen y cierran el aviso. Al unir desde el aviso queda la ficha antigua y absorbe a la nueva, con sus consentimientos y registros; la ficha que queda no pasa a «sin confirmar».

## Permisos y visibilidad

- Entrar al modo registro: cualquier persona con sesión. Salir: cualquier PIN válido.
- El permiso `clients.merge` pasa a incluir a recepción por defecto, para que los duplicados no se acumulen esperando al dueño. El dueño puede quitarlo en Ajustes → Permisos. Las ópticas que ya personalizaron ese permiso conservan lo suyo.
- Una ficha autorregistrada nace sin vendedora. Quien no tiene «ver clientes de otras vendedoras» hoy solo ve las suyas, así que **no vería a un cliente recién registrado**. Abrir una visita hoy tampoco asigna la ficha a la vendedora (solo la visita). Decidido con el dueño:
  - Las fichas autorregistradas que siguen sin vendedora son visibles para cualquier rol con `clients.read`. El resto de fichas sin vendedora (importadas o creadas por recepción) siguen como hoy.
  - Cuando una vendedora le abre la visita a una ficha autorregistrada sin vendedora, la ficha queda como suya y deja de ser visible para las demás.

## Pruebas

- API (`api/test/kiosk.test.ts`): alta nueva; misma persona sin cambios; relleno de datos vacíos; cambio de teléfono pendiente y su aplicación con el consentimiento; posible duplicado por teléfono compartido; varias candidatas; cliente dado de baja; respuesta idéntica en todos los casos; rechazo sin dispositivo; límite de envíos; el texto guardado en inglés; auditoría sin actor.
- Unitarias de la función de coincidencia (pura) en `api/src`.
- Web: textos en `dict.test`, y Playwright (`web/e2e/registro.spec.ts`): entrar al modo, registrarse, ver el registro en «Hoy» tras salir con PIN, la pantalla se vacía por inactividad, y la app no es alcanzable sin PIN.
- La cobertura no baja del suelo de `vitest.config`.

## Decisiones tomadas por el dueño

- La ficha se crea siempre y al momento; no hay aprobación previa.
- Solo las modificaciones de datos de un cliente existente pasan por el personal.
- Sin código por SMS.
- Las vendedoras ven a los autorregistrados sin vendedora, y la ficha queda para quien le abre la visita.

## Decisiones mías, corregibles

- Modo registro por dispositivo, sin rol nuevo.
- Marca «sin confirmar» que se quita sola, en vez de dos estados con paso manual.
- Campos del formulario (sin dirección) y exigencia de teléfono o correo.
- Los datos vacíos se rellenan sin revisión; los consentimientos nuevos se aplican al momento salvo que cambie el canal.
- El quiosco no revierte una baja.
- Límite de 30 registros cada 10 minutos y tiempos de inactividad (60 s + 15 s).
- Recepción puede unir fichas por defecto.
- Texto del aviso de privacidad.

## Queda para quien lo construya

- Diseño visual fino de las pantallas, dentro de los componentes y el tema existentes.
- Nombres internos, estructura de módulos y forma exacta del JSON de `registration`.
- Lista de opciones de «¿Cómo nos conoció?» (un ajuste con valores por defecto razonables).
