import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { bindEffectBoundary } from '../allow-effects.js';
import { createNotionCodexOutcomeStore as bindOutcomeStore } from './stores.js';

export function createNotionCodexOutcomeStore(options = {}) {
  return bindOutcomeStore({
    ...options,
    mkdirImpl: options.mkdirImpl ?? ((_permission, ...args) => mkdir(...args)),
    readFileImpl: options.readFileImpl ?? readFile,
    writeFileImpl:
      options.writeFileImpl ?? ((_permission, ...args) => writeFile(...args)),
    bindEffectBoundary,
    pathModule: path,
  });
}
