#!/bin/sh
# Copia de seguridad diaria: base de datos (pg_dump) + archivos (logo).
# Guarda en ./backups y conserva los últimos BACKUP_KEEP_DAYS días.
set -u
run_backup() {
  ts=$(date +%Y-%m-%d_%H%M)
  tmp="/backups/.montesion_$ts.dump.part"
  if pg_dump -Fc -f "$tmp"; then
    mv "$tmp" "/backups/montesion_$ts.dump"
    tar -czf "/backups/montesion_archivos_$ts.tar.gz" -C /data . 2>/dev/null || true
    echo "[backup] OK montesion_$ts.dump"
  else
    rm -f "$tmp"
    echo "[backup] ERROR al generar la copia" >&2
  fi
  find /backups -name 'montesion_*' -type f -mtime +"${BACKUP_KEEP_DAYS:-14}" -delete
}
if [ "${1:-}" = "now" ]; then run_backup; exit 0; fi
echo "[backup] Programado todos los días a las ${BACKUP_HOUR}:00 (America/Argentina/Buenos_Aires)"
last=""
while true; do
  today=$(date +%F)
  hour=$(date +%H)
  if [ "$hour" = "$BACKUP_HOUR" ] && [ "$last" != "$today" ]; then
    run_backup
    last="$today"
  fi
  sleep 300
done
