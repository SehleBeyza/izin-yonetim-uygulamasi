# Stage 1: Build
FROM node:24-alpine AS build
WORKDIR /app

# Layer caching icin once lockfile ve package.json kopyala
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_API_URL=http://localhost:5251
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

# Stage 2: Nginx ile static sunum
FROM nginx:1.27-alpine AS final

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
