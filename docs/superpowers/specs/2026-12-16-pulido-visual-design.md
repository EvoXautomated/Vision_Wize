# Pulido visual: que Vision Wize se sienta un producto de primera

Fecha: 2026-12-16 · Estado: aprobado · Segunda versión (sustituye a la que solo trataba el movimiento)

## Para qué

El modo registro funciona, pero se ve plano y genérico. Es la primera pantalla de Vision Wize que toca el cliente de la tienda, y el dueño del producto quiere que todo, registro y CRM, se sienta «a nivel Apple».

Ese nivel no sale de añadir animaciones. Sale, en este orden, de:

1. **Que funcione sin fricción en el dispositivo real**: teclado, dedo, letra legible, cero esperas.
2. **Una base visual coherente**: tipografía, espacio, radios, sombras y color con reglas, no a ojo.
3. **Una idea propia** que solo tenga sentido en una óptica.
4. **Movimiento**, al final y con contención: responde a lo que hace la persona y casi nunca se mueve solo.

La primera versión de este documento empezaba por el punto 4. Esta lo ordena bien.

## Dispositivo

- **Principal: iPad**, instalado como app desde Safari, sobre todo en horizontal. Tamaño de referencia 1180×820.
- **Debe verse bien en todas las resoluciones.** Tamaños que se comprueban: 375×812 (teléfono), 820×1180 y 1180×820 (iPad), 1024×768 (iPad antiguo), 1366×1024 (iPad Pro), 1440×900 y 1920×1080 (escritorio).
- Las decisiones se toman pensando en el iPad y se adaptan al resto; nunca al revés. La tipografía y los márgenes son fluidos (`clamp`) y el contenido tiene anchos máximos, para que en una pantalla grande no se estire ni en un teléfono se apriete.

## Objetivos

- El registro se completa con el teclado del iPad abierto sin que nada quede tapado.
- Un cliente sin sus lentes correctos puede leerlo todo.
- Una base visual con nombre y reglas (tipografía, espacio, radios, elevación, color, iconos, movimiento) que usan el registro y el CRM.
- Un momento propio y reconocible: el **enfoque**.
- El CRM se siente instantáneo para quien lo usa cien veces al día.
- Un diseñador puede incorporarse al final y aportar ilustraciones sin tocar la estructura.

## Fuera de este trabajo

- Cambios en la API, los permisos o los datos que se guardan.
- Rediseñar la disposición de las pantallas del CRM.
- Fotografía e imágenes de terceros. Dribbble y similares son solo referencia.
- Las ilustraciones definitivas: las aporta el diseñador.
- Sonidos. La web en iPad tampoco permite vibración.
- «Deshacer» en lugar de diálogos de confirmación: cambia el comportamiento y necesita apoyo de la API. Queda anotado para después.
- Un rediseño del modo oscuro del CRM. Lo nuevo debe verse bien en los dos modos, nada más.

## Lo que sería un fracaso aunque «funcione»

- Que el registro tarde más que hoy.
- Movimiento que llame la atención sobre sí mismo, o el mismo «fundido y subir» en cada elemento.
- Una pantalla que se parezca a cualquier plantilla: tarjetas iguales con la misma sombra gris, manchas de degradado de adorno, etiquetas con punto medio, flechas en los botones.
- Un adorno provisional que abarate el conjunto. Si no hay ilustración buena, no hay ilustración.
- Que una animación oculte un error o un texto legal.
- Un CRM que se sienta más lento.

## Cómo sabremos que está logrado

| Qué | Medida |
|---|---|
| Rapidez del registro | Un registro completo en el iPad real en menos de 60 s, igual o mejor que hoy |
| Respuesta al toque | Todo control reacciona en menos de 100 ms desde que el dedo toca |
| Fluidez | Ningún fotograma perdido en las transiciones, medido en el iPad de la tienda |
| Teclado | Con el teclado abierto, el campo activo y el botón de avanzar están siempre a la vista |
| Legibilidad | Texto del registro con contraste 7:1 como mínimo; nada por debajo de 17 px |
| Estabilidad | Ningún salto de disposición al cargar, al mostrar un error ni al abrir el teclado |
| Resoluciones | Sin desbordes ni recortes en los siete tamaños de la lista |
| Personas | Cinco clientes reales, al menos dos mayores de 60, completan el registro sin ayuda |

