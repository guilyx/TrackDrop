FROM node:18-alpine

LABEL maintainer="Soma Gallai"
LABEL maintainer2="Erwin Lejeune <erwin.lejeune15@gmail.com>"

WORKDIR /app

# Install dependencies first so they are cached between source changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 8080

# The `--` passes the flags to Vite instead of npm. Without it Vite binds to
# localhost inside the container and the published port is unreachable.
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "8080"]
