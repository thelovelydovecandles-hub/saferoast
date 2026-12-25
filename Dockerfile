FROM node:22-alpine
WORKDIR /app
COPY package.json server.mjs index.html manifest.json sw.js ./
COPY icons ./icons
ENV PORT=3456 HOST=0.0.0.0
EXPOSE 3456
CMD ["node", "server.mjs"]
