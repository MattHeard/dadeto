import * as usageFunding from '../billing/dendrite-usage-funding.js';
import { submissionFundingRejected as reject } from '../billing/submission-funding-errors.js';

/** @typedef {import('../../../../types/allow-effects').AllowEffects} AllowEffects */
/** @typedef {Record<string, any>} Store */
/** @typedef {import('./report-for-moderation-core.js').ModerationReportRecord} Report */
/** @typedef {{readUid: () => Promise<string|null>, readAccount: (uid: string|null) => Promise<Parameters<typeof usageFunding.createPricedUsageAttempt>[3]>, readSnapshot: (day: string) => Promise<any>, hash: (input: unknown[]) => string}} FundingDependencies */

const operationId = 'report-story-variant';

/**
 * Resolve an already committed report before fetching a fresh price.
 * @param {ReturnType<typeof usageFunding.createDendriteUsageFunding>} funding Funding service.
 * @param {string} id Report identity.
 * @returns {Promise<void>}
 */
async function replayReport(funding, id) {
  const previous = await funding.readAttempt(id);
  if (previous?.status === 'insufficient') throw reject('insufficient_funds');
  if (previous?.status === 'reserved') await funding.resolve(id, 'settled');
  throw reject('report_exists');
}

/**
 * Apply the current daily report quote and stage the report with its debit.
 * @param {Store} db Firestore database.
 * @param {FundingDependencies} deps Pricing and account dependencies.
 * @returns {(permission: AllowEffects, report: Report) => Promise<void>} Funded report writer.
 */
export function createFundedReportWriter(db, deps) {
  const reports = db.collection('moderationReports');
  const funding = usageFunding.createDendriteUsageFunding(db);
  const readQuote = () =>
    usageFunding.readUsageQuote(deps.readSnapshot, operationId);
  return async (permission, report) => {
    void permission;
    const uid = await deps.readUid();
    const id = deps.hash([
      operationId,
      uid ? 'authenticated' : 'anonymous',
      uid ?? report.reporterIdentity,
      report.variant,
    ]);
    const reference = reports.doc(id);
    if ((await funding.readAttempt(id)) || (await reference.get()).exists)
      await replayReport(funding, id);

    const reporterIdentity = uid ?? report.reporterIdentity;
    const legacy = await reports
      .where('reporterIdentity', '==', reporterIdentity)
      .where('variant', '==', report.variant)
      .limit(1)
      .get();
    if (!legacy.empty) await replayReport(funding, id);

    const quote = await readQuote();
    if (!quote.decision) throw reject('pricing_unavailable');
    const data = {
      ...report,
      reporterIdentity,
    };
    try {
      if (quote.decision.mode === 'free') {
        await reference.create(data);
        return;
      }

      const priced = usageFunding.createPricedUsageAttempt(
        quote.day,
        operationId,
        quote.decision.quote,
        await deps.readAccount(uid)
      );
      const attempt = await usageFunding.commitFundedUsage(
        funding,
        id,
        priced,
        tx => tx.create(reference, data)
      );
      if (attempt.status === 'insufficient') throw reject('insufficient_funds');
    } catch (error) {
      if (/** @type {{code?: number}} */ (error)?.code !== 6) throw error;
      await replayReport(funding, id);
    }
  };
}
