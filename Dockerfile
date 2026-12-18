FROM node:24.14.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json index.html .nvmrc ./
COPY src ./src
COPY public ./public
COPY scripts ./scripts
COPY tests ./tests
RUN npm run typecheck && npm test && npm run build && npm prune --omit=dev

FROM node:24.14.0-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN curl -fsSL https://github.com/nervosnetwork/fiber/releases/download/v0.11.0-rc1/fnn_v0.11.0-rc1-x86_64-linux-portable.tar.gz -o /tmp/fnn.tar.gz \
 && echo "58cbd37ec4aaa802e59aa6443974e449ab81a361998fac8de878146cfc2d0bb9  /tmp/fnn.tar.gz" | sha256sum -c - \
 && mkdir /opt/fiber && tar -xzf /tmp/fnn.tar.gz -C /opt/fiber \
 && rm /tmp/fnn.tar.gz
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/src ./src
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/dist ./dist
RUN mkdir -p /var/data /home/node/.ssh \
 && chmod 0700 /home/node/.ssh \
 && chown -R node:node /var/data /app /home/node/.ssh
USER node
ENV NODE_ENV=production IF_DATA_DIR=/var/data/exchange FIBER_CONFIG=/var/data/fiber/app-config.json
ENV IF_DEMO_MEDIA_DIR=/var/data/demo-media
EXPOSE 10000
CMD ["node", "scripts/hosted-entry.ts"]
