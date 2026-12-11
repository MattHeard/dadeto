const fundingDenial = Symbol('page-funding-denial');
const fundingStatus = new Map([
  ['insufficient_funds', 402],
  ['pricing_unavailable', 503],
  ['idempotency_key_conflict', 409],
  ['report_exists', 409],
  ['invalid_authorization', 401],
]);

/**
 * Signal a funding denial through the submission writer.
 * @param {'insufficient_funds'|'pricing_unavailable'|'idempotency_key_conflict'|'report_exists'|'invalid_authorization'} reason Funding denial.
 * @returns {Error} Tagged denial.
 */
export function submissionFundingRejected(reason) {
  return new Error(reason, { cause: fundingDenial });
}

/**
 * Translate a tagged funding decision into an HTTP response.
 * @param {unknown} error Submission failure.
 * @returns {{status: number, body: {error: string}}} Funding response.
 */
export function submissionFundingDenialOrThrow(error) {
  if (!(error instanceof Error) || error.cause !== fundingDenial) throw error;
  return {
    status: fundingStatus.get(error.message) ?? 503,
    body: { error: error.message },
  };
}