La última fila la organiza el dueño en la tienda; el resto se comprueba durante el trabajo.

## Restricciones

- Sin dependencias nuevas.
- Reglas del proyecto: `size="lg"`, `SelectField`, español de EE. UU. e inglés siempre a la par, trato de usted, composición en vez de props booleanas, React 19.
- Las pruebas de navegador existentes siguen en verde sin relajar sus comprobaciones. Las que dependan de textos o controles que este trabajo cambia se actualizan con el cambio.
- No se pide ni se guarda nada nuevo del cliente.

## Enfoques considerados

**A. CSS y un pequeño gancho propio (elegido).** Transiciones CSS para todo lo que responde al dedo, más un gancho de unas veinte líneas (`usePresence`) que mantiene montado un elemento hasta que termina su transición de salida. Con eso el paso que se va también se anima, que era la única razón real para querer una biblioteca. No añade peso.

**B. Biblioteca de animación (Motion).** Resuelve salidas, disposición y gestos de una vez. Cuesta una dependencia y decenas de KB en una app que no carga ninguna, y dos formas de animar en el mismo proyecto.

**C. View Transitions del navegador.** Fundido real entre páginas. Depende de la versión de Safari del iPad de la tienda, que no conocemos, y complica las pruebas.

Se elige **A**. El dueño delegó el cómo; la decisión es mía.

## Diseño

### 0. Prototipo en el iPad, antes de construir

La apariencia no se decide en un documento. Antes de tocar el registro real se hace un prototipo de usar y tirar, con contenido fijo y sin API, que se abre en el iPad de la tienda. Compara:

- **Bienvenida**, tres variantes: (1) solo tipografía con el momento de enfoque; (2) lo mismo con un aro fino de «lente» que se asienta; (3) lo mismo con el hueco de ilustración ocupado por un marcador gris, para juzgar la composición que heredará el diseñador.
- **Formulario con teclado**, dos variantes: (1) los dos pasos actuales, adaptados al teclado; (2) tres pantallas más cortas: nombre, contacto y, por último, lo opcional con los avisos.

El prototipo se borra al terminar la entrega 1.

**Elección (2026-12-16):** bienvenida 2, el aro de «lente», y formulario de tres pantallas. El dueño la tomó sobre el prototipo en el navegador, a tamaño de iPad; queda por confirmar en el iPad real.

### 1. Base visual

Todo vive en `web/src/styles/theme.css` como variables con nombre. El código de los componentes no escribe valores sueltos.

**Tipografía.** Se mantiene la fuente del sistema: en iPad es San Francisco y no descarga nada. Lo que falta es la escala y el interletrado, que es donde se nota el cuidado.

| Papel | Tamaño / interlínea | Peso | Interletrado |
|---|---|---|---|
| Pantalla (bienvenida, gracias) | `clamp(40px, 5.4vw, 64px)` / 1.05 | 600 | −0.022em |
| Título de paso o de página | `clamp(26px, 2.8vw, 32px)` / 1.15 | 600 | −0.018em |
| Cuerpo del registro | 20px / 1.45 | 400 | 0 |
| Cuerpo del CRM | 17px / 1.45 | 400 | 0 |
| Secundario | 15px / 1.4 | 400 | 0 |
| Mínimo absoluto (CRM, datos densos) | 13px | 500 | +0.005em |

Cifras siempre tabulares donde se comparan o cambian. Líneas de texto de 70 caracteres como máximo.

**Espacio.** Rejilla de 4 px. Objetivos táctiles de 44 px como mínimo en el CRM y 56 px en el registro. Márgenes laterales fluidos: `clamp(16px, 3.4vw, 40px)`.

