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
FROM `__BILLING_TABLE__`
WHERE project.id = @usage_project
  AND usage_start_time >= TIMESTAMP(@usage_day)
  AND usage_start_time < TIMESTAMP(DATE_ADD(@usage_day, INTERVAL 1 DAY))
  AND export_time < @export_cutoff
  AND (@resource_name = '' OR resource.global_name = @resource_name)
  AND cost_type = 'regular'
GROUP BY service_id, sku_id, resource_name, location, pricing_unit, currency
ORDER BY service_id, sku_id, resource_name, location, pricing_unit, currency
