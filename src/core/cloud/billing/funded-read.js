import { bindDendriteWriteFunding } from './dendrite-usage-funding.js';
import { createSubmissionAttempt } from './submission-attempt.js';

/** @typedef {Record<string, any>} Store */
/** @typedef {{status: number, body: any}} Result */
/** @typedef {(uid: string, key: unknown, read: () => Promise<Result>) => Promise<Result>} FundedRead */
/** @typedef {{hashUsageRequest: (value: string) => string, randomUUID: () => string, readSnapshot: (day: string) => Promise<any>, readAccount: (uid: string) => Promise<Parameters<typeof import('./dendrite-usage-funding.js').createPricedUsageAttempt>[3]>}} Readers */

/**
 * Bind a read to a verified account and one immutable response digest.
 * @param {Store} db Firestore database.
 * @param {string} operationId Catalog intent.
 * @param {Readers} deps Price, identity and account adapters.
 * @returns {FundedRead} Funded read.
 */
export function createFundedRead(db, operationId, deps) {
  const { funding, readQuote, price } = bindDendriteWriteFunding(
    db,
    operationId,
    deps
  );
  const receipts = db.collection('dendrite-read-receipts');
  const conflict = Object.freeze({
    status: 409,
    body: 'idempotency_key_conflict',
  });

  /**
   * @param {string} id Scoped retry key.
   * @param {string} uid Verified user.
   * @returns {Promise<Store>} Pinned funding decision.
   */
  async function reserve(id, uid) {
    const prior = await funding.readAttempt(id);
    if (prior) return prior;
    const quote = await readQuote();
    if (!quote.decision) return { status: 'unpriced' };
    if (quote.decision.mode === 'free') return { status: 'free' };
    return funding.reserve(id, await price(quote, uid), () => {});
  }

  return async (uid, key, read) => {
    const identity = createSubmissionAttempt(deps, key, {}, [operationId, uid]);
    if (!identity) return { status: 400, body: 'idempotency_key_required' };
    const { id } = identity;
    const attempt = await reserve(id, uid);
    switch (attempt.status) {
      case 'free':
        return read();
      case 'unpriced':
        return { status: 503, body: 'pricing_unavailable' };
      case 'insufficient':
        return { status: 402, body: 'insufficient_funds' };
      case 'released':
        return conflict;
    }

    let result;
    try {
      result = await read();
    } catch (error) {
      await funding.resolve(id, 'released');
      throw error;
    }
    if (result.status !== 200) {
      await funding.resolve(id, 'released');
      return result;
    }
    const digest = deps.hashUsageRequest(JSON.stringify(result.body));
    const receipt = receipts.doc(id);
    const resolved = await funding.resolve(id, 'settled', tx => {
      tx.set(receipt, { digest });
    });
    if (resolved?.status !== 'settled') return conflict;
    return (await receipt.get()).data()?.digest === digest ? result : conflict;
  };
}
