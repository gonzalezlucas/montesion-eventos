# Montesion Eventos

Sistema web privado para administrar fiestas, listados de invitados, mesas, proveedores externos y el control de ingreso de cada evento. Funciona en `https://montesion.wnd.ar`, de forma independiente de WND Signage Cloud (contenedores, red, volúmenes y base de datos propios).

## Tecnología

| Componente | Tecnología |
|---|---|
| Aplicación (frontend + backend) | Next.js 16 + TypeScript |
| Diseño | Tailwind CSS 4 |
| Base de datos | PostgreSQL 16 (contenedor propio, sin puertos publicados) |
| Acceso a datos | Prisma 7 |
| Calendario | FullCalendar 6 |
| Autenticación | Sesiones propias en base de datos + hash Argon2id (`@node-rs/argon2`) |
| Excel | ExcelJS (`.xlsx`) y SheetJS oficial (`.xls`, opcional) |
| Word | Mammoth |
| PDF | Poppler (`pdftotext`) + OCR local con Tesseract (español) |
| Informes PDF | PDFKit |
| Despliegue | Docker Compose, detrás del Caddy existente |

Ningún documento se envía a servicios externos: la lectura de archivos y el OCR se hacen dentro del propio servidor.

## Estructura

```
/opt/montesion/
├── app/                  Código de la aplicación (Next.js)
├── docker-compose.yml    Servicios: db, app, backup
├── .env                  Variables reales (no se sube al repositorio)
├── .env.example          Plantilla de variables
├── backups/              Copias diarias (base + archivos)
├── scripts/              backup-loop.sh, restore.sh
└── README.md
```

## Instalación

1. Clonar el repositorio en `/opt/montesion` y crear el `.env`:

   ```bash
   cd /opt/montesion
   cp .env.example .env
   sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -base64 32 | tr -d '/+=')|" .env
   ```

   Completar `PROXY_NETWORK` con la red Docker del Caddy existente (`docker network ls`; en este VPS es la red `edge` del stack de WND).

2. Construir y levantar:

   ```bash
   docker compose up -d --build
   docker compose ps
   ```

   Las migraciones de base de datos se aplican solas al iniciar el contenedor `app`.

3. Crear el primer administrador (la contraseña se pasa por variable, nunca queda en el código):

   ```bash
   docker compose exec -e NEW_PASSWORD='una-clave-segura' app node scripts/create-admin.mjs lucas "Lucas" ADMIN
   ```

   Con `-e MUST_CHANGE=1` se obliga a cambiar la contraseña en el primer ingreso.

4. Proxy inverso (Caddy de WND). Agregar este bloque al Caddyfile y recargar Caddy **sin reiniciarlo**:

   ```caddy
   montesion.wnd.ar {
       encode zstd gzip
       request_body {
           max_size 12MB
       }
       reverse_proxy montesion-app:3000
   }
   ```

   ```bash
   docker exec wnd-caddy caddy validate --config /etc/caddy/Caddyfile
   docker exec wnd-caddy caddy reload --config /etc/caddy/Caddyfile
   ```

   Caddy obtiene y renueva solo el certificado de `montesion.wnd.ar`.

5. Cloudflare (zona `wnd.ar`): registro `A` `montesion` → IP pública del VPS, proxy activado, TTL automático. El modo SSL de la zona ya es *Full (strict)*; no hace falta cambiar nada global.

## Operación diaria

| Tarea | Comando (desde `/opt/montesion`) |
|---|---|
| Ver estado | `docker compose ps` |
| Ver registros | `docker compose logs -f app` |
| Reiniciar | `docker compose restart app` |
| Detener | `docker compose stop` (sólo Montesion) |
| Actualizar | `git pull && docker compose up -d --build` |
| Copia manual ahora | `docker compose exec backup sh /backup-loop.sh now` |

Nunca usar `docker compose down -v`: borra los volúmenes con los datos.

## Copias de seguridad

- El servicio `backup` hace todos los días a las `BACKUP_HOUR` (04:00 por defecto, hora de Buenos Aires) un `pg_dump` de la base y un `.tar.gz` de los archivos (logo).
- Se guardan en `/opt/montesion/backups/` y se conservan `BACKUP_KEEP_DAYS` días (14 por defecto).
- Recomendado: copiar esa carpeta periódicamente fuera del VPS.

### Restaurar

```bash
cd /opt/montesion
ls backups/
./scripts/restore.sh backups/montesion_AAAA-MM-DD_HHMM.dump
# Archivos (logo), si hiciera falta:
docker run --rm -v montesion_appdata:/data -v "$PWD/backups":/b alpine tar -xzf /b/montesion_archivos_AAAA-MM-DD_HHMM.tar.gz -C /data
```

## Seguridad

- HTTPS de punta a punta (Cloudflare Full strict + certificado válido en Caddy).
- Contraseñas con Argon2id; sesiones en base de datos con cookie `HttpOnly` y revocables.
- Permisos validados en el servidor en cada endpoint (Administrador, Organizador, Recepción).
- Bloqueo temporal tras 5 intentos fallidos por usuario o 20 por IP en 15 minutos.
- Enlaces de clientes con tokens aleatorios de 192 bits, revocables, con vencimiento y `noindex`.
- El enlace del cliente sólo permite ver y modificar el listado de su propio evento.
- Archivos importados validados por extensión y contenido, con límite de 10 MB.
- Historial de acciones (`audit_logs`) e historial de ingresos (`attendance_logs`).
- Sin credenciales en el código: todo se configura por `.env`.

## Desarrollo local

```bash
cd app
cp ../.env.example .env   # y definir DATABASE_URL hacia un PostgreSQL local
npm install
npx prisma migrate dev
npm run dev
```