**Radios.** Cuatro niveles (8, 12, 20, 28 px) y una regla: el radio de dentro es el de fuera menos el relleno. Se acaba el mismo radio en todo.

**Elevación.** Tres niveles y ninguno más:

- *Plano*: sin sombra, borde fino.
- *Elevado* (tarjetas, el formulario): dos capas de sombra muy suaves teñidas con el oliva de la marca, no gris neutro.
- *Flotante* (menús, diálogos): la superficie translúcida que ya existe en `ui/popup.ts`.

**Color.** La paleta de marca no cambia. Dos detalles:

- En pantallas de gama ampliada, como la del iPad, el dorado y el oliva se declaran también en Display P3, con el valor actual como respaldo.
- Cualquier degradado se interpola en OKLCH y lleva un grano del 2 % para que no haga bandas.

**Iconos.** Un solo grosor de trazo (1.75) y tres tamaños (16, 20, 24 px), alineados ópticamente con el texto que acompañan.

### 2. La idea propia: el enfoque

Lo que ocurre en una óptica es que algo borroso se vuelve nítido. Ese es el único gesto que el producto hace por su cuenta:

- **Al llegar a la bienvenida**, el nombre de la óptica pasa de ligeramente desenfocado a nítido en 480 ms, como al ponerse unos lentes.
- **En «Gracias»**, el nombre del cliente hace lo mismo.

No se usa en ningún otro sitio. Es desenfoque de texto, no una referencia a la graduación: no muestra ni sugiere ningún dato clínico. Con «reducir movimiento» se sustituye por un fundido.

### 3. El registro

**Apariencia fija.** El registro usa siempre la apariencia clara de la marca, sin heredar el modo claro u oscuro del dispositivo ni la preferencia de quien lo activó. Fondo marfil liso; sin manchas de degradado.

**Bienvenida y reposo.** Es lo que el iPad muestra casi todo el día.

- El saludo alterna «Bienvenido» y «Welcome» con un fundido lento cada 6 s.
- El idioma se elige aquí y es lo que arranca el registro: dos botones del mismo tamaño, «Continuar en español» y «Continue in English». Se ahorra un toque y desaparece el botón «Comenzar» con su flecha. Durante los pasos queda un cambio de idioma discreto en la cabecera.
- Mientras llegan los datos de la tienda se ve solo la marca, centrada; cuando llegan, el nombre entra con el enfoque. Nunca un título vacío.

**Teclado.** Con el teclado del iPad abierto queda media pantalla. El paso se adapta (`visualViewport`):

- La cabecera se compacta y el campo activo se coloca en el tercio superior de lo visible.
- Una barra con el botón de avanzar se acopla justo encima del teclado.
- La tecla de retorno dice «Siguiente» y salta al campo siguiente; en el último, «Listo» cierra el teclado.
- No se pone foco automático al entrar en un paso: levantaría el teclado antes de que el cliente lea.

**Legibilidad.** Muchos clientes llegan sin sus lentes correctos.

- Cuerpo de 20 px y contraste 7:1.
- Un botón «Aa» en la cabecera alterna entre tamaño normal y grande (×1.25). Vuelve a normal con cada registro nuevo.

**Campos.**

- **Teléfono**: se da formato mientras se escribe, «(305) 555-0101». Es solo presentación; la API sigue normalizando.
- **Fecha de nacimiento**: tres controles (día, mes, año) en lugar del calendario, que es mala herramienta para un año lejano. Componente nuevo solo para el registro; el CRM conserva `DateField`.
- **Opcionales**: la palabra «opcional» va como nota bajo la etiqueta, sin punto medio.
- **Errores**: el hueco del mensaje se reserva para que nada salte. Si con eso un paso deja de caber, gana la reserva y el paso se desplaza.
- **Progreso**: una sola barra continua. «Paso 1 de 2» deja de mostrarse dos veces: queda como nombre accesible de la barra.

**Envío.** «Guardando…» no aparece si la respuesta llega antes de 300 ms y, si aparece, se mantiene al menos 500 ms, para que no parpadee.

