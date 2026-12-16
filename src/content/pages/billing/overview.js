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

const number = value => value.toLocaleString('en-US');
const amount = value =>
  Number.isSafeInteger(value) ? number(value) : 'Unavailable';

function add(parent, tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

function table(parent, title, rows) {
  const table = add(parent, 'table');
  const head = add(add(table, 'thead'), 'tr');
  add(head, 'th', title);
  add(head, 'th', 'Credits');
  const body = add(table, 'tbody');
  for (const [label, value] of rows) {
    const row = add(body, 'tr');
    add(row, 'td', label);
    add(row, 'td', value);
  }
}

export function showOverview(root, summary, signedIn) {
  root.replaceChildren();
  if (!summary) {
    add(root, 'p', 'Balance and daily prices are currently unavailable.');
    return;
  }
  const { credit, enabled, prices, pools, day, minimumChargeCredits } = summary;
  const card = add(root, 'div');
  card.className = 'balance-card';
  add(card, 'small', 'Your credit balance');
  add(
    card,
    'strong',
    signedIn ? amount(credit) : 'Sign in to see your balance'
  );
  if (signedIn && credit === null)
    add(
      card,
      'p',
      'No balance is available for this account. Check that you used the Google account linked to your credits.'
    );
  add(
    card,
    'p',
    enabled
      ? 'Per-use charging is on. We use paid credits first, then eligible shared credits.'
      : 'Per-use charging is off. The listed prices are for reference.'
  );
  if (pools) {
    const funding = add(root, 'details');
    add(funding, 'summary', 'Shared credits remaining today');
    add(
      funding,
      'p',
      'These pools are shared across users and reset at midnight UTC. Signed-in users can also use the guest pool. Users with a saved payment method can use all three.'
    );
    table(funding, 'Pool', [
      ['Guest', amount(pools.anonymous)],
      ['Signed in', amount(pools.registered)],
      ['Saved payment method', amount(pools.paymentMethod)],
    ]);
  }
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

export function billingError(status) {
  if (status === 402)
    return 'Insufficient credits. Eligible shared funds cannot cover this action. Try again after midnight UTC.';
  if (status === 401) return 'Your session expired. Sign in again.';
  return 'Billing information is temporarily unavailable.';
}
