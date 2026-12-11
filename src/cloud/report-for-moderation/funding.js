import { createHash } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { resolveAuthorIdFromHeader } from '../../core/cloud/auth-helpers.js';
import { submissionFundingRejected } from '../../core/cloud/billing/submission-funding-errors.js';
import { createFundedReportWriter } from '../../core/cloud/report-for-moderation/funded-report.js';
import { readDailySnapshot } from '../submit-new-page/daily-funding-price.js';
import { readMarketingAccount } from '../submit-new-page/marketing-account.js';

export function bindFundedReportWriter(db, request, environment) {
  if (environment.DENDRITE_REPORT_CHARGING_ENABLED !== 'true') return undefined;
  return createFundedReportWriter(db, {
    readUid: async () => {
      const header = request.get?.('Authorization') ?? request.headers?.authorization;
      const uid = await resolveAuthorIdFromHeader(header, token => getAuth().verifyIdToken(token));
      if (header && !uid) throw submissionFundingRejected('invalid_authorization');
      return uid;
    },
    readAccount: uid => readMarketingAccount(db, uid, environment.STRIPE_MARKETING_READ_KEY),
    readSnapshot: day => readDailySnapshot(environment, day),
    hash: value => createHash('sha256').update(JSON.stringify(value)).digest('hex'),
  });
}
