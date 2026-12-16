export function showOffers(offers, result) {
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
