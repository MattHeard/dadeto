export function reconcileDendriteUsage(input) {
  const {
    valuationDate,
    sourceCommit,
    rates,
    observationDate,
    billingEvidence,
    billedUsage,
    unallocatedUsage,
    intents,
  } = input;

  if (typeof billingEvidence !== 'string' || !billingEvidence.trim()) {
    throw new TypeError('Expected a reference to the dated billing evidence');
  }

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

  const remaining = quantities(billedUsage);
  const allocatedIntents = new Set();

  function subtract(usage) {
    for (const [meter, quantity] of quantities(usage)) {
      const available = remaining.get(meter);
      if (available === undefined || quantity > available) {
        throw new RangeError(`Allocation exceeds billed quantity for ${meter}`);
      }
      remaining.set(meter, available - quantity);
    }
  }

  subtract(unallocatedUsage);
  const estimates = intents.map(({ intentId, successfulIntents, usage }) => {
    if (
      typeof intentId !== 'string' ||
      !intentId.trim() ||
      allocatedIntents.has(intentId) ||
      !Number.isSafeInteger(successfulIntents) ||
      successfulIntents < 1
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
        observationDate,
        billingEvidence,
        successfulIntents,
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
    valuationDate,
    sourceCommit,
    rates,
    estimates,
    reconciliation: {
      observationDate,
      billingEvidence,
      billedUsage,
      unallocatedUsage,
    },
  };
}
