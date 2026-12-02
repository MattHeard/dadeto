# Billing Cost Calculator

## What this toy does

Open the [Billing Cost Calculator](/billing-cost-calculator/). Paste one
pricing input JSON object and click **Calculate** to get one registry entry
as JSON.

## Input

The valuation date identifies the USD basis of the calculation. Rates
contain decimal strings per meter and quantities use the unit of that meter.
Path weights must total 10,000 basis points.

### Schema

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "required": ["operationId", "valuationDate", "rates", "paths", "markupBps"],
  "properties": {
    "operationId": { "type": "string" },
    "valuationDate": { "type": "string", "format": "date" },
    "sourceCommit": { "type": "string" },
    "rates": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "required": ["unitCostUsd"],
        "properties": { "unitCostUsd": { "type": "string", "pattern": "^[0-9]+([.][0-9]{1,18})?$" } }
      }
    },
    "paths": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "required": ["pathId", "weightBps", "usage"],
        "properties": {
          "pathId": { "type": "string" },
          "weightBps": { "type": "integer", "minimum": 0, "maximum": 10000 },
          "usage": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["meter", "quantity"],
              "properties": {
                "meter": { "type": "string" },
                "quantity": { "type": "integer", "minimum": 0 }
              }
            }
          }
        }
      }
    },
    "markupBps": { "type": "integer", "minimum": 0 },
    "allocatedOverheadUsd": { "type": ["string", "null"] }
  }
}
```

### Example

```json
{
  "operationId": "example-read",
  "valuationDate": "2026-12-02",
  "rates": { "read": { "unitCostUsd": "0.0000003" } },
  "paths": [
    { "pathId": "one-read", "weightBps": 10000, "usage": [{ "meter": "read", "quantity": 1 }] }
  ],
  "markupBps": 10000
}
```

## Output

The output retains the rates and usage. It includes each path's cost, the
blended cost, and the final candidate price.

### Example

```json
{
  "operationId": "example-read",
  "valuationDate": "2026-12-02",
  "currency": "USD",
  "rates": { "read": { "unitCostUsd": "0.0000003" } },
  "paths": [
    { "pathId": "one-read", "weightBps": 10000, "usage": [{ "meter": "read", "quantity": 1 }], "directCostUsd": "0.0000003" }
  ],
  "blendedDirectCostUsd": "0.0000003",
  "allocatedOverheadUsd": null,
  "markupBps": 10000,
  "priceBeforeRoundingUsd": "0.0000006",
  "candidatePriceCredits": 1
}
```

## Behavior

The calculator adds allocated overhead to the weighted direct cost, applies
markup, then rounds up once to a whole credit. One US dollar corresponds to
one million credits. Invalid input clears the output and displays an error.
