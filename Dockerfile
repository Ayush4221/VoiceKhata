FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY web ./web
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 DB_PATH=/data/khata.sqlite
COPY package*.json ./
COPY server ./server
COPY scripts ./scripts
COPY --from=build /app/dist ./dist
HEALTHCHECK --interval=10s --timeout=5s CMD node -e "fetch('http://127.0.0.1:4173/health').then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>process.exitCode=1)"
RUN mkdir /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 4173
CMD ["sh", "-c", "node scripts/migrate.ts && exec node server/index.ts"]
