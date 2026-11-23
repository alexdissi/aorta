# syntax=docker/dockerfile:1.7
FROM rust:1-slim-bookworm AS build
WORKDIR /src
# Dependencies first, so code edits don't refetch and rebuild every crate.
COPY Cargo.toml Cargo.lock* ./
RUN mkdir src && echo 'fn main(){}' > src/main.rs && cargo build --release; rm -rf src
COPY . .
RUN touch src/main.rs && cargo build --release

FROM gcr.io/distroless/cc-debian12:nonroot
COPY --from=build /src/target/release/aorta /usr/local/bin/aorta
ENV BIND=0.0.0.0:8080
EXPOSE 8080
USER nonroot
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["/usr/local/bin/aorta", "health"]
ENTRYPOINT ["/usr/local/bin/aorta"]
