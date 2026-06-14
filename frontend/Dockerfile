FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
# Static video files (not processed by Vite bundler)
COPY public/content.mp4 /usr/share/nginx/html/content.mp4
EXPOSE 80
