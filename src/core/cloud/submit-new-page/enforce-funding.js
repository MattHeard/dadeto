import { bindSubmissionFunding } from '../billing/enforce-submission-funding.js';

export const enforcePageSubmissionFunding = bindSubmissionFunding(
  'write-story-page',
  'pageFormSubmissions'
);
