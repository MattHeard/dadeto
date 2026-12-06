#!/usr/bin/env bash
set -euo pipefail

project=${1:?GCP project ID is required}
table=${2:?Detailed billing table is required}
usage_day=${3:?UTC usage day is required}
cutoff=${4:?UTC billing and logging cutoff is required}
maximum_bytes=${5:-5368709120}

script_directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source_commit=$(git -C "$script_directory" rev-parse HEAD)
source_digests=$(
  cd -- "$script_directory"
  sha256sum capture-dendrite-reader-billing-evidence.sh collect-dendrite-billing-usage.sh \
    collect-dendrite-reader-observations.sh summarize-dendrite-reader-observations.js \
    collect-dendrite-writing-observations.sh summarize-dendrite-story-observations.js \
    ../src/core/cloud/dendrite-shadow-prices/reader-observations.js \
    ../src/core/cloud/dendrite-shadow-prices/observation-date.js \
    ../src/cloud/dendrite-shadow-prices/billing-usage.sql \
    ../src/core/cloud/dendrite-shadow-prices/writing-observations.js
)
umask 077
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT

bash "$script_directory/collect-dendrite-billing-usage.sh" \
  "$project" "$table" "$usage_day" "$maximum_bytes" "$cutoff" > "$scratch/billing.json"
bash "$script_directory/collect-dendrite-reader-observations.sh" \
  "$usage_day" "$project" "$cutoff" > "$scratch/reader.json"

writing_cutoff="${cutoff%Z}.000Z"
for intent in start-story write-story-page; do
  bash "$script_directory/collect-dendrite-writing-observations.sh" \
    "$usage_day" "$writing_cutoff" "$intent" "$project" > "$scratch/$intent.json"
done

jq -n --arg observationDate "$usage_day" --arg cutoff "$cutoff" \
  --arg sourceCommit "$source_commit" --arg sourceDigests "$source_digests" --arg billingTable "$table" \
  --slurpfile billing "$scratch/billing.json" --slurpfile reader "$scratch/reader.json" \
  --slurpfile story "$scratch/start-story.json" --slurpfile page "$scratch/write-story-page.json" \
  '{schemaVersion:1, observationDate:$observationDate, cutoff:$cutoff,
    sourceCommit:$sourceCommit, sourceDigests:($sourceDigests|split("\n")), billingTable:$billingTable,
    billing:$billing[0], reader:$reader[0],
    writing:{"start-story":$story[0],"write-story-page":$page[0]}}'
