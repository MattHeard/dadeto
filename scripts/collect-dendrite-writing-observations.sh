#!/usr/bin/env bash
set -euo pipefail

observation_date=${1:?Observation date is required}
cutoff=${2:?Observation cutoff is required}
intent=${3:?Writing intent is required}
project=${4:?Google Cloud project is required}
[[ $observation_date =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ &&
  $cutoff =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.000Z$ &&
  $project =~ ^[a-z0-9-]+$ &&
  ( $intent == start-story || $intent == write-story-page ) ]]
[[ $(date -u -d "$observation_date" +%F) == "$observation_date" &&
  $(date -u -d "$cutoff" +%FT%T.000Z) == "$cutoff" ]]
window_end="$(date -u -d "$observation_date +1 day" +%F)T00:00:00.000Z"
[[ ! $cutoff < $window_end &&
  ! $cutoff > $(date -u +%FT%T.000Z) ]]

script_directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
limit=10000
filter="resource.type=\"cloud_function\" AND resource.labels.function_name=~\"^prod-\" AND jsonPayload.event=\"dendrite.intent.observation\" AND jsonPayload.intentId=\"$intent\" AND timestamp>=\"${observation_date}T00:00:00Z\" AND timestamp<\"$cutoff\" AND receiveTimestamp<\"$cutoff\""
projection='json(timestamp,jsonPayload.event,jsonPayload.schemaVersion,jsonPayload.intentId,jsonPayload.stage,jsonPayload.correlationId,jsonPayload.attemptId,jsonPayload.writeCompleted,jsonPayload.completed,jsonPayload.elapsedMs,jsonPayload.attemptedWrites,jsonPayload.confirmedWrites,jsonPayload.pointLookups,jsonPayload.queries,jsonPayload.documentsReturned,jsonPayload.objectsWritten,jsonPayload.htmlBytesWritten,jsonPayload.invalidationsAttempted,jsonPayload.invalidationsAccepted)'

rows=$(gcloud logging read "$filter" --project "$project" --limit="$limit" --format="$projection" --quiet)
if ! jq -e --argjson limit "$limit" 'type == "array" and length < $limit' <<< "$rows" >/dev/null; then
  printf '%s\n' 'Writing log query returned invalid data or reached its row limit.' >&2
  exit 1
fi
node "$script_directory/summarize-dendrite-story-observations.js" "$observation_date" "$cutoff" "$intent" <<< "$rows"
