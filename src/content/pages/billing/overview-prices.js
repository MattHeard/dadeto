import { add, amount, number, table } from './overview-table.js';
const labels = {
  'start-story': 'Start a story',
  'write-story-page': 'Write a page',
  'access-author-profile': 'Access your author profile',
  'request-moderation-assignment': 'Request a moderation assignment',
  'open-moderation-review': 'Open a moderation review',
  'submit-moderation-rating': 'Submit a rating',
  'report-story-variant': 'Report a contribution',
  'view-credit-packages': 'View packages and balance',
  'check-credit-purchase': 'Check a purchase',
  'browse-story-index': 'Browse stories',
  'browse-story-alternatives': 'Browse alternatives',
  'read-story-contribution': 'Read a contribution',
  'read-public-author-page': 'Read a public profile',
  'read-dendrite-help': 'Read help',
  'view-dendrite-stats': 'View statistics',
  'open-new-page-form': 'Open the page form',
  'open-new-story-form': 'Open the story form',
};
export function showPrices(root, { prices, day, minimumChargeCredits }) {
  const details = add(root, 'details');
  add(details, 'summary', 'Daily prices · ' + day + ' UTC');
  add(
    details,
    'p',
    'Prices up to ' +
      number(minimumChargeCredits - 1) +
      ' credits are free. Each package view and each purchase check is a separate action.'
  );
  if (!prices.length) {
    details.open = true;
    add(details, 'p', 'Daily prices are unavailable. Try again later.');
    return;
  }
  table(
    details,
    'Action',
    prices.map(({ operationId, credits }) => [
      labels[operationId] ?? operationId,
      credits === 0 ? 'Free' : amount(credits),
    ])
  );
}
