import { reserveStripeSandbox } from '../../scripts/stripe-sandbox-quota.js';

const now = Date.UTC(2026, 10, 29);
const timestamp = now / 1000;
const prefix = 'refs/tags/stripe-sandbox-quota/';
const ref = (time, run) => `abc\t${prefix}${time}-${run}\n`;

/**
 * Capture Git commands against a simulated remote reservation list.
 * @param {string} refs Remote Git ref listing.
 * @returns {{ commands: string[][], git: (program: string, args: string[]) => string }} Recorded commands and Git stub.
 */
function mockGit(refs) {
  const commands = [];
  return {
    commands,
    git: (_program, args) => {
      commands.push(args);
      return refs;
    },
  };
}

test('reserves a slot before Stripe when the oldest slot has expired', () => {
  const { git, commands } = mockGit(ref(timestamp - 30 * 86400, 1));
  reserveStripeSandbox('2', now, git);
  expect(commands.at(-2)).toEqual([
    'fetch',
    '--no-tags',
    '--depth=1',
    'origin',
    'HEAD',
  ]);
  expect(commands.at(-1)).toEqual([
    'push',
    'origin',
    `FETCH_HEAD:${prefix}${timestamp}-2`,
  ]);
});

test('rejects an exhausted budget and never provisions again on a rerun', () => {
  const refs = [1, 2, 3, 4].map(run => ref(timestamp - run, run)).join('');
  const { git, commands } = mockGit(refs);
  expect(() => reserveStripeSandbox('5', now, git)).toThrow(/budget/);
  expect(() => reserveStripeSandbox('1', now, git)).toThrow(
    /already attempted/
  );
  expect(commands.every(args => args[0] === 'ls-remote')).toBe(true);
});

test('fails closed when a reservation cannot be parsed', () => {
  const { git } = mockGit('malformed');
  expect(() => reserveStripeSandbox('3', now, git)).toThrow(/Unexpected/);
});
