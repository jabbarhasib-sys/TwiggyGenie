FROM node:24-alpine

WORKDIR /app
COPY package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN npm install --workspace apps/api --no-audit --no-fund

COPY packages/shared packages/shared
COPY apps/api apps/api
COPY data data

EXPOSE 4000
CMD ["sh", "-c", "npm run seed --workspace apps/api && npm run dev --workspace apps/api"]
