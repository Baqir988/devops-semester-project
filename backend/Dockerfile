# ─── Stage 1: Install production dependencies ─────────────────────────────────
FROM node:22-alpine AS deps

WORKDIR /app

# Copy package files first (layer cache optimization)
COPY package*.json ./

# Install ONLY production deps (no devDependencies)
RUN npm ci --omit=dev

# ─── Stage 2: Production image ────────────────────────────────────────────────
FROM node:22-alpine

# Install dumb-init for proper PID 1 signal handling
RUN for i in 1 2 3; do apk upgrade --no-cache && apk add --no-cache dumb-init && break; sleep 10; done && command -v dumb-init && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

# Create non-root user
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Copy deps from stage 1
COPY --from=deps /app/node_modules ./node_modules

# Copy source
COPY server.js .
COPY package.json .

# Ownership
RUN chown -R appuser:appgroup /app

USER appuser

EXPOSE 5000

# Build number from the CI/CD pipeline, shown on the DevOps page and in /api/info
ARG APP_VERSION=dev
ENV NODE_ENV=production \
    APP_VERSION=${APP_VERSION}

HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=5 \
  CMD wget -qO- http://127.0.0.1:5000/api/health || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server.js"]
