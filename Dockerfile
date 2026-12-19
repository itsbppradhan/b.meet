FROM registry.access.redhat.com/ubi9/nodejs-22:latest AS deps
WORKDIR /opt/app-root/src
COPY package.json package-lock.json ./
RUN npm ci

FROM registry.access.redhat.com/ubi9/nodejs-22:latest AS builder
WORKDIR /opt/app-root/src
ARG NEXT_PUBLIC_STREAM_API_KEY
ARG NEXT_PUBLIC_STREAM_CALL_TYPE
ARG NEXT_PUBLIC_BASE_URL
ENV NEXT_PUBLIC_STREAM_API_KEY=${NEXT_PUBLIC_STREAM_API_KEY} \
    NEXT_PUBLIC_STREAM_CALL_TYPE=${NEXT_PUBLIC_STREAM_CALL_TYPE} \
    NEXT_PUBLIC_BASE_URL=${NEXT_PUBLIC_BASE_URL}
COPY --from=deps --chown=1001:0 /opt/app-root/src/node_modules ./node_modules
COPY --chown=1001:0 . .
RUN npm run build

FROM registry.access.redhat.com/ubi9/nodejs-22:latest AS runner
WORKDIR /opt/app-root/src
ARG NEXT_PUBLIC_STREAM_API_KEY
ARG NEXT_PUBLIC_STREAM_CALL_TYPE
ARG NEXT_PUBLIC_BASE_URL
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    NEXT_PUBLIC_STREAM_API_KEY=${NEXT_PUBLIC_STREAM_API_KEY} \
    NEXT_PUBLIC_STREAM_CALL_TYPE=${NEXT_PUBLIC_STREAM_CALL_TYPE} \
    NEXT_PUBLIC_BASE_URL=${NEXT_PUBLIC_BASE_URL}
COPY --from=builder --chown=1001:0 /opt/app-root/src/public ./public
COPY --from=builder --chown=1001:0 /opt/app-root/src/.next/standalone ./
COPY --from=builder --chown=1001:0 /opt/app-root/src/.next/static ./.next/static
EXPOSE 3000
USER 1001
CMD ["node", "server.js"]
