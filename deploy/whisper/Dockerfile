FROM debian:bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl cmake g++ make && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN curl --fail --silent --show-error --location --retry 3 \
    https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/refs/tags/v1.9.6 \
    --output /tmp/whisper.tar.gz \
    && tar -xzf /tmp/whisper.tar.gz --strip-components=1 \
    && cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
      -DGGML_NATIVE=OFF -DWHISPER_BUILD_TESTS=OFF \
    && cmake --build build --config Release --target whisper-server --parallel 3

FROM debian:bookworm-slim AS model
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /models
RUN curl --fail --silent --show-error --location --retry 3 \
    https://huggingface.co/ggerganov/whisper.cpp/resolve/c521a4b02f422512d734391fdf08bb08c0862f68/ggml-small-q5_1.bin \
    --output small-q5_1.bin \
    && echo 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb  small-q5_1.bin' | sha256sum -c -

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends curl ffmpeg libgomp1 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /src/build/bin/whisper-server /usr/local/bin/whisper-server
COPY --from=model /models/small-q5_1.bin /models/small-q5_1.bin
COPY --from=build /src/LICENSE /usr/share/doc/whisper.cpp/LICENSE
USER 65534:65534
ENTRYPOINT ["whisper-server"]
CMD ["--host", "0.0.0.0", "--port", "8080", "--model", "/models/small-q5_1.bin", "--convert", "--tmp-dir", "/tmp", "--no-gpu", "--no-timestamps", "--suppress-nst"]
