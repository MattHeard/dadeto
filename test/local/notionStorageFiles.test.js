import { expect, it } from '@jest/globals';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createNotionCodexStateStore } from '../../src/local/notion-codex/stateStore.js';
import { createNotionCodexOutcomeStore } from '../../src/local/notion-codex/outcomeStore.js';

it('round trips local poll files and reports corrupt JSON', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'notion-store-'));
  try {
    const statePath = path.join(root, 'poll', 'state.json');
    const outcomeDir = path.join(root, 'outcomes');
    const state = createNotionCodexStateStore({ statePath });
    const outcomes = createNotionCodexOutcomeStore({ outcomeDir });
    expect(await state.readState()).toMatchObject({ lastOutcome: 'idle' });
    expect(await outcomes.readOutcome('a:b:c')).toBeNull();
    await state.writeState({ lastSummary: 'saved', extra: true });
    const saved = await state.readState();
    expect(saved.lastSummary).toBe('saved');
    expect(saved).not.toHaveProperty('extra');
    const result = { outcome: 'done', summary: 'saved' };
    await outcomes.writeOutcome('a:b:c', result);
    expect(await outcomes.readOutcome('a:b:c')).toEqual(result);
    expect(await readFile(path.join(outcomeDir, 'a-b-c.json'), 'utf8')).toBe(
      JSON.stringify(result, null, 2)
    );
    await writeFile(statePath, '{');
    await expect(state.readState()).rejects.toThrow(SyntaxError);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('defers path resolution until an unconfigured store is used', async () => {
  const state = createNotionCodexStateStore();
  const outcomes = createNotionCodexOutcomeStore();
  await expect(state.readState()).rejects.toMatchObject({
    code: 'ERR_INVALID_ARG_TYPE',
  });
  await expect(outcomes.readOutcome('run')).rejects.toMatchObject({
    code: 'ERR_INVALID_ARG_TYPE',
  });
});
