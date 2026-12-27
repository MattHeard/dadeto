import { parseEntrypoint } from '../logic/boundary/build/entrypoint-pattern.js';
import fs from 'node:fs';
import path from 'node:path';
import { createBuildEntrypointPatternHandle } from '../logic/core/build/entrypoint-pattern.js';

const handle = createBuildEntrypointPatternHandle({
  readJson: filePath =>
    JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf8')),
  readEvidence: filePath =>
    parseEntrypoint(fs.readFileSync(path.resolve(filePath), 'utf8')),
  output: console,
  setExitCode: exitCode => {
    process.exitCode = exitCode;
  },
});

handle();
