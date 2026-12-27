#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { renderObjectMinuteRentalSearchEndpoint } from '../adapters/rentalSearchPage.js';
import { readingGrid } from '../logic/core/build/styles.js';
import { createCopyCore } from '../adapters/static-copy.js';
import {
  createPathAdapters,
  getCurrentDirectory,
  resolveProjectDirectories,
} from "./path.js";
import { createFsAdapters } from "./fs.js";

const __dirname = getCurrentDirectory(import.meta.url);
const { projectRoot, srcDir, publicDir } = resolveProjectDirectories(__dirname);

const environmentDependencies = {
  console,
  createFsAdapters,
  createPathAdapters,
  projectRoot,
  publicDir,
  srcDir,
};

createCopyCore(environmentDependencies).runCopyWorkflow();
fs.writeFileSync(path.join(publicDir, 'reading-grid.css'), readingGrid, 'utf8');

const rentalSearchPagePath = path.join(
  publicDir,
  'object-minute-rental-search',
  'index.html'
);
const rentalSearchPage = fs.readFileSync(rentalSearchPagePath, 'utf8');
const configuredRentalSearchPage = renderObjectMinuteRentalSearchEndpoint({
  html: rentalSearchPage,
  target: process.env.DADETO_BUILD_TARGET ?? 'local',
  productionEndpoint: process.env.OBJECT_MINUTE_RENTAL_SEARCH_URL,
});
fs.writeFileSync(rentalSearchPagePath, configuredRentalSearchPage, 'utf8');
