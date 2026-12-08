FROM node:24-slim

WORKDIR /app

ENV NODE_ENV=production
ENV TZ=Asia/Kolkata

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

RUN mkdir -p /app/data/uploads/invoices

EXPOSE 3001

CMD ["npm", "start"]
