#!/usr/bin/env bash
set -euo pipefail

observation_date=${1:?Observation date is required}
project=${2:?Google Cloud project is required}
[[ $observation_date =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ && $project =~ ^[a-z0-9-]+$ ]]
[[ $(date -u -d "$observation_date" +%F) == "$observation_date" ]]
next_date=$(date -u -d "$observation_date +1 day" +%F)
[[ $next_date < $(date -u +%F) || $next_date == "$(date -u +%F)" ]]

if [[ -n ${3:-} ]]; then
  receive_cutoff=$3
  [[ $receive_cutoff =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]]
  [[ $(date -u -d "$receive_cutoff" +%FT%TZ) == "$receive_cutoff" ]]
  receive_filter=" AND receiveTimestamp<\"$receive_cutoff\""
fi

script_directory=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
limit=10000
filter="resource.type=\"http_load_balancer\" AND resource.labels.url_map_name=\"prod-dendrite-url-map\" AND (httpRequest.requestMethod=\"GET\" OR httpRequest.cacheLookup=true OR jsonPayload.parentInsertId:*) AND timestamp>=\"${observation_date}T00:00:00Z\" AND timestamp<\"${next_date}T00:00:00Z\"${receive_filter:-}"
filter+=' AND NOT (httpRequest.requestUrl =~ "(?i)^https?://((www|staging)[.])?mattheard[.]net(:[0-9]+)?([/?]|$)")'
projection='json(timestamp,insertId,logName,httpRequest.requestMethod,httpRequest.requestUrl,httpRequest.status,httpRequest.responseSize,httpRequest.cacheLookup,httpRequest.cacheFillBytes,jsonPayload.statusDetails,jsonPayload.parentInsertId,jsonPayload.cacheId)'

summary=$(
  gcloud logging read "$filter" --project "$project" --limit="$limit" --format="$projection" --quiet |
    node "$script_directory/summarize-dendrite-reader-observations.js" "$observation_date"
)
if ! jq -e --argjson limit "$limit" '.inputRows < $limit' <<< "$summary" >/dev/null; then
  printf '%s\n' 'Reader log query reached its row limit. The daily sample may be incomplete.' >&2
  exit 1
fi
printf '%s\n' "$summary"
