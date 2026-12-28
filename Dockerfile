# CoreFactory: static files and the shared world, no dependencies.
FROM node:24-alpine

ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 COREFACTORY_DATA=/data
WORKDIR /app

# only what the browser and the server need
COPY index.html manifest.webmanifest LICENSE ./
COPY src ./src
COPY vendor ./vendor
COPY music ./music
COPY tools/server.mjs ./tools/
# a new volume takes over this owner
RUN mkdir /data && chown node:node /data

ARG VERSION=dev
# the start screen shows the release this image was built from
RUN sed -i "s|name=\"version\" content=\"dev\"|name=\"version\" content=\"${VERSION}\"|" index.html \
  && grep -qF "name=\"version\" content=\"${VERSION}\"" index.html
LABEL org.opencontainers.image.title="corefactory" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.source="https://github.com/highgroup-at/corefactory"

USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "--max-old-space-size=128", "tools/server.mjs"]
