#!/usr/bin/env bash
set -euo pipefail

environment=${1:?Ephemeral test environment is required}
project=${2:?Google Cloud project is required}
[[ $environment =~ ^t-[0-9a-f]{8}$ && $project =~ ^[a-z0-9-]+$ ]]

submit_function="$environment-submit-new-story"
description=$(gcloud functions describe "$submit_function" --region europe-west1 --project "$project" --format='json(httpsTrigger.url,environmentVariables.DATABASE_ID)' --quiet)
url=$(jq -er --arg environment "$environment" 'select(.environmentVariables.DATABASE_ID == $environment) | .httpsTrigger.url | select(startswith("https://"))' <<< "$description")

headers=$(mktemp)
trap 'rm -f "$headers"' EXIT
body='{"submissionKey":"328e008f-bcbc-458a-a913-b3a565a3907f","title":"Synthetic shadow telemetry probe","content":"Temporary content for the isolated GCP release test."}'
status=$(curl --silent --show-error --max-time 30 --dump-header "$headers" --output /dev/null --write-out '%{http_code}' -H 'Content-Type: application/json' --data "$body" "$url")
[[ $status == 201 ]] || { echo "Story trace submission returned HTTP $status" >&2; exit 1; }
execution_id=$(awk 'tolower($1) == "function-execution-id:" {gsub(/\r/, "", $2); print $2}' "$headers")
[[ $execution_id =~ ^[a-zA-Z0-9_-]+$ ]]

event_filter='resource.type="cloud_function" AND jsonPayload.event="dendrite.intent.observation" AND jsonPayload.intentId="start-story"'
correlation_id=
for attempt in {1..24}; do
  enqueue=$(gcloud logging read "$event_filter AND resource.labels.function_name=\"$submit_function\" AND labels.execution_id=\"$execution_id\"" --project "$project" --limit=3 --format='json(jsonPayload)' --quiet)
  if correlation_id=$(jq -er 'first(.[] | .jsonPayload | select(.stage == "enqueue" and .writeCompleted == true) | .correlationId | select(type == "string" and test("^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$")))' <<< "$enqueue"); then
    break
  fi
  if (( attempt < 24 )); then sleep 5; fi
done
[[ -n $correlation_id ]]

for attempt in {1..24}; do
  events=$(gcloud logging read "$event_filter AND resource.labels.function_name=~\"^$environment-\" AND jsonPayload.correlationId=\"$correlation_id\"" --project "$project" --limit=20 --format='json(jsonPayload)' --quiet)
  if jq -e '
    any(.[]; .jsonPayload | .stage == "process" and .completed == true and (.confirmedWrites | type == "number" and . >= 5)) and
    any(.[]; .jsonPayload | .stage == "render-contents" and .completed == true and (.queries | type == "number" and . >= 1))
  ' <<< "$events" >/dev/null; then
    printf 'Verified story enqueue, processor writes, and contents reads for execution %s\n' "$execution_id"
    exit 0
  fi
  if (( attempt < 24 )); then sleep 5; fi
done
printf 'Missing correlated story processor or contents observations for execution %s\n' "$execution_id" >&2
exit 1
