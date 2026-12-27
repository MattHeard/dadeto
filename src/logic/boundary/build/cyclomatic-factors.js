import { PARSER_OPTIONS } from '../../core/build/parser-options.js';
import { isFunctionNodeType } from '../../../core/scripts/function-node-types.js';
/**
 * @typedef {{ start?: { line?: number }, end?: { line?: number } }} SourceLocation
 * @typedef {{ type?: string, test?: unknown, operator?: string, name?: string, value?: unknown, object?: AstNode, property?: AstNode, computed?: boolean, id?: AstNode, key?: AstNode, left?: AstNode, right?: AstNode, loc?: SourceLocation, start?: number, end?: number, [key: string]: unknown }} AstNode
 * @typedef {import('../../core/build/cyclomatic-factors.js').Candidate} Candidate
 * @typedef {Candidate['frame']} FunctionFrame
 * @typedef {{candidates:Candidate[],source:string}} TraversalState
 */
/** @type {Record<string, (node: AstNode) => string | null>} */
const IDENTIFIER_NAME_READERS = {
  Identifier: node => node.name ?? null,
  StringLiteral: node => String(node.value),
  Literal: node => String(node.value),
  NumericLiteral: node => String(node.value),
  MemberExpression: node => getMemberExpressionName(node),
  TSQualifiedName: node =>
    `${getIdentifierName(node.left)}.${getIdentifierName(node.right)}`,
};

/**
 * Read the key represented by a member expression.
 * @param {AstNode} node Member expression node.
 * @returns {string | null} Member name, or null when incomplete.
 */
function getMemberExpressionName(node) {
  const objectName = getIdentifierName(node.object);
  let propertyName = getIdentifierName(node.property);
  if (node.computed && node.property) {
    propertyName = `[${propertyName ?? 'expr'}]`;
  }

  if (!objectName || !propertyName) {
    return null;
  }
  return `${objectName}.${propertyName}`;
}

/**
 * Read the display name represented by an AST identifier-like node.
 * @param {AstNode | null | undefined} node AST node.
 * @returns {string | null} Display name, or null when unknown.
 */
function getIdentifierName(node) {
  if (!node) {
    return null;
  }

  if (!node.type) {
    return null;
  }

  if (node.type === 'PrivateName' && node.id?.type === 'Identifier') {
    return `#${node.id.name}`;
  }

  const readName = IDENTIFIER_NAME_READERS[node.type];
  if (!readName) {
    return null;
  }
  return readName(node);
}

/**
 * Return a fallback anonymous marker when a name cannot be inferred.
 * @param {string | null} name Candidate name.
 * @returns {string} Candidate name or anonymous marker.
 */
function fallbackFunctionName(name) {
  return name === null || name === undefined ? '<anonymous>' : name;
}

/**
 * Infer a function name from the parent AST relationship.
 * @param {AstNode | null | undefined} parent Parent AST node.
 * @returns {string | null} Inferred parent-based name.
 */
function getFunctionNameFromParent(parent) {
  if (!parent) {
    return null;
  }

  if (parent.type === 'VariableDeclarator') {
    return getIdentifierName(parent.id);
  }

  if (parent.type === 'AssignmentExpression') {
    return getIdentifierName(parent.left);
  }

  if (parent.type === 'Property' || parent.type === 'ObjectProperty') {
    return getIdentifierName(parent.key);
  }

  if (parent.type !== 'ExportDefaultDeclaration') {
    return null;
  }
  return 'default export function';
}

/**
 * Infer a function display name from the node and its parent.
 * @param {AstNode} node Function AST node.
 * @param {AstNode | null | undefined} parent Parent AST node.
 * @returns {string} Function display name.
 */
function getFunctionName(node, parent) {
  if (node.id && node.id.type === 'Identifier') {
    return node.id.name ?? '<anonymous>';
  }

  if (
    node.type === 'ObjectMethod' ||
    node.type === 'ClassMethod' ||
    node.type === 'ClassPrivateMethod'
  ) {
    return fallbackFunctionName(getIdentifierName(node.key));
  }

  return fallbackFunctionName(getFunctionNameFromParent(parent));
}

/**
 * Read a node start line.
 * @param {AstNode | null | undefined} node AST node.
 * @returns {number | null} Source line, or null when unavailable.
 */
function getNodeLine(node) {
  return node?.loc?.start?.line ?? null;
}

/**
 * Read the slice of source text represented by a node.
 * @param {AstNode} node AST node.
 * @param {string} source Source text.
 * @returns {string | null} Node source snippet, or null when unavailable.
 */
function getNodeSnippet(node, source) {
  return source &&
    typeof node.start === 'number' &&
    typeof node.end === 'number'
    ? source.slice(node.start, node.end)
    : null;
}

/**
 * @param {unknown} input Parser field.
 * @returns {{type:string,node:AstNode,test:boolean,children:unknown[]}|null} Node with a known syntax kind.
 */
function parseNode(input) {
  if (
    !input ||
    typeof input !== 'object' ||
    !('type' in input) ||
    typeof input.type !== 'string'
  )
    return null;
  const node = /** @type {AstNode} */ (input);
  const children = Object.keys(node)
    .filter(key => !['loc', 'start', 'end'].includes(key))
    .flatMap(key => node[key]);
  return { type: input.type, node, test: Boolean(node.test), children };
}

/**
 * Decode each AST node in its enclosing function context.
 * @param {unknown} input Parser output or a child field.
 * @param {AstNode|null} parent Parent node.
 * @param {FunctionFrame|null} enclosing Current function.
 * @param {TraversalState} state Collected analysis inputs.
 * @returns {void}
 */
function traverseNode(input, parent, enclosing, state) {
  const parsed = parseNode(input);
  if (!parsed) return;
  const { node, type } = parsed;
  const frame = isFunctionNodeType(type)
    ? { name: getFunctionName(node, parent), line: getNodeLine(node) }
    : enclosing;
  if (frame) {
    state.candidates.push({
      type,
      test: parsed.test,
      operator: node.operator,
      index: node.start ?? Number.MAX_SAFE_INTEGER,
      line: getNodeLine(node),
      snippet:
        node.type === 'LogicalExpression'
          ? getNodeSnippet(node, state.source)
          : null,
      frame,
    });
  }
  for (const child of parsed.children) traverseNode(child, node, frame, state);
}

/**
 * @param {unknown} code Source candidate.
 * @param {{parse:(code:string,options:object)=>unknown}} parser Injected syntax parser.
 * @returns {{ok:true,candidates:Candidate[]}|{ok:false,error:unknown}} AST evidence or parse failure.
 */
export function parseCandidates(code, parser) {
  if (typeof code !== 'string')
    return { ok: false, error: new TypeError('code must be a string') };
  /** @type {TraversalState} */
  const state = { source: code, candidates: [] };
  try {
    traverseNode(parser.parse(code, PARSER_OPTIONS), null, null, state);
  } catch (error) {
    return { ok: false, error };
  }
  return { ok: true, candidates: state.candidates };
}
