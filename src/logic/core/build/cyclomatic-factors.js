/** @typedef {{name:string,line:number|null}} FunctionFrame */
/** @typedef {{type:string,operator?:string,test:boolean,index:number,line:number|null,snippet:string|null,frame:FunctionFrame}} Candidate */
/** @typedef {{index:number,description:string}} FactorEntry */
/** @type {{ match: (node: Candidate) => boolean, describe: (node: Candidate, snippet: string | null) => string }[]} */
const FACTOR_DEFINITIONS = [
  {
    match: node => node.type === 'IfStatement',
    describe: () => 'if statement',
  },
  {
    match: node => node.type === 'SwitchCase' && node.test,
    describe: () => 'switch case',
  },
  { match: node => node.type === 'ForStatement', describe: () => 'for loop' },
  {
    match: node => node.type === 'ForInStatement',
    describe: () => 'for-in loop',
  },
  {
    match: node => node.type === 'ForOfStatement',
    describe: () => 'for-of loop',
  },
  {
    match: node => node.type === 'WhileStatement',
    describe: () => 'while loop',
  },
  {
    match: node => node.type === 'DoWhileStatement',
    describe: () => 'do-while loop',
  },
  {
    match: node => node.type === 'CatchClause',
    describe: () => 'catch clause',
  },
  {
    match: node => node.type === 'ConditionalExpression',
    describe: () => 'ternary expression',
  },
  {
    match: node =>
      node.type === 'LogicalExpression' &&
      (node.operator === '&&' || node.operator === '||'),
    describe: (node, snippet) =>
      `logical ${node.operator}${formatSnippetForDescription(snippet)}`,
  },
];

/**
 * Format a function label for output.
 * @param {string} name Function name.
 * @param {number|null} line Source location.
 * @returns {string} Human-readable function label.
 */
function formatFunctionLabel(name, line) {
  let nameSegment = `Function ${name}`;
  if (name === '<anonymous>') {
    nameSegment = 'Anonymous function';
  }

  let lineSegment = 'unknown line';
  if (line !== null) {
    lineSegment = `line ${line}`;
  }

  return `${nameSegment} (${lineSegment})`;
}

/**
 * Collapse a source snippet for inclusion in output.
 * @param {string | null | undefined} snippet Source snippet.
 * @returns {string | null} Collapsed snippet, or null when empty.
 */
function collapseSnippet(snippet) {
  if (!snippet) {
    return null;
  }

  const normalized = snippet.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return null;
  }

  if (normalized.length <= 120) {
    return normalized;
  }
  return `${normalized.slice(0, 120)}...`;
}

/**
 * Format a collapsed snippet as a parenthetical suffix.
 * @param {string | null | undefined} snippet Source snippet.
 * @returns {string} Snippet suffix.
 */
function formatSnippetForDescription(snippet) {
  const collapsed = collapseSnippet(snippet);
  if (!collapsed) {
    return '';
  }
  return ` (${collapsed})`;
}

/**
 * Record matching decisions and retain source order across nested functions.
 * @param {Candidate} node Normalized decision candidate.
 * @param {FactorEntry[]} factors Matching decisions.
 * @returns {void}
 */
function recordCyclomaticFactor(node, factors) {
  const factor = FACTOR_DEFINITIONS.find(definition => definition.match(node));
  if (!factor) {
    return;
  }

  const line = node.line;
  const nodeSnippet = node.snippet;
  let lineSegment = '';
  if (line) {
    lineSegment = ` at line ${line}`;
  }
  factors.push({
    index: node.index,
    description: `${formatFunctionLabel(node.frame.name, node.frame.line)}: ${factor.describe(
      node,
      nodeSnippet
    )}${lineSegment}`,
  });
}

/**
 * @param {Candidate[]} candidates Nodes with enclosing function evidence.
 * @returns {string[]} Ordered branching hints.
 */
export function describeFactors(candidates) {
  /** @type {FactorEntry[]} */
  const factors = [];
  for (const node of candidates) recordCyclomaticFactor(node, factors);
  return factors
    .sort((a, b) => a.index - b.index)
    .map(entry => entry.description);
}
