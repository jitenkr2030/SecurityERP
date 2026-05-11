# =================================================================
# Security ERP — Production Dockerfile
# =================================================================

FROM node:18-alpine

LABEL maintainer="Security ERP Team"
LABEL version="1.0.0"
LABEL description="Security ERP — Enterprise Security Guard Management"

# Set working directory
WORKDIR /app

# Install dependencies first (cache layer)
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Copy application files
COPY . .

# Create necessary directories
RUN mkdir -p db public/uploads/guards public/uploads/incidents public/uploads/visitors public/uploads/temp public/fonts logs

# Set permissions
RUN chown -R node:node /app

# Switch to non-root user
USER node

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/ || exit 1

# Start application
CMD ["node", "index.js"]
