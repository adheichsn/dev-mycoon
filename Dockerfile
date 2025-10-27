# ===============================
# 1. Build Stage
# ===============================
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci

# Copy the rest of the code
COPY . .

# Build Next.js app
RUN npm run build

# ===============================
# 2. Production Stage
# ===============================
FROM node:22-alpine AS runner

WORKDIR /app

# Copy only the necessary build artifacts from builder
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Copy other necessary files
COPY script/init-db.js script/init-db.js
copy lib ./lib

# Install only production dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Environment variables
ENV NODE_ENV=production
EXPOSE 3000

# Optional: DB init before start
CMD ["sh", "-c", "npm run init-db && node server.js"]