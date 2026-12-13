#!/usr/bin/env node

// This CLI script demonstrates how to call the generateBlogOuter function from the command line.
// Make sure your package.json has "type": "module" if you're using ES modules.

import { createRequire } from 'module';
import fs from 'node:fs';
import prettier from 'prettier';

import { generateBlogOuter } from './generator.js';
import { panelLayout } from '../core/build/homepage.js';
import { createWriteFormattedHtml } from '../core/build/buildCore.js';
import { publishManuals } from '../core/build/manuals.js';
import { bindEffectBoundary } from './allow-effects.js';

const require = createRequire(import.meta.url);

// Construct a sample blog object
const layout = process.argv.includes('--panels') ? panelLayout : undefined;
const blog = require('./blog.json');
publishManuals(blog, fs);

const writeFormattedHtml = createWriteFormattedHtml({
  generateHtml: blog => generateBlogOuter(blog, layout),
  resolveConfig: prettier.resolveConfig,
  formatHtml: prettier.format,
  writeFile: (_permission, outputPath, contents, encoding) =>
    fs.writeFileSync(outputPath, contents, encoding),
  bindEffectBoundary,
  logInfo: console.log,
  logError: console.error,
});

writeFormattedHtml({
  blog,
  configPath: './.prettierrc',
  outputPath: 'public/index.html',
  encoding: 'utf8',
  parser: 'html',
});
