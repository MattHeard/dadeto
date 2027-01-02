import { add, amount, showPools } from './overview-table.js';
import { showPrices } from './overview-prices.js';
export function showOverview(root, summary, signedIn) {
  root.replaceChildren();
  if (!summary) {
    add(root, 'p', 'Balance and daily prices are currently unavailable.');
    return;
  }
  const { credit, enabled, pools } = summary;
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
      ? 'Per-use charging is on. With a positive balance, you use the positive-balance pool first, then your own credits. The signed-in and guest pools cover any remaining cost.'
      : 'Per-use charging is off. The listed prices are for reference.'
  );
  showPools(root, pools);
  showPrices(root, summary);
}

export function billingError(status, code) {
  if (status === 503 && code === 'pricing_unavailable')
    return 'Daily prices are unavailable. Try again later to view your balance or buy credits.';
  if (status === 402)
    return 'Insufficient credits. Eligible shared funds cannot cover this action. Try again after midnight UTC.';
  if (status === 401) return 'Your session expired. Sign in again.';
  return 'Billing information is temporarily unavailable.';
}
