FROM nginx:stable-alpine-slim@sha256:e9eaa7298465eab06d618c51556fdcf3fb5061f9ff40bd28ee898fbd7ee7f900
# Keep the official Nginx binary and configuration; install Alpine security fixes.
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client libcrypto3 libssl3
USER 101:101
