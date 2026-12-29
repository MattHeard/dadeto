import { createDetachedProcessLauncher } from '../../src/core/local/process-launcher.js';
import path from 'node:path';
import { createCodexRalphLauncher } from '../../src/local/symphony/launcherCodex.js';
import { createCodexRalphLauncher as createCoreLauncher } from '../../src/logic/core/local/ralph-launcher.js';

const TEST_PERMISSION = Object.freeze({});

describe('local symphony codex launcher', () => {
  test('rebuilds each launch from the current bound options even when called detached', async () => {
    const commands = [];
    const opened = [];
    const options = {
      command: 'first-codex',
      args: ['exec'],
      pathModule: path,
      bindEffectBoundary: handler => handler(TEST_PERMISSION),
      mkdirImpl: async () => undefined,
      openImpl: async (_permission, filePath) => {
        opened.push(filePath);
        return { fd: opened.length, close: async () => undefined };
      },
      spawnImpl(_permission, command) {
        commands.push(command);
        return { pid: commands.length, unref() {} };
      },
    };
    const { launchRunner } = createCoreLauncher(
      options,
      createDetachedProcessLauncher
    );
    const first = await launchRunner({
      repoRoot: '/repo',
      beadId: 'one',
      runId: 'run-one',
    });
    options.command = 'second-codex';
    const second = await launchRunner({
      repoRoot: '/repo',
      beadId: 'two',
      runId: 'run-two',
    });
    expect(commands).toEqual(['first-codex', 'second-codex']);
    expect(opened).toHaveLength(4);
    expect(first.pid).toBe(1);
    expect(second.pid).toBe(2);
    expect(first.stdoutPath).not.toBe(second.stdoutPath);
  });

  test('spawns a detached codex exec session with append-only run logs', async () => {
    /** @type {Array<{ command: string, args: string[], options: Record<string, unknown> }>} */
    const calls = [];
    /** @type {Array<{ path: string, flags: string }>} */
    const openCalls = [];
    /** @type {string[]} */
    const closeCalls = [];
    let unrefCalled = false;
    const launcher = createCodexRalphLauncher({
      command: 'codex',
      args: [
        'exec',
        '--skip-git-repo-check',
        '--model',
        'gpt-5.4-mini',
        '--sandbox',
        'workspace-write',
      ],
      cwd: '/tmp/repo',
      logDir: '/tmp/repo/tracking/symphony',
      async openImpl(filePath, flags) {
        openCalls.push({ path: filePath, flags });
        return {
          fd: openCalls.length + 39,
          close() {
            closeCalls.push(filePath);
            return Promise.resolve();
          },
        };
      },
      spawnImpl(command, args, options) {
        calls.push({ command, args, options });
        return {
          pid: 43210,
          unref() {
            unrefCalled = true;
          },
        };
      },
    });

    const result = await launcher.launchRunner({
      repoRoot: '/tmp/repo',
      beadId: 'dadeto-0fzi',
      beadTitle:
        'Invoke a real Ralph agent session from Symphony runner launch',
      runId: '2026-03-08T19:20:00.000Z--dadeto-0fzi',
    });

    expect(unrefCalled).toBe(true);
    expect(openCalls).toEqual([
      {
        path: '/tmp/repo/tracking/symphony/runs/2026-03-08T19-20-00.000Z--dadeto-0fzi--stdout.log',
        flags: 'a',
      },
      {
        path: '/tmp/repo/tracking/symphony/runs/2026-03-08T19-20-00.000Z--dadeto-0fzi--stderr.log',
        flags: 'a',
      },
    ]);
    expect(calls).toEqual([
      {
        command: 'codex',
        args: [
          'exec',
          '--skip-git-repo-check',
          '--model',
          'gpt-5.4-mini',
          '--sandbox',
          'workspace-write',
          [
            'you are ralph',
            'run exactly one bounded bead loop as the repo runner',
            'keep terminal usage terse and evidence-driven',
            'prefer focused rg/sed reads over broad scans or large file dumps',
            'if blocked or partial, leave bead evidence and stop instead of widening scope',
            'pop dadeto-0fzi',
            'bead title: Invoke a real Ralph agent session from Symphony runner launch',
            'run id: 2026-03-08T19:20:00.000Z--dadeto-0fzi',
          ].join('\n'),
        ],
        options: {
          cwd: '/tmp/repo',
          detached: true,
          stdio: ['ignore', 40, 41],
        },
      },
    ]);
    expect(result).toEqual({
      launcherKind: 'codex',
      command: 'codex',
      args: calls[0].args,
      pid: 43210,
      stdoutPath:
        '/tmp/repo/tracking/symphony/runs/2026-03-08T19-20-00.000Z--dadeto-0fzi--stdout.log',
      stderrPath:
        '/tmp/repo/tracking/symphony/runs/2026-03-08T19-20-00.000Z--dadeto-0fzi--stderr.log',
    });
    expect(closeCalls).toEqual([
      '/tmp/repo/tracking/symphony/runs/2026-03-08T19-20-00.000Z--dadeto-0fzi--stdout.log',
      '/tmp/repo/tracking/symphony/runs/2026-03-08T19-20-00.000Z--dadeto-0fzi--stderr.log',
    ]);
  });

  test('forwards exit payload metadata when the runner exits', async () => {
    const onExitCalls = [];
    let exitHandler;
    const launcher = createCodexRalphLauncher({
      command: 'codex',
      openImpl: async () => ({
        fd: 41,
        close: () => Promise.resolve(),
      }),
      spawnImpl() {
        return {
          pid: 43210,
          once(event, handler) {
            if (event === 'exit') {
              exitHandler = handler;
            }
          },
          unref() {},
        };
      },
    });

    await launcher.launchRunner({
      repoRoot: '/tmp/repo',
      beadId: 'dadeto-0fzi',
      beadTitle:
        'Invoke a real Ralph agent session from Symphony runner launch',
      runId: '2026-03-08T19:21:00.000Z--dadeto-0fzi',
      onExit: payload => {
        onExitCalls.push(payload);
      },
    });

    await exitHandler(7, null);

    expect(onExitCalls).toEqual([
      {
        runId: '2026-03-08T19:21:00.000Z--dadeto-0fzi',
        beadId: 'dadeto-0fzi',
        beadTitle:
          'Invoke a real Ralph agent session from Symphony runner launch',
        exitCode: 7,
        signal: null,
      },
    ]);
  });

  test('falls back to a null bead title in exit payloads when omitted', async () => {
    const onExitCalls = [];
    let exitHandler;
    const launcher = createCodexRalphLauncher({
      command: 'codex',
      openImpl: async () => ({
        fd: 41,
        close: () => Promise.resolve(),
      }),
      spawnImpl() {
        return {
          pid: 43210,
          once(event, handler) {
            if (event === 'exit') {
              exitHandler = handler;
            }
          },
          unref() {},
        };
      },
    });

    await launcher.launchRunner({
      repoRoot: '/tmp/repo',
      beadId: 'dadeto-0fzi',
      runId: '2026-03-08T19:23:00.000Z--dadeto-0fzi',
      onExit: payload => {
        onExitCalls.push(payload);
      },
    });

    await exitHandler(0, null);

    expect(onExitCalls).toEqual([
      {
        runId: '2026-03-08T19:23:00.000Z--dadeto-0fzi',
        beadId: 'dadeto-0fzi',
        beadTitle: null,
        exitCode: 0,
        signal: null,
      },
    ]);
  });

  test('omits the bead title from the prompt when it is absent', async () => {
    const calls = [];
    const launcher = createCodexRalphLauncher({
      command: 'codex',
      openImpl: async () => ({
        fd: 41,
        close: () => Promise.resolve(),
      }),
      spawnImpl(command, args, options) {
        calls.push({ command, args, options });
        return {
          pid: 43210,
          once() {},
          unref() {},
        };
      },
    });

    await launcher.launchRunner({
      repoRoot: '/tmp/repo',
      beadId: 'dadeto-0fzi',
      runId: '2026-03-08T19:22:00.000Z--dadeto-0fzi',
    });

    expect(calls).toHaveLength(1);
    expect(calls[0].args[0]).toContain('pop dadeto-0fzi');
    expect(calls[0].args[0]).not.toContain('bead title:');
  });
});
