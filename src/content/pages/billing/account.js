import { showOverview, billingError } from './overview.js';

const status = document.querySelector('#status');
const offers = document.querySelector('#offers');

async function load() {
  const { getBillingToken, initGoogleSignIn } = await import(
    '/browser/googleAuth.js'
  );
  const token = await getBillingToken();
  if (!token) {
    status.textContent =
      'Sign in with the Google account you use on Dendrite to view your balance and packages.';
    await initGoogleSignIn({ onSignIn: () => location.reload() });
    return;
  }
  const response = await fetch(
    'https://europe-west1-irien-465710.cloudfunctions.net/prod-billing-packages?overview=1',
    {
      headers: {
        Authorization: 'Bearer ' + token,
        'Idempotency-Key': crypto.randomUUID(),
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!response.ok) {
    status.textContent = billingError(response.status);
    return;
  }
  const result = await response.json();
  status.textContent = '';
  showOverview(
    document.querySelector('.billing-overview'),
    result.summary,
    true
  );
  if (!result.packages.length) {
    offers.textContent = 'Credit purchases are currently unavailable.';
    return;
  }
  for (const offer of result.packages) {
    const row = document.createElement('p');
    row.textContent =
      offer.credits.toLocaleString('en-US') +
      ' credits · US$' +
      (offer.amountUsdMinor / 100).toFixed(2) +
      ' before tax';
    offers.append(row);
  }
  const link = document.createElement('a');
  link.href = 'https://www.dendritestories.co.nz/billing/?beta&from=mattheard';
  link.className = 'buy';
  link.textContent = 'Buy credits on Dendrite';
  offers.append(link);
  const note = document.createElement('p');
  note.textContent =
    'Use the same Google account on both sites. Opening Dendrite loads another package view.';
  offers.append(note);
}

if (!new URLSearchParams(location.search).has('beta')) location.replace('/');
else {
  document.querySelector('main').hidden = false;
  load().catch(() => {
    status.textContent = billingError();
  });
}
