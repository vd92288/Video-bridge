FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server.js usgs-original.js commons-original.js social-creator-source.js pilot-source.js pilot-master.js ./
COPY public ./public
EXPOSE 3000
CMD ["npm", "start"]
