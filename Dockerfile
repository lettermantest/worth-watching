FROM node:24-slim
WORKDIR /app
COPY scripts/serve.mjs ./scripts/serve.mjs
COPY docs ./docs
CMD ["node", "scripts/serve.mjs"]
