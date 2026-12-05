#!/usr/bin/env bash
set -euo pipefail

project=${1:?GCP project ID is required}
table=${2:?Detailed billing table is required}
scheduled_at=${3:?Original UTC schedule timestamp is required}
maximum_bytes=${4:-5368709120}

if [[ ! $scheduled_at =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]] ||
   [[ $(date -u -d "$scheduled_at" +%FT%TZ 2>/dev/null) != "$scheduled_at" ]]; then
  printf '%s\n' 'Expected a valid original UTC schedule timestamp.' >&2
  exit 1
fi

schedule_day=${scheduled_at%%T*}
usage_day=$(date -u -d "$schedule_day -2 days" +%F)
valuation_date=$(date -u -d "$schedule_day +1 day" +%F)
script_directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source_digest=$(sha256sum "$script_directory/capture-dendrite-scheduled-billing-evidence.sh" | cut -d ' ' -f1)

bash "$script_directory/capture-dendrite-reader-billing-evidence.sh" \
  "$project" "$table" "$usage_day" "$scheduled_at" "$maximum_bytes" |
  jq --arg valuationDate "$valuation_date" --arg digest "$source_digest" \
    '. + {valuationDate:$valuationDate, minimumExportAgeHours:24,
      scheduleSourceSha256:$digest}'
