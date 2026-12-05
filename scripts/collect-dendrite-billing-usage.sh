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

query=$(cat <<SQL
SELECT
  @usage_day AS usage_date,
  @export_cutoff AS export_cutoff,
  service.id AS service_id,
  sku.id AS sku_id,
  ANY_VALUE(sku.description) AS sku_description,
  resource.global_name AS resource_name,
  location.location AS location,
  usage.pricing_unit AS pricing_unit,
  currency,
  CAST(SUM(CAST(usage.amount_in_pricing_units AS BIGNUMERIC)) AS STRING) AS quantity,
  CAST(SUM(CAST(cost AS BIGNUMERIC)) AS STRING) AS cost_before_credits,
  CAST(SUM(
    CASE
      WHEN currency_conversion_rate > 0 AND NOT IS_INF(currency_conversion_rate)
        THEN CAST(cost AS BIGNUMERIC) / CAST(currency_conversion_rate AS BIGNUMERIC)
      ELSE ERROR('Missing or invalid billing currency conversion rate')
    END
  ) AS STRING) AS cost_usd_before_credits,
  CAST(MIN(currency_conversion_rate) AS STRING) AS minimum_currency_conversion_rate,
  CAST(MAX(currency_conversion_rate) AS STRING) AS maximum_currency_conversion_rate,
  MAX(export_time) AS latest_export_time
FROM \`$table\`
WHERE project.id = @usage_project
  AND usage_start_time >= TIMESTAMP(@usage_day)
  AND usage_start_time < TIMESTAMP(DATE_ADD(@usage_day, INTERVAL 1 DAY))
  AND export_time < @export_cutoff
  AND (@resource_name = '' OR resource.global_name = @resource_name)
  AND cost_type = 'regular'
GROUP BY service_id, sku_id, resource_name, location, pricing_unit, currency
ORDER BY service_id, sku_id, resource_name, location, pricing_unit, currency
SQL
)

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
