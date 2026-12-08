FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY *.js demo-sessions.json supabase-ca.crt ./
USER node
CMD ["node", "index.js"]
