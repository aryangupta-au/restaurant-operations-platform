# API image. The demo API has zero runtime dependencies, so this is just
# Node plus the source. Not built/executed in the portfolio environment —
# see README honest limits.
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY src ./src
EXPOSE 3000
USER node
CMD ["node", "src/server.js"]
