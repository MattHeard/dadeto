import * as usageFunding from '../billing/dendrite-usage-funding.js';
import { createSubmissionAttempt } from '../billing/submission-attempt.js';

/** @typedef {Record<string, any>} Store */
/** @typedef {import('../../../../types/native-http').NativeHttpRequest} Request */
/** @typedef {{readSnapshot: (day: string) => Promise<any>, readAccount: (uid: string) => Promise<Parameters<typeof usageFunding.createPricedUsageAttempt>[3]>, hashUsageRequest: (value: string) => string, randomUUID: () => string}} FundingDependencies */
const operationId = 'request-moderation-assignment';

/**
 * Fund moderator assignment before selecting a candidate, and publish the
 * selected assignment in the same transaction that settles the debit.
 * @param {Store} db Firestore database.
 * @param {FundingDependencies} deps Quote and account lookup.
 * @param {(uid: string) => Promise<object>} select Read-only candidate selection.
 * @returns {(uid: string, request: Request) => Promise<void>} Funded assignment.
 */
export function createFundedAssignment(db, deps, select) {
  const funding = usageFunding.createDendriteUsageFunding(db);
  const receipts = db.collection('dendrite-free-assignment-attempts');
  const reserve = createAssignmentReservation(funding, deps);
  return async (uid, request) => {
    const key = /** @type {Store|undefined} */ (request.body)?.submissionKey;
    const identity = createSubmissionAttempt(deps, key, { uid }, [
      operationId,
      uid,
    ]);
    if (!identity) throw { status: 400, body: 'idempotency_key_required' };
    const receipt = receipts.doc(identity.id);
    if ((await receipt.get()).exists) return;
    const attempt = await reserve(identity.id, uid);
    if (attempt.status === 'settled') return;
    if (attempt.status === 'released')
      throw { status: 409, body: 'assignment_failed' };
    if (attempt.status === 'insufficient')
      throw { status: 402, body: 'insufficient_funds' };

    const moderator = db.collection('moderators').doc(uid);
    let assignment;
    try {
      assignment = await select(uid);
    } catch (error) {
      if (attempt.status === 'reserved') {
        const terminal = await funding.resolve(identity.id, 'released');
        if (terminal?.status === 'settled') return;
      }
      throw error;
    }
    const write = (/** @type {Store} */ transaction) => {
      transaction.set(moderator, assignment, { merge: true });
    };
    if (attempt.status === 'free') {
      await db.runTransaction(async (/** @type {Store} */ transaction) => {
        if ((await transaction.get(receipt)).exists) return;
        write(transaction);
        transaction.create(receipt, { snapshotId: attempt.snapshotId });
      });
      return;
    }
    const result = await funding.resolve(identity.id, 'settled', write);
    if (result?.status !== 'settled')
      throw { status: 409, body: 'assignment_failed' };
  };
}

/**
 * Read a previous reservation or use the current published assignment quote.
 * @param {ReturnType<typeof usageFunding.createDendriteUsageFunding>} funding Funding service.
 * @param {FundingDependencies} deps Quote and trusted account readers.
 * @returns {(id: string, uid: string) => Promise<Store>} Reservation decision.
 */
function createAssignmentReservation(funding, deps) {
  const readQuote = () =>
    usageFunding.readUsageQuote(deps.readSnapshot, operationId);
  return async (id, uid) => {
    const previous = await funding.readAttempt(id);
    if (previous) return previous;
    const quote = await readQuote();
    if (!quote.decision) throw { status: 503, body: 'pricing_unavailable' };
    if (quote.decision.mode === 'free') {
      return { status: 'free', snapshotId: quote.decision.snapshotId };
    }
    const account = await deps.readAccount(uid);
    return funding.reserve(
      id,
      usageFunding.createPricedUsageAttempt(
        quote.day,
        operationId,
        quote.decision.quote,
        account
      ),
      () => {}
    );
  };
}
