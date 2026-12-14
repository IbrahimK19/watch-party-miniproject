FROM node:24-bookworm AS build
WORKDIR /build
COPY package*.json ./
RUN npm ci --no-fund
COPY . .
RUN npm run check && npm run smoke && npm prune --omit=dev

FROM node:24-bookworm-slim
ENV NODE_ENV=production PORT=3000 WATCH_DB=/var/lib/watch/rooms.sqlite
WORKDIR /app
COPY --from=build /build/dist/ ./
COPY --from=build /build/node_modules/ ./node_modules/
RUN mkdir -p /var/lib/watch && chown node:node /var/lib/watch
USER node
VOLUME ["/var/lib/watch"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/api/status').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.js"]
