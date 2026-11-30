FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY apps/manager ./apps/manager
COPY apps/dashboard ./apps/dashboard
COPY apps/demo ./apps/demo
COPY ["security knight icon.png", "./"]
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV HOST=0.0.0.0 PORT=4000
EXPOSE 4000
CMD ["node", "apps/manager/src/server.js"]
