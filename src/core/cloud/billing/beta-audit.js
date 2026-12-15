import { reconcileBillingIdentity } from './reconciliation-core.js';

/** @typedef {Record<string, any>} Row */

/**
 * Compare settled provider payments against the matching purchase and
 * identity projections. Only identifiers and reason codes enter the digest.
 * @param {Row[]} charges Successful Dadeto charges.
 * @param {Row[]} purchases Stored purchases.
 * @param {Row[]} identities Ledger, lot and balance snapshots.
 * @returns {{problems:string[],grossCents:number}} Audit result.
 */
export function compareBetaPayments(charges, purchases, identities) {
  const problems = [];
  const paid = new Map();
  let grossCents = 0;
  for (const charge of charges) {
    const id = charge.metadata.purchase_id;
    if (paid.has(id)) problems.push(`duplicate:${id}`);
    paid.set(id, charge);
    grossCents += charge.amount;
  }
  for (const purchase of purchases) {
    const id = purchase.purchaseId;
    const charge = paid.get(id);
    if (!charge) {
      if (purchase.paidAt) problems.push(`missing-payment:${id}`);
      continue;
    }
    paid.delete(id);
    if (
      charge.currency !== 'usd' ||
      charge.amount !==
        (purchase.checkoutSessionId
          ? purchase.checkoutGross
          : purchase.amountUsdMinor) ||
      charge.amount_refunded !== purchase.refundedUsdMinor ||
      charge.payment_intent !== purchase.stripePaymentIntentId ||
      charge.metadata.api_key_uuid !== purchase.apiKeyUuid ||
      charge.metadata.credit_amount !== String(purchase.creditsIssued) ||
      !purchase.paidAt
    )
      problems.push(`payment:${id}`);
  }
  for (const id of paid.keys()) problems.push(`missing-purchase:${id}`);
  for (const identity of identities) {
    const { discrepancies } = reconcileBillingIdentity(identity);
    for (const issue of discrepancies)
      problems.push(`${issue.code}:${identity.id}`);
    for (const purchase of purchases) {
      if (purchase.apiKeyUuid !== identity.id || !purchase.paidAt) continue;
      const issued = identity.ledgerEvents.filter(
        (/** @type {Row} */ event) =>
          event.purchaseId === purchase.purchaseId &&
          event.type === 'credits_issued'
      );
      if (issued.length !== 1 || issued[0].amount !== purchase.creditsIssued)
        problems.push(`issuance:${purchase.purchaseId}`);
    }
  }
  return { problems: problems.sort(), grossCents };
}

/**
 * Require the same discrepancy on two scans separated by at least 15 minutes.
 * Never clear an operator or incident stop on a clean scan.
 * @param {Row} previous Prior summary.
 * @param {string[]} hashes Current discrepancy fingerprints.
 * @param {number} now UTC milliseconds.
 * @returns {{firstSeen:Record<string,number>,confirmed:boolean}} Incident state.
 */
export function auditIncident(previous, hashes, now) {
  const firstSeen = Object.fromEntries(
    hashes.map(hash => [hash, previous.firstSeen?.[hash] ?? now])
  );
  const confirmed = Object.values(firstSeen).some(
    since => now - since >= 900000
  );
  return { firstSeen, confirmed };
}
