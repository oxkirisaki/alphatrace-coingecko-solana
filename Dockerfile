FROM node:20-slim

WORKDIR /app

# Install dependencies first for layer caching
COPY package*.json ./
RUN npm install --legacy-peer-deps

# Copy project source and build frontend bundle
COPY . .
RUN npm run build

# Hugging Face Spaces Docker exposes port 7860 by default
ENV PORT=7860
ENV NODE_ENV=production
ENV NODE_OPTIONS="--dns-result-order=ipv4first"

# Ensure writable data directory for non-root HF Spaces user (uid 1000)
RUN chmod -R 777 /app

EXPOSE 7860

CMD ["./node_modules/.bin/tsx", "server.ts"]
