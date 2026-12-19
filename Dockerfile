# Production image: docker build -t onestop . && docker run --env-file .env -p 3000:3000 onestop
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
RUN useradd --system --uid 1001 onestop
COPY --from=build --chown=onestop /app ./
USER onestop
EXPOSE 3000
# Run migrations as a separate release step: docker run ... onestop npm run db:migrate
CMD ["npm", "start"]
