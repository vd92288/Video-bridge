FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server.js usgs-original.js commons-original.js ./
COPY public ./public
EXPOSE 3000
CMD ["npm", "start"]
