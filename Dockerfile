FROM node:24-slim

WORKDIR /app

ENV TZ=Asia/Kolkata

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .
RUN npm run build

ENV NODE_ENV=production

RUN mkdir -p /app/data/uploads/invoices

EXPOSE 3001

CMD ["npm", "start"]
