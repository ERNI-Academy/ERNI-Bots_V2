# The game's frontend (Next.js) as a container image: a self-contained server
# (standalone output, switched on by NEXT_OUTPUT) on port 8080.
FROM node:22.23.5-alpine3.24 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
RUN npm run build

FROM node:22.23.5-alpine3.24
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# The node user, by number so Kubernetes can check it isn't root.
USER 1000
EXPOSE 8080
CMD ["node", "server.js"]
