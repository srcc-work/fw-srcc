# Use the official lightweight Bun image
FROM oven/bun:1.1-alpine

WORKDIR /app

# Copy dependency manifests
COPY package.json bun.lock ./

# Install project dependencies
RUN bun install

# Copy the shared directory and all service codebases
COPY . .

# Build argument to specify which microservice directory to launch
ARG SERVICE_DIR
ENV SERVICE_DIR=${SERVICE_DIR}

# Launch the microservice dynamically
CMD ["sh", "-c", "bun run ${SERVICE_DIR}/src/index.ts"]
