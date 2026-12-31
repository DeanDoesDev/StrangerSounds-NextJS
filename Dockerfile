FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN BETTER_AUTH_SECRET="$(node -p "require('node:crypto').randomBytes(48).toString('hex')")" BETTER_AUTH_URL=http://localhost:3000 npm run setup && BETTER_AUTH_SECRET="$(node -p "require('node:crypto').randomBytes(48).toString('hex')")" BETTER_AUTH_URL=http://localhost:3000 npm run build && rm -f data/studio.sqlite* && chown -R node:node data .next
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["sh","-c","test -n \"$BETTER_AUTH_SECRET\" && test -n \"$BETTER_AUTH_URL\" && npm run setup && npm start"]
