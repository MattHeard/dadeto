# Dendrite publisher container

The publisher needs Node, jq and the Cloud CLI at runtime. The container
reuses the dated entry point and limits the build context to its tracked
runtime files. The ARM64 Podman build and startup smoke check passed.
Build for Linux AMD64 when deploying the Cloud Run job.
