# Guía de administración · Vision Wize

Para el dueño de la óptica. Explica cómo dejar el sistema a punto y cómo resolver lo habitual. El manejo diario del equipo (recepción, médico, vendedoras) se ve en la sesión de formación.

Todo lo de esta guía está en **Ajustes**, que solo ve el dueño, salvo donde se indica otra cosa.

## 1. Primer día

1. **La óptica** (*Ajustes → La óptica*): nombre, teléfono, correo, dirección, página web y el **enlace para dejar reseña en Google**. El nombre y el teléfono salen en todos los mensajes a los clientes; sin el enlace de Google no se piden reseñas.
2. **Su correo** (*Ajustes → Equipo → su nombre*): ahí llega cada lunes el resumen semanal.
3. **El equipo** (*Ajustes → Equipo → Añadir persona*): nombre, rol y un PIN de 4 dígitos por persona.
4. **Mensajes** (*Ajustes → Mensajes*): revise los textos, el horario de envío y la firma.
5. **Clientes antiguos** (*Ajustes → Importar y exportar*): vea el apartado 8.

## 2. Entrar y los dispositivos

- Cada persona entra con **su** PIN. Así el historial dice quién hizo cada cosa: no comparta PIN.
- Tras **5 PIN erróneos** esa persona queda bloqueada **5 minutos**.
- Solo se puede entrar desde **dispositivos autorizados**. El primer iPad se autorizó al entrar usted por primera vez. Para otro (un segundo iPad, el ordenador de la oficina): *Ajustes → Equipo → Dispositivos autorizados → Autorizar otro dispositivo*. Sale un código que sirve una vez y caduca a los 10 minutos; escríbalo en el dispositivo nuevo al abrir la app.
- Si roban o pierden un iPad, quítelo de la lista: se cierran sus sesiones al momento.
- Para instalar la app en el iPad: abra la dirección en Safari → *Compartir* → *Añadir a pantalla de inicio*.

## 3. Equipo y permisos

**Roles**: dueño, recepción, médico y vendedora. El dueño puede todo. Lo que puede cada rol se ajusta en *Ajustes → Permisos*:

| Permiso | Por defecto |
|---|---|
| Ver fichas de clientes | Recepción, médico, vendedora |
| Registrar y editar clientes | Recepción, vendedora |
| Ver clientes de otras vendedoras | (cada vendedora ve solo los suyos si no se activa) |
| Ver la montura y las compras | Recepción, vendedora |
| Poner o corregir la fecha del examen | Médico |
| Agendar, mover y cancelar citas | Recepción |
| Unir fichas duplicadas | Recepción |
| Exportar clientes a Excel | Solo el dueño |
| Enviar campañas | Solo el dueño |

Gestionar el equipo, los ajustes, borrar fichas e importar son siempre solo del dueño.

- **Cambiar un PIN o un rol** cierra las sesiones abiertas de esa persona.
- **Cuando alguien deja la óptica**: *Dar de baja*. Ya no puede entrar; sus clientes, visitas y notas se conservan. Si era vendedora, reasigne sus clientes desde cada ficha.

## 4. Mensajes automáticos

Salen solos, cada 10 minutos, **solo dentro del horario de envío** (por defecto de 9 a 20 h, hora de la tienda):

| Aviso | Cuándo |
|---|---|
| Recordatorio de revisión | Al cumplirse los meses de revisión desde el último examen (12 por defecto) |
| Segundo recordatorio | Si no ha vuelto pasados los días indicados (15 por defecto; 0 lo desactiva) |
| Confirmación y recordatorio de cita | Al agendar y 24 h antes |
| Lentes listos | Al marcar la visita como «Lentes listos» |
| Bienvenida | Una hora después de la primera visita |
| Cumpleaños | El día del cumpleaños |
| Petición de reseña | Al día siguiente de entregar los lentes, como mucho una vez al año por cliente |

Cada aviso se activa o desactiva por separado y su texto se puede editar. En los textos se pueden usar `{nombre}`, `{optica}`, `{telefono}`, `{fecha}`, `{hora}` y `{resena}`.

- **Longitud de los SMS**: bajo cada texto se ve cuántos SMS ocupa. Un SMS sin tildes admite 160 caracteres; con una sola tilde, 70. Deje activado «Enviar los SMS sin tildes» para que cada aviso cueste 1 SMS. El correo conserva las tildes.
- **«Revisar y enviar ahora»** revisa y envía al momento, sin esperar los 10 minutos y **aunque esté fuera del horario de envío**: úselo con cuidado de noche.
- **Últimos mensajes** muestra cada envío y su estado: pendiente, enviado, entregado, falló o no enviado (por ejemplo, porque el cliente se dio de baja).

**Consentimiento y bajas**

- Solo reciben SMS o correo los clientes que dieron su permiso. Al registrarlos, el formulario muestra el texto legal que hay que enseñarles o leerles; se guarda la fecha, el texto exacto y desde dónde se dio. No es obligatorio para registrarse.
- Quien responde **STOP** a un SMS o pulsa el enlace de baja de un correo queda dado de baja: no recibe recordatorios de revisión, bienvenida, cumpleaños, peticiones de reseña ni campañas. Tras un STOP tampoco recibe ningún SMS más: los avisos de servicio, como «lentes listos» o su cita, solo le llegan por correo; sin correo, «lentes listos» pasa a *Por llamar*. Si retira el permiso, lo que estuviera en cola tampoco sale.
- Los clientes importados no reciben marketing hasta que den su consentimiento.

**Por llamar**: si un cliente tiene un aviso pendiente y no tiene SMS ni correo con permiso, aparece en la lista *Por llamar* con lo que hay que decirle. Tras la llamada, pulse el resultado (agendó cita, le dejé mensaje, llamará él, no le interesa): queda en su historial y sale de la lista.

