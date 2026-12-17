#!/bin/sh
# Restaura una copia de seguridad. Uso: ./scripts/restore.sh backups/montesion_AAAA-MM-DD_HHMM.dump
set -eu
cd "$(dirname "$0")/.."
f="${1:?Indicá el archivo .dump a restaurar}"
[ -f "$f" ] || { echo "No existe $f"; exit 1; }
printf "Esto reemplaza TODOS los datos actuales de Montesion por la copia %s. ¿Continuar? (escribí SI): " "$f"
read ans
[ "$ans" = "SI" ] || { echo "Cancelado."; exit 1; }
docker compose stop app
docker compose exec -T db pg_restore -U montesion -d montesion --clean --if-exists --no-owner < "$f"
docker compose start app
echo "Restauración completa."
