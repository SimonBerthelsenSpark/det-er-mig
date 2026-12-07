# Cloud Run image for Det Er Mig API
FROM node:22-slim AS build
WORKDIR /app
COPY shared ./shared
COPY functions/package*.json ./functions/
RUN cd functions && npm ci
COPY functions ./functions
RUN cd functions && npm run build && npm prune --omit=dev

FROM gcr.io/distroless/nodejs22-debian12
WORKDIR /app/functions
COPY --from=build /app/functions/node_modules ./node_modules
COPY --from=build /app/functions/dist ./dist
COPY --from=build /app/functions/package.json ./package.json
ENV NODE_ENV=production
USER nonroot
CMD ["dist/functions/src/server.js"]
