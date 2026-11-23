# syntax=docker/dockerfile:1.7
#
# Cross-compiles on the build machine's own CPU (an M-series Mac builds the
# NAS's x86 image natively, no emulation), and keeps cargo's registry and
# target dir in BuildKit caches so a code change rebuilds only Aorta itself.

FROM --platform=$BUILDPLATFORM rust:1-slim-bookworm AS build
ARG TARGETARCH
WORKDIR /src
RUN set -eux; \
    case "$TARGETARCH" in \
      amd64) T=x86_64-unknown-linux-gnu;  CROSS="gcc-x86-64-linux-gnu libc6-dev-amd64-cross" ;; \
      arm64) T=aarch64-unknown-linux-gnu; CROSS="gcc-aarch64-linux-gnu libc6-dev-arm64-cross" ;; \
      *) echo "unsupported arch $TARGETARCH"; exit 1 ;; \
    esac; \
    echo "$T" > /target; \
    rustup target add "$T"; \
    if [ "$(uname -m)" != "${T%%-*}" ]; then \
      apt-get update && apt-get install -y --no-install-recommends $CROSS && apt-get clean; \
    fi
ENV CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER=x86_64-linux-gnu-gcc \
    CC_x86_64_unknown_linux_gnu=x86_64-linux-gnu-gcc \
    AR_x86_64_unknown_linux_gnu=x86_64-linux-gnu-ar \
    CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER=aarch64-linux-gnu-gcc \
    CC_aarch64_unknown_linux_gnu=aarch64-linux-gnu-gcc \
    AR_aarch64_unknown_linux_gnu=aarch64-linux-gnu-ar \
    CARGO_INCREMENTAL=0
COPY . .
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/src/target,sharing=locked \
    T=$(cat /target) && cargo build --release --locked --target "$T" \
    && cp "target/$T/release/aorta" /aorta

FROM gcr.io/distroless/cc-debian12:nonroot
COPY --from=build /aorta /usr/local/bin/aorta
ENV BIND=0.0.0.0:8080
EXPOSE 8080
USER nonroot
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["/usr/local/bin/aorta", "health"]
ENTRYPOINT ["/usr/local/bin/aorta"]
