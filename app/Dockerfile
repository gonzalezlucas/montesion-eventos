# syntax=docker/dockerfile:1
# Montesion Eventos — imagen de producción

FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate && npx next build

# Herramientas de migración (Prisma CLI) aisladas del runtime
FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS migrator
WORKDIR /migrate
RUN npm init -y >/dev/null && npm install --no-audit --no-fund prisma@7.10.1 dotenv@17 pg@8 @node-rs/argon2@2

FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 DATA_DIR=/data TZ=America/Argentina/Buenos_Aires
# OCR local (Tesseract en español) y utilidades PDF (poppler). Nada se envía a servicios externos.
RUN apt-get update \
  && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-spa poppler-utils ca-certificates tini \
  && rm -rf /var/lib/apt/lists/*
RUN groupadd -g 1001 app && useradd -u 1001 -g app -m app && mkdir -p /data && chown app:app /data

COPY --from=builder --chown=app:app /app/.next/standalone ./
COPY --from=builder --chown=app:app /app/.next/static ./.next/static
COPY --from=builder --chown=app:app /app/public ./public
COPY --from=migrator --chown=app:app /migrate/node_modules /migrate/node_modules
COPY --chown=app:app prisma /migrate/prisma
COPY --chown=app:app prisma.config.ts /migrate/prisma.config.ts
COPY --chown=app:app scripts /app/scripts
COPY --chown=app:app docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

# Lector opcional de archivos .xls antiguos (SheetJS, distribución oficial). Si no se puede descargar,
# el sistema sigue funcionando y pide guardar el archivo como .xlsx.
ARG SHEETJS_URL=https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
RUN mkdir -p /opt/sheetjs && cd /opt/sheetjs && npm init -y >/dev/null \
  && ((npm install --no-audit --no-fund "$SHEETJS_URL" && echo "SheetJS instalado") || echo "AVISO: SheetJS no disponible; .xls deshabilitado")

USER app
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--", "docker-entrypoint.sh"]
CMD ["node", "server.js"]
