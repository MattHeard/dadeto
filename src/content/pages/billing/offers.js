export function showOffers(root, status, offers, purchase) {
  root.replaceChildren();
  if (!offers.length) {
    status.textContent = 'Credit purchases are currently unavailable.';
    return;
  }
  for (const offer of offers) {
    const row = document.createElement('p');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'buy';
    button.textContent = 'Buy ' + offer.credits.toLocaleString('en-US') +
      ' credits · US$' + (offer.amountUsdMinor / 100).toFixed(2) + ' before tax';
    button.addEventListener('click', async () => {
      const buttons = root.querySelectorAll('button');
      buttons.forEach(item => { item.disabled = true; });
      status.textContent = 'Opening Stripe Checkout…';
      try {
        await purchase(offer.packageId);
      } catch {
        status.textContent = 'Unable to open checkout. Check your sign-in and try again.';
        buttons.forEach(item => { item.disabled = false; });
      }
    });
    row.append(button);
    root.append(row);
  }
}
