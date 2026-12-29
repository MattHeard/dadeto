import { createDetachedProcessLauncher } from '../../core/local/process-launcher.js';
import { mkdir, open } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { bindEffectBoundary } from '../allow-effects.js';
import { createCodexRalphLauncher as createCodexRalphLauncherCore } from '../../logic/core/local/ralph-launcher.js';

export function createCodexRalphLauncher(options = {}) {
  const mkdirImpl = options.mkdirImpl ?? mkdir;
  const openImpl = options.openImpl ?? open;
  const spawnImpl = options.spawnImpl ?? spawn;
  return createCodexRalphLauncherCore(
    {
      ...options,
      mkdirImpl: (_permission, ...args) => mkdirImpl(...args),
      openImpl: (_permission, ...args) => openImpl(...args),
      spawnImpl: (_permission, ...args) => spawnImpl(...args),
      bindEffectBoundary,
      pathModule: path,
    },
    createDetachedProcessLauncher
  );
}
