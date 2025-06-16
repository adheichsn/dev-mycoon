# Use official Node.js base image
FROM node:22-alpine

# Set working directory
WORKDIR /app

# Copy package files and install all dependencies (including dev)
COPY package*.json ./
RUN npm install

# Copy the rest of the application code
COPY . .

# # Run DB initialization (if required before build)
# RUN npm run init-db

# Build the application
RUN npm run build

# Expose app port (default for Next.js or many web apps)
EXPOSE 3000

# Start the application
CMD ["sh", "-c", "npm run init-db && npm start"]