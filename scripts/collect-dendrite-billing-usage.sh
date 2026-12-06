#!/usr/bin/env bash
set -euo pipefail

project=${1:?Usage and query project ID is required}
table=${2:?Fully qualified detailed billing export table is required}
usage_day=${3:?UTC usage date is required}
maximum_bytes=${4:-5368709120}
export_cutoff=${5:-$(date -u +%FT%TZ)}
resource_name=${6:-}

if [[ ! $project =~ ^[a-z][a-z0-9-]+$ ||
      ! $table =~ ^[a-z][a-z0-9-]+\.[a-zA-Z0-9_]+\.gcp_billing_export_resource_v1_[a-zA-Z0-9_]+$ ||
      ! $usage_day =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ||
      ! $maximum_bytes =~ ^[1-9][0-9]*$ ||
      ! $export_cutoff =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]] ||
   [[ $(date -u -d "$usage_day" +%F 2>/dev/null) != "$usage_day" ]] ||
   [[ $(date -u -d "$export_cutoff" +%FT%TZ 2>/dev/null) != "$export_cutoff" ]]; then
  printf '%s\n' 'Expected a project ID, detailed export table, valid UTC date, positive query byte cap, and valid UTC export cutoff.' >&2
  exit 1
fi

script_directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
query=$(sed "s/__BILLING_TABLE__/$table/" "$script_directory/../src/cloud/dendrite-shadow-prices/billing-usage.sql")

if output=$(bq --project_id="$project" --format=json query --use_legacy_sql=false \
  --maximum_bytes_billed="$maximum_bytes" --max_rows=10001 \
  --parameter="usage_project:STRING:$project" --parameter="usage_day:DATE:$usage_day" \
  --parameter="export_cutoff:TIMESTAMP:$export_cutoff" \
  --parameter="resource_name:STRING:$resource_name" "$query"); then
  printf '%s\n' "$output" |
  jq -e 'if type == "array" and length > 0 and length <= 10000 then .
    else error("Expected 1 to 10000 billed usage groups") end'
else
  status=$?
  printf '%s\n' "$output" >&2
  exit "$status"
fi
