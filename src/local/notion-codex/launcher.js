import { mkdir, open } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { bindEffectBoundary } from '../allow-effects.js';
import { createDetachedProcessLauncher } from '../../core/local/process-launcher.js';
import { notionLaunchPolicy } from '../../logic/core/local/launcher.js';

export function bindNotionLauncher(options) {
  return createDetachedProcessLauncher({ ...options, ...notionLaunchPolicy });
}

export function createNotionCodexLauncher(options = {}) {
  const mkdirImpl = options.mkdirImpl ?? mkdir;
  const openImpl = options.openImpl ?? open;
  const spawnImpl = options.spawnImpl ?? spawn;
  return bindNotionLauncher({
    ...options,
    mkdirImpl: (_permission, ...args) => mkdirImpl(...args),
    openImpl: (_permission, ...args) => openImpl(...args),
    spawnImpl: (_permission, ...args) => spawnImpl(...args),
    logError: options.logError ?? console.error.bind(console),
    bindEffectBoundary,
    pathModule: path,
  });
}

export { createNotionCodexLauncher as handle };
