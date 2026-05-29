# Stage 1: Builder
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install ALL dependencies (faster with ci)
RUN npm ci --legacy-peer-deps

# Copy Prisma schema (for generation cache)
COPY prisma ./prisma

# Generate Prisma Client (Cached if schema doesn't change)
RUN npx prisma generate

# Copy source code
COPY . .

# Build the TypeScript application
RUN npm run build

# Stage 2: Production
FROM node:20-alpine

# Install OpenSSL for Prisma
RUN apk add --no-cache openssl

WORKDIR /app

# Copy package files again
COPY package*.json ./

# Install ONLY production dependencies
RUN npm install --only=production --legacy-peer-deps

# Copy generated Prisma Client from builder
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client

# Copy compiled code from builder stage
COPY --from=builder /app/dist ./dist

# Copy Prisma schema for migrations
COPY prisma ./prisma

# Create uploads directory for bulk upload
RUN mkdir -p uploads

# Expose port
EXPOSE 3000

# Run the application
CMD ["node", "dist/index.js"]