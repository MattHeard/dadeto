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

export { amount, number, add, table };

export function showPools(root, pools) {
  if (pools) {
    const funding = add(root, 'details');
    add(funding, 'summary', 'Shared credits remaining today');
    add(
      funding,
      'p',
      'These pools are shared across users and reset at midnight UTC. Signed-in users can also use the guest pool. If you start an action with a positive credit balance, all three pools can cover any shortfall. Eligibility is checked again for each action.'
    );
    table(funding, 'Pool', [
      ['Guest', amount(pools.anonymous)],
      ['Signed in', amount(pools.registered)],
      ['Positive balance', amount(pools.paymentMethod)],
    ]);
  }
}
