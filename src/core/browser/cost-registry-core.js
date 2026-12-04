const SCALE = 18;
const BPS = 10_000n;

/** @typedef {{unitCostUsd: string, [key: string]: unknown}} MeterRate */
/** @typedef {{meter: string, quantity: number, [key: string]: unknown}} MeterUsage */
/** @typedef {{pathId: string, weightBps: number, usage: MeterUsage[]}} CostPath */
/** @typedef {{operationId: string, valuationDate: string, sourceCommit?: string, rates: Record<string, MeterRate>, paths: CostPath[], markupBps: number, allocatedOverheadUsd?: string|null}} CostInput */

/**
 * Parse a nonnegative amount into fixed-point USD units.
 * @param {string} amount Decimal USD input.
 * @returns {bigint} Unrounded fixed-point amount.
 */
function parseUsd(amount) {
  if (typeof amount !== 'string' || !/^\d+(?:\.\d{1,18})?$/.test(amount)) {
    throw new TypeError(
      'Expected a nonnegative decimal USD string with at most 18 fractional digits'
    );
  }
  const [whole, fraction = ''] = amount.split('.');
  return BigInt(whole + fraction.padEnd(SCALE, '0'));
}

/**
 * Serialize fixed-point USD without rounding.
 * @param {bigint} amount Fixed-point amount.
 * @param {number} scale Fractional places.
 * @returns {string} Decimal USD.
 */
function formatUsd(amount, scale) {
  const digits = amount.toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, -scale);
  const fraction = digits.slice(-scale).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

/**
 * Validate a count or basis-point value before converting it to bigint.
 * @param {number} value Numeric input.
 * @returns {bigint} Exact nonnegative integer.
 */
function count(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError('Expected a nonnegative safe integer');
  }
  return BigInt(value);
}

/**
 * Validate the identity of the registry entry.
 * @param {CostInput} input Calculation inputs.
 * @returns {{operationId: string, valuationDate: string, sourceCommit?: string}} Validated identity.
 */
function registryIdentity({ operationId, valuationDate, sourceCommit }) {
  const day = new Date(`${valuationDate}T00:00:00Z`);
  if (
    typeof operationId !== 'string' ||
    !operationId.trim() ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valuationDate) ||
    Number.isNaN(day.getTime()) ||
    day.toISOString().slice(0, 10) !== valuationDate
  ) {
    throw new TypeError(
      'Expected an operation ID and a valid YYYY-MM-DD valuation date'
    );
  }
  return { operationId, valuationDate, sourceCommit };
}

/**
 * Price the usage of every path and accumulate the weighted total.
 * @param {CostInput} input Calculation inputs.
 * @returns {{rates: CostInput['rates'], paths: object[], weightedCost: bigint}} Priced paths.
 */
function pricePaths({ rates, paths }) {
  const pathIds = new Set();
  let totalWeight = 0n;
  let weightedCost = 0n;
  const pricedPaths = paths.map(path => {
    if (
      typeof path.pathId !== 'string' ||
      !path.pathId.trim() ||
      pathIds.has(path.pathId)
    ) {
      throw new TypeError('Expected a unique nonempty ID for each path');
    }
    pathIds.add(path.pathId);
    const weight = count(path.weightBps);
    totalWeight += weight;
    const directCost = path.usage.reduce((total, { meter, quantity }) => {
      if (!Object.hasOwn(rates, meter))
        throw new TypeError(`Missing rate for ${meter}`);
      return total + count(quantity) * parseUsd(rates[meter].unitCostUsd);
    }, 0n);
    weightedCost += directCost * weight;
    return { ...path, directCostUsd: formatUsd(directCost, SCALE) };
  });
  if (totalWeight !== BPS)
    throw new RangeError('Path weights must sum to 10000 basis points');

  return { rates, paths: pricedPaths, weightedCost };
}

/**
 * Calculate one operation's daily cost entry in nominal USD.
 * Meter quantities are integers in the units supplied by each rate.
 * @param {CostInput} input Dated rates, paths, and pricing assumptions.
 * @returns {{operationId: string, valuationDate: string, sourceCommit?: string, currency: string, rates: CostInput["rates"], paths: object[], blendedDirectCostUsd: string, allocatedOverheadUsd: string|null, markupBps: number, priceBeforeRoundingUsd: string, candidatePriceCredits: number}} JSON-safe registry entry.
 */
export function calculateCostRegistryEntry(input) {
  const identity = registryIdentity(input);
  const { rates, paths, weightedCost } = pricePaths(input);
  const { markupBps, allocatedOverheadUsd = null } = input;
  const markup = count(markupBps);
  const overhead =
    allocatedOverheadUsd === null ? 0n : parseUsd(allocatedOverheadUsd);
  // Weighting and markup each add four decimal places, retaining full precision.
  const price = (weightedCost + overhead * BPS) * (BPS + markup);
  const priceScale = SCALE + 8;
  const denominator = 10n ** BigInt(priceScale);
  const credits = (price * 1_000_000n + denominator - 1n) / denominator;
  if (credits > BigInt(Number.MAX_SAFE_INTEGER))
    throw new RangeError('Credit price exceeds safe integer range');

  return {
    ...identity,
    currency: 'USD',
    rates,
    paths,
    blendedDirectCostUsd: formatUsd(weightedCost, SCALE + 4),
    allocatedOverheadUsd,
    markupBps,
    priceBeforeRoundingUsd: formatUsd(price, priceScale),
    candidatePriceCredits: Number(credits),
  };
}
