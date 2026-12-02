#!/usr/bin/env bash
set -euo pipefail

function_name=${1:?Report function name is required}
project=${2:?Google Cloud project is required}
[[ $function_name =~ ^[a-z0-9-]+$ && $project =~ ^[a-z0-9-]+$ ]]

url=$(gcloud functions describe "$function_name" --region europe-west1 --project "$project" --format='value(httpsTrigger.url)' --quiet)
[[ $url == https://* ]]
headers=$(mktemp)
trap 'rm -f "$headers"' EXIT
status=$(curl --silent --show-error --max-time 20 --dump-header "$headers" --output /dev/null --write-out '%{http_code}' "$url")
[[ $status == 405 ]]
execution_id=$(awk 'tolower($1) == "function-execution-id:" {gsub(/\r/, "", $2); print $2}' "$headers")
[[ $execution_id =~ ^[a-zA-Z0-9_-]+$ ]]

filter="resource.type=\"cloud_function\" AND resource.labels.function_name=\"$function_name\" AND labels.execution_id=\"$execution_id\" AND jsonPayload.event=\"dendrite.intent.observation\""
for attempt in {1..18}; do
  observation=$(gcloud logging read "$filter" --project "$project" --limit=5 --format='json(jsonPayload)' --quiet)
  if jq -e 'any(.[]; .jsonPayload | .schemaVersion == 1 and .intentId == "report-story-variant" and .status == 405 and .lookupCompleted == false and .writeCompleted == false and (.attemptId | type == "string"))' <<< "$observation" >/dev/null; then
    printf 'Verified non-mutating report shadow observation for execution %s\n' "$execution_id"
    exit 0
  fi
  if (( attempt < 18 )); then sleep 5; fi
done
printf 'No matching report shadow observation for execution %s\n' "$execution_id" >&2
exit 1
