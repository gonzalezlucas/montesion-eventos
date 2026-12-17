#!/bin/sh
set -e
echo "[montesion] Aplicando migraciones de base de datos..."
cd /migrate && NODE_PATH=/migrate/node_modules node node_modules/prisma/build/index.js migrate deploy
cd /app
exec "$@"
