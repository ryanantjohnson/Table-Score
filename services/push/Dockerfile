FROM node:22-bookworm-slim
WORKDIR /app
COPY --chown=node:node server.mjs server.test.mjs ./
USER node
RUN node --test server.test.mjs
ENV PORT=8080 PUSH_ENABLED=false
EXPOSE 8080
CMD ["node", "server.mjs"]
