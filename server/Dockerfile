FROM node:22-alpine
WORKDIR /app
COPY ws-telemetry-server.js sample-data.csv sample-data.json ./
EXPOSE 8091
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8091/health || exit 1
CMD ["node", "ws-telemetry-server.js"]
