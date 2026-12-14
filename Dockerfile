FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY lib ./lib
COPY drizzle ./drizzle
COPY public ./public
COPY scripts ./scripts
RUN mkdir -p /var/data && chown -R node:node /var/data /app
USER node
ENV DATA_DIR=/var/data
EXPOSE 10000
CMD ["node","server/main.mjs"]
