# Alienz client image: build with Node, serve with nginx.
# Build context is the repo root (see docker-compose.yml) so that shared/,
# which the client imports, is available.

FROM node:22-alpine AS build

WORKDIR /app
COPY shared ./shared

WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client ./

# Blank means the browser talks to the same origin, which nginx proxies.
ARG VITE_SERVER_URL=""
ENV VITE_SERVER_URL=${VITE_SERVER_URL}
RUN npm run build

FROM nginx:1.30-alpine

# The nginx image fills in ${SERVER_HOST} and ${PORT} from the container
# environment when it starts.
COPY client/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/client/dist /usr/share/nginx/html
