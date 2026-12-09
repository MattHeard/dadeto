/**
 * @typedef {{meter: string, quantity: number}} MeterUsage
 */

/**
 * Validate the allocation of billed usage to intents.
 * @param {{billingEvidence: string, observationDate: string, billedUsage: MeterUsage[], unallocatedUsage: MeterUsage[], intents: {intentId: string, successfulIntents: number, attemptedIntents?: number, costCoverage?: string, usage: MeterUsage[]}[], valuationDate?: string, sourceCommit?: string, rates?: unknown}} input Billing evidence and allocations.
 * @returns {object} Reconciled estimates and evidence.
 */
export function reconcileDendriteUsage(input) {
  if (
    typeof input.billingEvidence !== 'string' ||
    !input.billingEvidence.trim()
  ) {
    throw new TypeError('Expected a reference to the dated billing evidence');
  }

  /**
   * Index unique meter quantities.
   * @param {MeterUsage[]} usage Usage entries.
   * @returns {Map<string, bigint>} Quantities by meter.
   */
  function quantities(usage) {
    const values = new Map();
    for (const { meter, quantity } of usage) {
      if (
        typeof meter !== 'string' ||
        !meter.trim() ||
        values.has(meter) ||
        !Number.isSafeInteger(quantity) ||
        quantity < 0
      ) {
        throw new TypeError(
          'Expected unique meters and nonnegative integer quantities'
        );
      }
      values.set(meter, BigInt(quantity));
    }
    return values;
  }

  const remaining = quantities(input.billedUsage);
  const allocatedIntents = new Set();

  /**
   * Deduct an allocation from the remaining billed quantities.
   * @param {MeterUsage[]} usage Usage to deduct.
   */
  function subtract(usage) {
    for (const [meter, quantity] of quantities(usage)) {
      const available = remaining.get(meter);
      if (available === undefined || quantity > available) {
        throw new RangeError(`Allocation exceeds billed quantity for ${meter}`);
      }
      remaining.set(meter, available - quantity);
    }
  }

  subtract(input.unallocatedUsage);
  const estimates = input.intents.map(intent => {
    const { intentId, successfulIntents, usage } = intent;
    if (
      typeof intentId !== 'string' ||
      !intentId.trim() ||
      allocatedIntents.has(intentId) ||
      !Number.isSafeInteger(successfulIntents) ||
      successfulIntents <
        (intent.costCoverage === 'all-attempt-direct-costs' ? 0 : 1)
    ) {
      throw new TypeError(
        'Expected unique intent IDs and positive successful-intent counts'
      );
    }
    allocatedIntents.add(intentId);
    subtract(usage);
    return {
      intentId,
      observed: {
        basis: 'reconciled-billing',
        observationDate: input.observationDate,
        billingEvidence: input.billingEvidence,
        successfulIntents,
        attemptedIntents: intent.attemptedIntents,
        costCoverage: intent.costCoverage,
        usage,
      },
    };
  });

  if (
    estimates.length === 0 ||
    [...remaining.values()].some(quantity => quantity !== 0n)
  ) {
    throw new RangeError(
      'Account for all billed quantities as allocated or unallocated'
    );
  }

  return {
    valuationDate: input.valuationDate,
    sourceCommit: input.sourceCommit,
    rates: input.rates,
    estimates,
    reconciliation: {
      observationDate: input.observationDate,
      billingEvidence: input.billingEvidence,
      billedUsage: input.billedUsage,
      unallocatedUsage: input.unallocatedUsage,
    },
  };
}
