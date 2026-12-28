/** @typedef {(import('estree').Identifier | {type:'JSXIdentifier'}) & {parent?: import('estree').Node}} ReferenceIdentifier */
/** @typedef {{identifier: ReferenceIdentifier, isRead:()=>boolean}} ParameterReference */
/** @typedef {(node: import('estree').Function,name:string)=>ParameterReference[]} ReadReferences */

/**
 * Count identifier bindings in an object pattern, including nested patterns.
 * @param {import('estree').Pattern} pattern Parameter or destructuring pattern.
 * @returns {number} Number of bound leaf values.
 */
function boundLeafCount(pattern) {
  if (pattern.type === 'Identifier') {
    return 1;
  }

  if (pattern.type === 'RestElement') {
    return boundLeafCount(pattern.argument);
  }

  if (pattern.type === 'AssignmentPattern') {
    return boundLeafCount(pattern.left);
  }

  if (pattern.type === 'ArrayPattern') {
    return pattern.elements.reduce(
      (total, element) => total + (element ? boundLeafCount(element) : 0),
      0
    );
  }

  if (pattern.type === 'ObjectPattern') {
    return pattern.properties.reduce((total, property) => {
      const binding =
        property.type === 'RestElement' ? property.argument : property.value;
      return total + boundLeafCount(binding);
    }, 0);
  }

  return 0;
}

/**
 * Check whether a bag parameter is consumed outside destructuring/property reads.
 * @param {ReadReferences} readReferences References to the current parameter.
 * @param {import('estree').Function} functionNode Function being inspected.
 * @param {string} name Parameter identifier name.
 * @param {Set<ReferenceIdentifier>} destructuringInitializers Bag destructuring initializer nodes.
 * @returns {boolean} True when the bag is used as a whole value.
 */
function isUsedAsWholeValue(
  readReferences,
  functionNode,
  name,
  destructuringInitializers
) {
  return readReferences(functionNode, name).some(reference => {
    const identifier = reference.identifier;
    if (!reference.isRead() || destructuringInitializers.has(identifier)) {
      return false;
    }

    const parent = identifier.parent;
    return !(
      parent?.type === 'MemberExpression' && parent.object === identifier
    );
  });
}

/**
 * Collect destructuring leaves from direct function-body variable declarations.
 * @param {import('estree').Function} functionNode Function being inspected.
 * @param {string} parameterName Bag parameter name.
 * @returns {{ count: number, initializers: Set<ReferenceIdentifier> }} Bag bindings and initializer nodes.
 */
function getTopLevelDestructuring(functionNode, parameterName) {
  if (functionNode.body.type !== 'BlockStatement') {
    return { count: 0, initializers: new Set() };
  }

  let count = 0;
  /** @type {Set<ReferenceIdentifier>} */
  const initializers = new Set();
  for (const statement of functionNode.body.body) {
    if (statement.type !== 'VariableDeclaration') {
      continue;
    }

    for (const declarator of statement.declarations) {
      if (
        declarator.init?.type === 'Identifier' &&
        declarator.init.name === parameterName &&
        declarator.id.type === 'ObjectPattern'
      ) {
        count += boundLeafCount(declarator.id);
        initializers.add(declarator.init);
      }
    }
  }

  return { count, initializers };
}

/**
 * Count distinct bindings introduced by direct parameter destructuring.
 * @param {import('estree').Function} functionNode Function under review.
 * @param {ReadReferences} readReferences Lookup for a parameter's uses.
 * @returns {{syntacticArity:number,effectiveArity:number}} Declared and expanded parameter counts.
 */
export function measureArity(functionNode, readReferences) {
  const syntacticArity = functionNode.params.length;
  let effectiveArity = syntacticArity;

  for (const parameter of functionNode.params) {
    if (parameter.type === 'ObjectPattern') {
      effectiveArity += boundLeafCount(parameter) - 1;
      continue;
    }

    if (parameter.type !== 'Identifier') {
      continue;
    }

    const { count, initializers } = getTopLevelDestructuring(
      functionNode,
      parameter.name
    );
    if (
      count > 1 &&
      !isUsedAsWholeValue(
        readReferences,
        functionNode,
        parameter.name,
        initializers
      )
    ) {
      effectiveArity += count - 1;
    }
  }

  return { syntacticArity, effectiveArity };
}

export const parameterBagRuleTestUtils = {
  boundLeafCount,
  getTopLevelDestructuring,
};
