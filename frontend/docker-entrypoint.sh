#!/bin/sh
# Renders the server block from the template, filling in only BACKEND_* variables
# (Nginx's own $host, $uri ... stay untouched), then starts Nginx.
set -e
envsubst '${BACKEND_HOST} ${BACKEND_PORT}' \
  < /etc/nginx/templates/default.conf.template \
  > /etc/nginx/conf.d/default.conf
nginx -t -q
exec "$@"
