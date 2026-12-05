FROM node:20-alpine
RUN apk add --no-cache openssl
WORKDIR /app
# Install ALL deps (incl. typescript, needed by next build). Do NOT set NODE_ENV before npm i.
COPY package.json package-lock.json* ./
COPY prisma ./prisma
RUN npm i
COPY . .
RUN npx prisma generate && npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]