**Resumen semanal**: cada lunes, al abrir el horario de envío, le llega un correo con los números de la semana anterior comparados con la previa y lo pendiente de la semana. En *Ajustes → Mensajes → Resumen semanal* puede verlo antes o pedir que se lo envíen al momento.

## 5. Campañas

*Campañas → Nueva*: elija el grupo (etiquetas, vendedora, cumpleaños del mes, sin venir desde hace N meses, revisión vencida), el canal y el texto.

1. Antes de enviar verá **cuántos la recibirán** y cuántos SMS cuesta.
2. Use **Enviar prueba** a su propio teléfono o correo.
3. Al confirmar, la campaña se pone en cola y sale dentro del horario de envío. Después verá enviados, entregados, en cola, fallidos y bajas.

Solo reciben los clientes con permiso que no se dieron de baja. Los SMS de campaña terminan siempre con la instrucción para darse de baja.

## 6. Etiquetas

*Ajustes → Etiquetas*: cree etiquetas (VIP, progresivos, lentes de contacto…) para clasificar clientes y elegir a quién escribir. Al eliminar una se quita de todos los clientes que la tengan; no se puede deshacer.

## 7. Fichas de clientes

- **Duplicados**: al registrar, el sistema avisa si ya existe alguien con ese teléfono, correo o nombre. Si aun así hay dos fichas, abra la buena → *Unir duplicado* → elija la otra. Todo su historial pasa a la buena y la otra deja de aparecer; queda constancia de quién las unió.
- **Familias**: en la ficha, *Familia → Añadir familiar* vincula a varios clientes. Quitar a alguien se puede deshacer desde el aviso.
- **Eliminar una ficha** (solo el dueño): deja de aparecer, pero se conserva con su historial y queda en el registro de cambios.
- **Historial**: cada ficha muestra visitas, citas, mensajes, notas y cambios, con quién y cuándo.
- **Lo que nunca se guarda** (contrato, cláusula 10.4): graduaciones, diagnósticos ni seguros médicos. Del examen solo se guarda la fecha. No los escriba en las notas.

## 8. Importar y exportar

**Importar** (*Ajustes → Importar y exportar*): un Excel (.xlsx) o CSV con columnas como Nombre, Apellidos, Teléfono, Correo, Fecha de nacimiento, Dirección, Último examen y Etiquetas.

1. Elija el archivo. Verá un **informe**: cuántos son nuevos, cuántos ya existen y qué filas tienen errores (y por qué). Nada se guarda todavía.
2. Corrija el archivo si hace falta y vuelva a cargarlo.
3. Confirme. Los que ya existen no se duplican.

La columna «Notas» solo se importa si lo activa, y las notas que parezcan graduaciones, diagnósticos o seguros se descartan solas.

**Exportar**: *Clientes → Exportar* o *Ajustes → Importar y exportar*. Sale un Excel con todos los clientes (o en CSV, si lo prefiere). El Excel se puede volver a importar. Contiene datos personales: guárdelo en un lugar seguro y no lo envíe por correo sin cifrar.

## 9. Panel

*Panel* (solo el dueño) muestra las cifras del mes: clientes nuevos, visitas y entregas, revisiones vencidas y las que vencen el mes próximo, citas de los próximos 7 días e inasistencia, visitas por semana, entregas y clientes por vendedora, mensajes de los últimos 30 días (enviados, entregados, fallidos, en cola, por llamar y bajas) y clientes por etiqueta.

## 10. Problemas habituales

| Problema | Qué hacer |
|---|---|
| Alguien olvidó su PIN | *Ajustes → Equipo → su nombre*: póngale uno nuevo. |
| Alguien está bloqueado | Espere 5 minutos, o cámbiele el PIN. |
| **Usted** olvidó su PIN | Pida al responsable técnico que lo restablezca (apartado 11). |
| Se perdió el único iPad autorizado | Pida al responsable técnico que active el acceso sin dispositivo un momento (apartado 11). |
| «Sin conexión con el servidor» | Revise el wifi del iPad. La sesión sigue abierta. |
| Un mensaje figura como «falló» | Compruebe el teléfono o el correo del cliente en su ficha. |
| No salen mensajes | Revise el horario de envío y que el aviso esté activado. Si figuran como «enviado» pero no llegan, avise al responsable técnico. |
| No llega el resumen semanal | Compruebe que su correo está en *Ajustes → Equipo*. |

## 11. Para el responsable técnico

- **Despliegue y variables**: [DESPLIEGUE.md](DESPLIEGUE.md).
- **Copias de seguridad y restauración**: [COPIAS.md](COPIAS.md).
- **Restablecer el PIN del dueño**: en Render, *visionwize-api → Shell*:

  ```bash
  NEW_PIN=<4 dígitos> node scripts/reset-owner-pin.mjs
  ```

  Desbloquea el PIN, cierra las sesiones del dueño y lo anota en el registro de cambios. Si hay varios dueños, añada `OWNER_NAME="<nombre completo>"`.
- **Recuperar el acceso sin dispositivo autorizado**: en *visionwize-api → Environment* poner `DEVICE_TRUST=false`, entrar desde el iPad nuevo y autorizarlo, y **quitar la variable enseguida**. Mientras está desactivado, cualquiera con la dirección puede probar PIN.
- **Mensajes en modo prueba**: si faltan las claves de Resend o Twilio, los mensajes se registran pero no salen. Los SMS a EE. UU. necesitan el registro A2P 10DLC.
- **Licencias de terceros**: [LICENCIAS.md](LICENCIAS.md).
