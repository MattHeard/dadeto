const LOGIC_IMPORT_MARKERS = [
  '../core/',
  '../logic/core/',
  '../logic/boundary/',
];
const REQUIRED_EXECUTION_SNIPPETS = [
  'const environmentDependencies = {',
  'executeCopyDendriteWorkflow(environmentDependencies);',
  'createCopyCore(environmentDependencies).runCopyWorkflow();',
];

/**
 * Extract source features using the existing line and snippet conventions.
 * @param {string} source UTF-8 entrypoint text.
 * @returns {{shebang:boolean, logicImports:number, environmentImports:number, declaration:boolean, directExecution:boolean}} Source evidence.
 */
export function parseEntrypoint(source) {
  const imports = source.split('\n').filter(line => line.startsWith('import '));
  const logicImports = imports.filter(isLogicImport).length;
  return {
    shebang: source.startsWith('#!/usr/bin/env node'),
    logicImports,
    environmentImports: imports.length - logicImports,
    declaration: /^function\s+[A-Za-z0-9_$]/mu.test(source),
    directExecution: REQUIRED_EXECUTION_SNIPPETS.some(snippet =>
      source.includes(snippet)
    ),
  };
}

/**
 * Preserve the existing import-line heuristic across every logic namespace.
 * @param {string} line Source import line.
 * @returns {boolean} Whether the line names a logic dependency.
 */
function isLogicImport(line) {
  return LOGIC_IMPORT_MARKERS.some(marker => line.includes(marker));
}
