# CoreFactory: static files behind an unprivileged nginx, no server logic.
FROM nginxinc/nginx-unprivileged:stable-alpine

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
# only what the browser needs
COPY index.html manifest.webmanifest LICENSE /usr/share/nginx/html/
COPY src /usr/share/nginx/html/src
COPY vendor /usr/share/nginx/html/vendor
COPY music /usr/share/nginx/html/music

ARG VERSION=dev
LABEL org.opencontainers.image.title="corefactory" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.source="https://github.com/highgroup-at/corefactory"

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
