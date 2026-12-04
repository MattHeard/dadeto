FROM docker.io/library/node:24-bookworm-slim AS node
FROM gcr.io/google.com/cloudsdktool/google-cloud-cli:stable

COPY --from=node /usr/local/bin/node /usr/local/bin/node
RUN apt-get update \
    && apt-get install -y --no-install-recommends jq \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
COPY docs/billing-intent-catalog.json docs/
COPY src/core/browser/cost-registry-core.js src/core/browser/
COPY scripts/prepare-dendrite-reconciled-price-input.js scripts/publish-dendrite-shadow-prices.js scripts/publish-dendrite-shadow-day.sh scripts/
ENV CLOUDSDK_CONFIG=/tmp/gcloud
USER 65532:65532
ENTRYPOINT ["/bin/bash", "/app/scripts/publish-dendrite-shadow-day.sh"]
