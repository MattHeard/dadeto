import { expect, it } from '@jest/globals';
import {
  DEFAULT_CODEX_ARGS,
  DEFAULT_CODEX_RALPH_ARGS,
  buildResolveArgs,
  buildExitPayload,
  notionLaunchPolicy,
  symphonyExitLabel,
} from '../../src/logic/core/local/launcher.js';

const run = { beadId: 'job-5', runId: 'run-1' };
const exit = { runId: 'run-2', exitCode: 3, signal: null };

it('keeps separate default argument arrays for both launchers', () => {
  expect(DEFAULT_CODEX_ARGS).toEqual([
    'exec',
    '--skip-git-repo-check',
    '--model',
    'gpt-5.4-mini',
    '--sandbox',
    'workspace-write',
  ]);
  expect(DEFAULT_CODEX_RALPH_ARGS).toEqual(DEFAULT_CODEX_ARGS);
  expect(DEFAULT_CODEX_RALPH_ARGS).not.toBe(DEFAULT_CODEX_ARGS);
});

it('preserves the prompt and optional title after command arguments', () => {
  const prompt = `you are ralph
run exactly one bounded bead loop as the repo runner
keep terminal usage terse and evidence-driven
prefer focused rg/sed reads over broad scans or large file dumps
if blocked or partial, leave bead evidence and stop instead of widening scope
pop job-5`;
  expect(buildResolveArgs({}, run)).toEqual([`${prompt}\nrun id: run-1`]);
  expect(
    buildResolveArgs({ args: ['exec'] }, { ...run, beadTitle: 'Test' })
  ).toEqual(['exec', `${prompt}\nbead title: Test\nrun id: run-1`]);
});

it('uses the completed process metadata with the original bead details', () => {
  expect(buildExitPayload(run, exit)).toStrictEqual({
    ...exit,
    beadId: 'job-5',
    beadTitle: null,
  });
  expect(buildExitPayload({ ...run, beadTitle: '' }, exit)).toStrictEqual({
    ...exit,
    beadId: 'job-5',
    beadTitle: '',
  });
  expect(symphonyExitLabel(run)).toBe(
    'Failed to handle Symphony runner exit for run-1:'
  );
});

it('uses Notion log paths and the default argument resolver', () => {
  expect(notionLaunchPolicy).toStrictEqual({
    logDirSuffix: 'notion-codex',
    closeErrorLabel: 'Failed to close Notion Codex run log handle:',
    exitErrorLabel: expect.any(Function),
    resolveArgs: undefined,
  });
  expect(notionLaunchPolicy.exitErrorLabel(run)).toBe(
    'Failed to handle Notion Codex exit for run-1:'
  );
});
