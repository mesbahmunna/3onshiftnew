FROM node:22-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY tsconfig.json ./
COPY src ./src
RUN npm install typescript @types/node @types/ws --no-save && npm run build
ENV NODE_ENV=production
EXPOSE 5060/udp 5060/tcp 5061/tcp
CMD ["node", "dist/index.js"]