**Gracias.** El círculo y la marca de verificación actuales se quedan; la marca se dibuja y el nombre entra con el enfoque. Una línea fina se vacía durante los 8 s de espera; es decorativa y con «reducir movimiento» se queda fija.

**Cuando algo falla.** «Sin conexión» y «dispositivo no autorizado» pasan de un icono y una frase a pantallas completas: qué pasa, qué puede hacer el cliente (avisar al personal) y, para el equipo, el botón de reintentar. Los textos nuevos van en los dos idiomas.

**«¿Sigue ahí?».** La cuenta atrás pasa a ser un anillo que se vacía, con el número dentro; el lector de pantalla la anuncia una vez, no cada segundo.

**App instalada.** Pantalla de arranque con la marca, sin selección de texto ni lupa al mantener pulsado fuera de los campos, y sin rebote de página. La orientación sigue siendo libre; el diseño parte de la horizontal.

**Accesibilidad.** Al cambiar de paso, el foco va al título del paso y se anuncia. Se respeta el tamaño de letra del sistema y `prefers-contrast`.

### 4. Movimiento

Variables en `theme.css` y recetas en `web/src/components/ui/motion.ts`, hermano de `popup.ts`.

| Nombre | Valor | Uso |
|---|---|---|
| `--dur-instant` | 120 ms | Respuesta al toque, salidas |
| `--dur-quick` | 200 ms | Lo que flota, errores, cambios de estado |
| `--dur-base` | 320 ms | Entrada de un paso |
| `--dur-slow` | 480 ms | El enfoque y los trazos que se dibujan |
| `--ease-enter` | `cubic-bezier(0.22, 1, 0.36, 1)` (la actual `--ease-out-soft`) | Lo que entra |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Lo que sale |
| `--ease-move` | `cubic-bezier(0.45, 0, 0.25, 1)` | Lo que va de un sitio a otro |

Reglas:

- **Todo lo que responde a la persona es una transición**, no una animación por fotogramas: si se cancela a medias, da la vuelta desde donde esté.
- **El paso que sale también se anima** (`usePresence`): sale en `--dur-instant` hacia el lado contrario al que entra el nuevo.
- **La respuesta al toque empieza al apoyar el dedo** y se cancela si el dedo se desliza fuera. Los estilos de «hover» solo existen donde hay puntero (`@media (hover: hover)`).
- **Lo que se va a tocar no se mueve**: los botones principales entran solo con opacidad.
- **Nada se mueve solo**, salvo el enfoque, el saludo alterno de la bienvenida y la línea de «Gracias».
- **Sin entradas escalonadas** en listas ni «fundido y subir» en cada sección.
- **«Reducir movimiento» no lo apaga todo.** La regla global actual anula todas las duraciones; se sustituye por otra que quita desplazamientos, escalas y desenfoques y conserva los fundidos de hasta 200 ms.
- Solo se animan `opacity`, `transform`, `filter` (solo en el enfoque), colores, `stroke-dashoffset` y el ancho de la barra de progreso. Nunca la altura de un bloque.
- Nada dura más de 480 ms, salvo la línea de «Gracias».

### 5. El CRM

Para el equipo, la calidad es rapidez. Sin cambiar la disposición:

- **Sin parpadeos al volver.** Las listas conservan los datos anteriores mientras recargan; el esqueleto solo aparece la primera vez y tiene la forma del contenido final.
- **Precarga al tocar.** Al apoyar el dedo en un cliente o en una sección, su consulta empieza antes de soltar.
- **Diálogos y teclado.** En pantallas táctiles, un diálogo con campos se ancla arriba para que el teclado no lo tape.
- **Mismas reglas de base**: escala tipográfica, radios, elevación e iconos de §1 aplicados a `ui/*` y revisados pantalla por pantalla.
- **Mismo movimiento**: botones, diálogos, hojas y avisos con las variables de §4, igual que los desplegables. El cambio de sección pasa a ser solo un fundido.
- **Pestañas y navegación**: la activa cambia de fondo y color con transición; no se construye un indicador deslizante.
- **Entrada con PIN**: los puntos se rellenan al instante y un PIN incorrecto sacude la fila una vez.
- **Estados vacíos**: «Hoy» y «Clientes» usan `ui/empty` (existe y no se usa) con un texto que invite a actuar.

