import { execFileSync } from 'node:child_process';

const namespace = 'refs/tags/stripe-sandbox-quota/';
const windowSeconds = 30 * 24 * 60 * 60;
const limit = 60;
const absoluteLimit = 120;

// Call only while holding the shared stripe-sandbox-quota Actions concurrency
// group. Reserve before the Stripe request so ambiguous failures count.
export function reserveStripeSandbox(
  runId,
  now = Date.now(),
  git = execFileSync,
  override = null
) {
  if (!/^\d+$/.test(runId ?? '')) throw new Error('Expected a GitHub run ID.');

  const timestamp = Math.floor(now / 1000);
  const refs = git('git', ['ls-remote', '--refs', 'origin', `${namespace}*`], {
    encoding: 'utf8',
  });
  const reservations = refs
    .split('\n')
    .filter(Boolean)
    .map(line => {
      const ref = line.split('\t')[1];
      const reservation = ref?.slice(namespace.length).match(/^(\d+)-(\d+)$/);
      if (!ref?.startsWith(namespace) || !reservation) {
        throw new Error('Unexpected Stripe sandbox quota reservation.');
      }
      return { timestamp: Number(reservation[1]), runId: reservation[2] };
    });

  if (reservations.some(reservation => reservation.runId === runId)) {
    throw new Error(
      'This GitHub run already attempted to provision a Stripe sandbox.'
    );
  }
  const active = reservations.filter(
    item => item.timestamp > timestamp - windowSeconds
  ).length;
  if (active >= absoluteLimit || (active >= limit && !override)) {
    throw new Error(
      'The rolling 30-day Stripe sandbox creation budget is exhausted.'
    );
  }

  // A quota tag only records an attempt. Point it at the published default
  // branch so the Actions token needs no permission to publish workflow files.
  git('git', ['fetch', '--no-tags', '--depth=1', 'origin', 'HEAD'], {
    stdio: 'inherit',
  });
  const tag = `stripe-sandbox-quota/${timestamp}-${runId}`;
  let source = 'FETCH_HEAD';
  if (override) {
    git(
      'git',
      [
        '-c',
        'user.name=GitHub Actions',
        '-c',
        'user.email=41898282+github-actions[bot]@users.noreply.github.com',
        'tag',
        '-a',
        tag,
        'FETCH_HEAD',
        '-F',
        '-',
      ],
      { input: JSON.stringify({ runId, ...override }) }
    );
    source = `refs/tags/${tag}`;
  }
  git('git', ['push', 'origin', `${source}:refs/tags/${tag}`], {
    stdio: 'inherit',
  });
}
