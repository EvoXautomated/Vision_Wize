# Copias de seguridad y restauración · Fase 1

Todo el sistema vive en una sola base PostgreSQL 17. La API y la web no guardan datos: si se pierden, se vuelven a desplegar desde el repositorio. Recuperar la base es recuperarlo todo.

## Qué copias hay

| Copia | Quién la hace | Cuánto dura | Para qué |
|---|---|---|---|
| **Recuperación a un momento dado** (PITR) | Render, continuamente | 3 días en el plan Hobby del espacio de trabajo, 7 en Pro o superior | Volver a cómo estaba la base hace unas horas (un error, un borrado masivo) |
| **Exportación** (copia lógica) | Render, cuando se pide en *Recovery → Create export* | 7 días | Una copia descargable puntual |
| **Copia semanal propia** (`pg_dump`) | El responsable técnico, cada lunes | La que se decida guardar (se recomiendan 12 semanas) | Tener una copia fuera de Render, por si falla la cuenta o el proveedor |

Render no hace copias de las bases del plan gratuito; la de producción (`visionwize-db`) es de pago y sí las tiene. El plan del espacio de trabajo se ve en *Workspace Settings → Billing*.

## Copia semanal propia

Desde un ordenador con PostgreSQL 17 (`pg_dump --version`), con la **URL externa** de la base (Render → `visionwize-db` → *Connect → External*):

```bash
pg_dump --format=custom --no-owner --no-acl --file=visionwize-$(date +%F).dump "<URL externa>"
```

La copia contiene datos personales de los clientes: guárdela cifrada (un disco o una carpeta de la nube con cifrado y acceso solo del responsable) y borre las que pasen de 12 semanas. No lleva graduaciones, diagnósticos ni seguros, porque el sistema no los guarda (cláusula 10.4).

## Cómo restaurar

**Caso habitual: volver a un momento de los últimos días (PITR).**

1. Render → `visionwize-db` → *Recovery* → *Restore database*.
2. Elegir la hora (al menos 10 minutos antes de ahora) y un nombre para la base nueva. Render crea una **base nueva**; la original no se toca.
3. Comprobar la base nueva (por ejemplo, conectarse con `psql` y contar clientes: `SELECT count(*) FROM "Client";`).
4. En `visionwize-api` → *Environment*, cambiar `DATABASE_URL` por la **URL interna** de la base nueva y guardar. La API se reinicia y aplica las migraciones que falten.
5. Entrar en la web desde el iPad y revisar un par de fichas. Cuando todo esté bien, suspender la base antigua y borrarla pasados unos días.

**Desde un archivo de copia** (exportación de Render o copia semanal propia):

1. Crear una base vacía de PostgreSQL 17 (en Render: *New → Postgres*, región Virginia).
2. Restaurar la copia en ella. Si es un `.dump` de `pg_dump`:

   ```bash
   pg_restore --no-owner --no-acl --exit-on-error --dbname="<URL externa de la base nueva>" visionwize-AAAA-MM-DD.dump
   ```

   Si es una exportación de Render (`.dir.tar.gz`), descomprimirla primero (`tar -xzf`) y pasar la carpeta resultante a `pg_restore` en lugar del archivo.
3. Seguir desde el punto 4 del caso anterior.

Restaure siempre en una base **vacía**: `pg_restore` sobre una base con datos puede mezclar o borrar registros.

## Simulacro de restauración

`api/scripts/restore-drill.mjs` comprueba que una copia se puede restaurar de verdad:

```bash
npm --prefix api run test:restore                  # copia la base de DATABASE_URL, la restaura y compara
node api/scripts/restore-drill.mjs copia.dump      # restaura un archivo y cuenta los registros
```

Sin argumentos hace una copia con `pg_dump`, la restaura en una base desechable (`<base>_restore`), comprueba con Prisma que las migraciones están al día y compara tabla por tabla el número de registros. Si algo no coincide, termina con error. Al acabar borra la base desechable (`KEEP=true` la conserva).

Conviene repetirlo **cada trimestre** con la última copia semanal propia (segunda forma) y anotar aquí el resultado.

### Registro de simulacros

| Fecha | Copia | Resultado | Tiempo | Quién |
|---|---|---|---|---|
| 2026-12-08 | Base de desarrollo con datos de demostración (`pg_dump` → `optica_restore`) | Correcto: 16 tablas y 111 registros iguales que el original; 7 migraciones al día | Copia 0,6 s; restauración 0,3 s | Equipo de desarrollo |

Pendiente: el primer simulacro con una copia de **producción**, en cuanto haya datos reales. Para no dejar datos de clientes en un portátil, hágalo con PITR en Render (crear una base restaurada, contar registros y borrarla) o borre el `.dump` al terminar.

## Recomendaciones

- La base acepta conexiones externas desde cualquier dirección (`0.0.0.0/0`). Están protegidas con contraseña, pero conviene limitarlas a la IP de quien hace la copia semanal (*Networking → Access Control*). La API la usa por la red interna y no se ve afectada.
- Si se pierde el acceso a la cuenta de Render, la copia semanal propia es la única forma de recuperar los datos: no la omita.
