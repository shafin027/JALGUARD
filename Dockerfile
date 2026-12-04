# ─────────────────────────────────────────────────────────────────────────────
# JalGuard — production image (Next.js standalone output)
#
# Build:   docker build -t jalguard .
# Run:     docker run --rm -p 3000:3000 -e DATABASE_URL=postgres://... jalguard
#
# NOTE: Docker was NOT available on the development machine, so this file is
# authored against the documented Next.js standalone contract but has not been
# built locally. `next build` with output:"standalone" and the file layout are
# verified by the build artefacts; the image build itself is unverified here.
# ─────────────────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN mkdir -p public && npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN groupadd -r nodejs && useradd -r -g nodejs nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Data_Pack is traced into the standalone bundle via outputFileTracingIncludes;
# copy explicitly as a belt-and-braces guarantee for scenario replays.
COPY --from=builder --chown=nextjs:nodejs /app/Data_Pack ./Data_Pack
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
