# ─── Frontend: static SPA served by Nginx ─────────────────────────────────────
FROM nginx:1.28-alpine

# Patch OS packages so the image scans clean in Trivy
RUN apk upgrade --no-cache

# Where Nginx should proxy /api/ to (overridable at run time)
ENV BACKEND_HOST=backend \
    BACKEND_PORT=5000 \
    NGINX_ENVSUBST_FILTER=^BACKEND_

# Main config + server-block template (rendered by the image's entrypoint)
RUN rm -f /etc/nginx/conf.d/*
COPY nginx.conf /etc/nginx/nginx.conf
COPY templates/ /etc/nginx/templates/

# Static files
COPY index.html /usr/share/nginx/html/index.html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
