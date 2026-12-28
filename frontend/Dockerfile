# ─── Frontend: 6-page static site (Dashboard, Teams, Judging, Leaderboard, Schedule, DevOps) served by Nginx ─────────────────────────────────────
# Built on Alpine's own nginx package, which gets security fixes faster than
# the nginx:alpine image (Trivy found CRITICAL CVEs in nginx:1.28-alpine).
FROM alpine:3.23

# Retries: the Alpine mirror can be slow or time out on some connections
RUN for i in 1 2 3; do apk upgrade --no-cache && apk add --no-cache nginx gettext-envsubst && break; \
      echo "apk failed (try $i), retrying in 10s"; sleep 10; done \
 && command -v nginx \
 && rm -f /etc/nginx/http.d/default.conf \
 && mkdir -p /etc/nginx/conf.d /etc/nginx/templates /usr/share/nginx/html /run/nginx \
 && ln -sf /dev/stdout /var/log/nginx/access.log \
 && ln -sf /dev/stderr /var/log/nginx/error.log

# Where Nginx should proxy /api/ to (overridable at run time)
ENV BACKEND_HOST=backend \
    BACKEND_PORT=5000

COPY nginx.conf /etc/nginx/nginx.conf
COPY templates/ /etc/nginx/templates/
COPY docker-entrypoint.sh /docker-entrypoint.sh
COPY public/ /usr/share/nginx/html/
RUN chmod +x /docker-entrypoint.sh

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz || exit 1

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]
