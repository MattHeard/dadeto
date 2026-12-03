#!/usr/bin/env bash
set -euo pipefail

project=${1:?Google Cloud project is required}
created_at=${2:?Original run creation timestamp is required}
[[ $project =~ ^[a-z0-9-]+$ && $created_at =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]]
valuation_date=$(date -u -d "${created_at%%T*} +1 day" +%F)
script_directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
history="gs://$project-dendrite-shadow-prices"
input_file=$(mktemp)
trap 'rm -f "$input_file"' EXIT

gcloud storage cp --quiet "$history/inputs/$valuation_date.json" "$input_file"
jq -e --arg day "$valuation_date" '
  .valuationDate == $day and
  (.reconciliation | type == "object") and
  (.reconciliation as $evidence |
   .estimates | length > 0 and all(.[];
     .observed.basis == "reconciled-billing" and
     .observed.billingEvidence == $evidence.billingEvidence and
     .observed.observationDate == $evidence.observationDate and
     (has("paths") | not)))
' "$input_file" > /dev/null

jq '{
  valuationDate, sourceCommit, rates,
  intents: [.estimates[] | {intentId, successfulIntents: .observed.successfulIntents, usage: .observed.usage}]
} + .reconciliation' "$input_file" |
  node "$script_directory/prepare-dendrite-reconciled-price-input.js" > /dev/null

node "$script_directory/publish-dendrite-shadow-prices.js" "$history/prices" < "$input_file" > /dev/null
