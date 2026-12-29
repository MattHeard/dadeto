export const minimumChargeCredits = 8;

/**
 * Decide whether the already rounded candidate price warrants a ledger entry.
 * @param {number|null} credits Rounded published candidate.
 * @returns {{mode:'unpriced',credits:null}|{mode:'free',credits:0}|{mode:'per-use',credits:number}} Shadow charge decision.
 */
export function usageCharge(credits) {
  if (!Number.isSafeInteger(credits)) {
    return { mode: 'unpriced', credits: null };
  }
  const amount = /** @type {number} */ (credits);
  return amount < minimumChargeCredits
    ? { mode: 'free', credits: 0 }
    : { mode: 'per-use', credits: amount };
}
