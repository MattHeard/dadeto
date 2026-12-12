import { createHash } from 'node:crypto';
import { auditIncident, compareBetaPayments } from '../../core/cloud/billing/beta-audit.js';
import { readAuditInputs } from './reconciliation-inputs.js';

/** Bind the private scheduled handler to runtime clients.
 * @param {any} db Firestore client.
 * @param {any} stripe Restricted Stripe client.
 */
export function createAuditHandler(db, stripe) {
  return async (_request, response) => {
    try {
      const inputs = await readAuditInputs(db, stripe);
      const { problems, grossCents } = compareBetaPayments(...inputs);
      const hashes = problems.map(problem => createHash('sha256').update(problem).digest('hex'));
      const controls = db.collection('billing-controls');
      const report = controls.doc('audit');
      const stop = controls.doc('suspension');
      const summary = await db.runTransaction(async tx => {
        const last = await tx.get(report);
        const now = last.readTime.toMillis();
        const state = auditIncident(last.data() ?? {}, hashes, now);
        const result = { confirmed: state.confirmed, checkedAt: now, grossCents, discrepancies: problems.length };
        if ((state.confirmed || grossCents >= 100000) && !(await tx.get(stop)).exists) tx.create(stop, result);
        tx.set(report, { ...result, firstSeen: state.firstSeen });
        return result;
      });
      if (summary.confirmed || grossCents >= 100000)
        console.error(JSON.stringify({ severity: 'ERROR', event: 'billing_review_required', ...summary }));
      response.status(200).end();
    } catch {
      console.error(JSON.stringify({ severity: 'ERROR', event: 'billing_audit_failed' }));
      response.status(503).end();
    }
  };
}
