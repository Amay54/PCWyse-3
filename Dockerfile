# Build Stage
FROM node:20-alpine AS build

WORKDIR /app

# Copy package descriptors
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source tree and compile assets
COPY . .
RUN npm run build

# Production Stage
FROM nginx:alpine

# Copy built bundles to nginx workspace
COPY --from=build /app/dist /usr/share/nginx/html

# Expose default port
EXPOSE 80

# Run server
CMD ["nginx", "-g", "daemon off;"]
