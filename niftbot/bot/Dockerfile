# Build from the repository root: docker build -f bot/Dockerfile -t studio .
FROM mcr.microsoft.com/playwright:v1.63.0-noble
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-noto-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
RUN cd bot && npm install --omit=dev
VOLUME /app/bot/data
CMD ["node", "bot/index.js"]