### 6. Huecos para ilustración

Componente `BrandArt` (`web/src/components/brand-art.tsx`), una variante compuesta por hueco:

| Hueco | Dónde | Proporción |
|---|---|---|
| `BrandArt.Welcome` | Bienvenida del registro | 4:3 |
| `BrandArt.Empty` | Estados vacíos de «Hoy» y «Clientes» | 1:1 |

- **Vacíos hasta que llegue el diseñador.** No se dibuja nada provisional. Un hueco sin arte no se pinta ni deja espacio en blanco, y la pantalla está compuesta para verse terminada sin él.
- `BrandArt.Welcome` es una capa decorativa en posición absoluta: en horizontal, a la derecha; en vertical y en teléfono, abajo y más tenue. Cambiarla no mueve nada.
- Los dibujos entran en el código como SVG en línea para heredar los colores de la marca. El diseñador no queda limitado a un solo color: puede usar cualquiera de los tonos de marca y se enlazan a sus variables al incorporarlos.
- La entrada con PIN y «Gracias» no llevan hueco. Quedan anotadas en la guía como opciones para el diseñador.

### 7. Entrega al diseñador

`docs/diseno/`:

- **`guia-visual.md`**: la base de §1 y el movimiento de §4 con sus nombres en el código, las medidas de cada hueco en cada tamaño de pantalla, cómo se incorpora un dibujo y qué decisiones quedan abiertas para él.
- **`tokens.json`**: colores, tipografía, espacio, radios, sombras y tiempos en un formato que se importa en Figma, generado desde `theme.css`.
- **`capturas/`**: cada pantalla del registro y cada sección del CRM en 1180×820, 820×1180 y 375×812, claro y oscuro.
- **`videos/`**: un clip corto de cada transición, porque el movimiento no se ve en una imagen.

Capturas, videos y `tokens.json` se generan con un comando (`npm --prefix web run diseno`) para repetirlos tras cada cambio.

## Entregas

Cada una con su PR:

0. **Prototipo** en el iPad y elección (no se fusiona).
1. **Base visual, movimiento y registro** (§1 a §4 y el hueco de la bienvenida).
2. **CRM** (§5 y el hueco de los estados vacíos).
3. **Entrega al diseñador** (§7).

## Comprobación

- Las de siempre: `tsc`, `eslint`, `npm test`, `npm run build` y `npm run test:e2e`.
- Pruebas de navegador nuevas:
  - con «reducir movimiento», el registro completo funciona;
  - se puede escribir en el primer campo nada más entrar al paso;
  - con una ventana de 1180×420 (teclado abierto simulado), el campo activo y el botón de avanzar son visibles;
  - el registro no desborda en 375×812 ni en 1920×1080;
  - «Aa» agranda el texto y vuelve a normal tras un registro.
- Unitarias para el formato del teléfono, el campo de fecha en tres partes y `usePresence`.
- Revisión en el iPad real con la tabla de «Cómo sabremos que está logrado», y contra `web-design-guidelines`.

## Datos que faltan

No bloquean el trabajo; se construye con el supuesto indicado.

- **Modelo de iPad de la tienda y su versión de iPadOS.** Supuesto: un iPad básico de 60 Hz. Decide cuánto desenfoque se puede permitir.
- **Cómo está montado** (soporte, horizontal o vertical). Supuesto: horizontal.
- **Si el diseñador trabaja en Figma.** Supuesto: sí; por eso `tokens.json`.

## A criterio de quien lo construya

- Los valores exactos de sombras y desplazamientos dentro de lo descrito.
- Cómo se sirve el prototipo al iPad (red local o una ruta sin enlazar).
- La forma interna de `usePresence` y de la adaptación al teclado.
- El texto exacto de las pantallas de error y de los estados vacíos, en los dos idiomas y con las reglas de estilo del proyecto.
