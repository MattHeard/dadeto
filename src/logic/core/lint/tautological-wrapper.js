/**
 * @typedef {import('estree').FunctionDeclaration & { parent?: import('estree').Node | null, loc?: import('estree').SourceLocation | null }} WrapperFunctionDeclaration
 * @typedef {import('estree').FunctionExpression & { parent?: import('estree').Node | null, loc?: import('estree').SourceLocation | null }} WrapperFunctionExpression
 * @typedef {import('estree').ArrowFunctionExpression & { parent?: import('estree').Node | null, loc?: import('estree').SourceLocation | null }} WrapperArrowFunctionExpression
 * @typedef {WrapperFunctionDeclaration | WrapperFunctionExpression | WrapperArrowFunctionExpression} WrapperFunctionNode
 * @typedef {import('estree').Expression | import('estree').Super} WrapperCallee
 * @typedef {Array<import('estree').Expression | import('estree').SpreadElement>} WrapperCallArguments
 * @typedef {Array<import('estree').Identifier | import('estree').AssignmentPattern | import('estree').RestElement | import('estree').ObjectPattern | import('estree').ArrayPattern>} WrapperFunctionParameters
 */

/** @typedef {{getCommentsBefore:(node:WrapperFunctionNode)=>import('estree').Comment[], getAncestors:(node:WrapperFunctionNode)=>import('estree').Node[]}} WrapperSource */

/** @typedef {(key:import('estree').Expression | import('estree').PrivateIdentifier)=>string|null} PropertyReader */
/**
 * Bind readers for property names and exemption markers to the wrapper analysis.
 * @param {PropertyReader} getPropertyKeyName Property name reader.
 * @param {(text:string)=>{exempt:boolean}} readComment Exemption metadata reader.
 * @returns {{isTautologicalWrapper:typeof isTautologicalWrapper, helpers:{
 *     doArgumentsMatchParameters:typeof doArgumentsMatchParameters,
 *     functionNameMatchesCallee:typeof functionNameMatchesCallee,
 *     getAssignedFunctionName:typeof getAssignedFunctionName,
 *     getCalleeName:typeof getCalleeName,
 *     getDeclaredFunctionName:typeof getDeclaredFunctionName,
 *     getFunctionName:typeof getFunctionName,
 *     getPropertyFunctionName:typeof getPropertyFunctionName,
 *     getPropertyKeyName:PropertyReader,
 *     getReturnedExpression:typeof getReturnedExpression,
 *     getSingleReturnExpression:typeof getSingleReturnExpression,
 *     hasDocumentedExemption:typeof hasDocumentedExemption,
 *     isExportedFunction:typeof isExportedFunction,
 *     isExportBoundary:typeof isExportBoundary,
 *     isForwardedIdentifierParameter:typeof isForwardedIdentifierParameter,
 *     isForwardedParameter:typeof isForwardedParameter,
 *     isForwardedRestParameter:typeof isForwardedRestParameter,
 *     isImportedCallee:typeof isImportedCallee,
 *     isTautologicalWrapper:typeof isTautologicalWrapper,
 *     shouldSkipWrapperCheck:typeof shouldSkipWrapperCheck
 *   }}} Rule predicate and independently testable AST operations.
 */
export function createWrapperAnalysis(getPropertyKeyName, readComment) {
  /**
   * Determine whether a function is a tautological wrapper.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @param {WrapperSource} sourceCode ESLint source code helper.
   * @param {Set<string>} importNames Imported binding names.
   * @returns {boolean} True when the function only forwards unchanged inputs.
   */
  function isTautologicalWrapper(node, sourceCode, importNames) {
    if (shouldSkipWrapperCheck(node, sourceCode)) {
      return false;
    }

    const returnExpression = getReturnedExpression(node);
    if (!returnExpression || returnExpression.type !== 'CallExpression') {
      return false;
    }

    if (!isImportedCallee(returnExpression.callee, importNames)) {
      return false;
    }

    if (functionNameMatchesCallee(node, returnExpression.callee)) {
      return false;
    }

    return doArgumentsMatchParameters(
      /** @type {WrapperFunctionParameters} */ (node.params),
      /** @type {WrapperCallArguments} */ (returnExpression.arguments)
    );
  }

  /**
   * Determine whether the wrapper check should skip this function.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @param {WrapperSource} sourceCode ESLint source code helper.
   * @returns {boolean} True when the function should be ignored.
   */
  function shouldSkipWrapperCheck(node, sourceCode) {
    return (
      node.async ||
      node.generator ||
      isExportedFunction(node, sourceCode) ||
      hasDocumentedExemption(node, sourceCode)
    );
  }

  /**
   * Read the single returned expression from a function body.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @returns {import('estree').Expression | null} Returned expression, if the body is a simple pass-through.
   */
  function getReturnedExpression(node) {
    if (node.body.type === 'BlockStatement') {
      return getSingleReturnExpression(node.body.body);
    }
    return node.type === 'ArrowFunctionExpression' ? node.body : null;
  }

  /**
   * Extract the return value from a one-statement block.
   * @param {import('estree').Statement[]} statements Function body statements.
   * @returns {import('estree').Expression | null} Return expression when the body is a single return.
   */
  function getSingleReturnExpression(statements) {
    if (statements.length !== 1) {
      return null;
    }

    const [statement] = statements;
    if (statement.type !== 'ReturnStatement' || !statement.argument) {
      return null;
    }

    return statement.argument;
  }

  /**
   * Determine whether a callee comes from an imported binding.
   * @param {WrapperCallee} callee Call target.
   * @param {Set<string>} importNames Imported binding names.
   * @returns {boolean} True when the callee is an imported symbol or method.
   */
  function isImportedCallee(callee, importNames) {
    const binding =
      callee.type === 'MemberExpression' && !callee.computed
        ? callee.object
        : callee;
    return binding.type === 'Identifier' && importNames.has(binding.name);
  }

  /**
   * Determine whether the forwarded arguments match the function parameters.
   * @param {WrapperFunctionParameters} params Function parameters.
   * @param {WrapperCallArguments} args Forwarded call arguments.
   * @returns {boolean} True when the arguments are forwarded unchanged.
   */
  function doArgumentsMatchParameters(params, args) {
    return (
      params.length === args.length &&
      Array.from(params).every((param, index) =>
        isForwardedParameter(param, args[index])
      )
    );
  }

  /**
   * Check whether a parameter is forwarded unchanged to the matching argument.
   * @param {WrapperFunctionParameters[number]} param Function parameter.
   * @param {WrapperCallArguments[number]} arg Forwarded argument.
   * @returns {boolean} True when the parameter is forwarded unchanged.
   */
  function isForwardedParameter(param, arg) {
    return (
      isForwardedIdentifierParameter(param, arg) ||
      isForwardedRestParameter(param, arg)
    );
  }

  /**
   * Check whether a plain identifier parameter is forwarded unchanged.
   * @param {WrapperFunctionParameters[number]} param Function parameter.
   * @param {WrapperCallArguments[number]} arg Forwarded argument.
   * @returns {boolean} True when the identifier parameter is forwarded unchanged.
   */
  function isForwardedIdentifierParameter(param, arg) {
    return (
      param.type === 'Identifier' &&
      arg.type === 'Identifier' &&
      arg.name === param.name
    );
  }

  /**
   * Check whether a rest parameter is forwarded unchanged.
   * @param {WrapperFunctionParameters[number]} param Function parameter.
   * @param {WrapperCallArguments[number]} arg Forwarded argument.
   * @returns {boolean} True when the rest parameter is forwarded unchanged.
   */
  function isForwardedRestParameter(param, arg) {
    return (
      param.type === 'RestElement' &&
      param.argument.type === 'Identifier' &&
      arg.type === 'SpreadElement' &&
      arg.argument.type === 'Identifier' &&
      arg.argument.name === param.argument.name
    );
  }

  /**
   * Get the name that identifies the wrapper function itself.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @returns {string | null} Function name when available.
   */
  function getFunctionName(node) {
    const directName = getDeclaredFunctionName(node);
    if (directName) {
      return directName;
    }

    const assignedName = getAssignedFunctionName(node);
    if (assignedName) {
      return assignedName;
    }

    return getPropertyFunctionName(node);
  }

  /**
   * Read the declared name from a function declaration or named function expression.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @returns {string | null} Function name when declared directly.
   */
  function getDeclaredFunctionName(node) {
    return node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression'
      ? getIdentifierName(node.id)
      : null;
  }

  /**
   * Read the assigned name from a variable or assignment wrapper.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @returns {string | null} Function name when assigned to a variable.
   */
  function getAssignedFunctionName(node) {
    const parent = node.parent;

    const declared = parent?.type === 'VariableDeclarator' ? parent.id : null;
    const assigned =
      parent?.type === 'AssignmentExpression' ? parent.left : declared;
    return getIdentifierName(assigned);
  }

  /**
   * Read the name from an object property wrapper.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @returns {string | null} Function name when assigned as a property value.
   */
  function getPropertyFunctionName(node) {
    const parent = node.parent;

    return parent?.type === 'Property' && !parent.computed
      ? getPropertyKeyName(parent.key)
      : null;
  }

  /**
   * Read an identifier name without admitting destructuring or other AST nodes.
   * @param {import('estree').Node | null | undefined} node Candidate name node.
   * @returns {string | null} Identifier name when present.
   */
  function getIdentifierName(node) {
    return node?.type === 'Identifier' ? node.name : null;
  }

  /**
   * Get a display name for the callee.
   * @param {WrapperCallee} callee Call target.
   * @returns {string | null} Callee name when available.
   */
  function getCalleeName(callee) {
    return callee.type === 'MemberExpression' && !callee.computed
      ? getPropertyKeyName(callee.property)
      : getIdentifierName(callee);
  }

  /**
   * Check whether the wrapper function and callee share the same visible name.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @param {WrapperCallee} callee Call target.
   * @returns {boolean} True when the function and callee are named the same.
   */
  function functionNameMatchesCallee(node, callee) {
    return getFunctionName(node) === getCalleeName(callee);
  }

  /**
   * Check for an explicit documented exemption directly above the function.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @param {WrapperSource} sourceCode ESLint source code helper.
   * @returns {boolean} True when the function has a documented exemption comment.
   */
  function hasDocumentedExemption(node, sourceCode) {
    const comments = sourceCode.getCommentsBefore(node);
    const comment = comments[comments.length - 1];

    if (!comment) {
      return false;
    }

    const commentLoc = comment.loc;
    const nodeLoc = node.loc;
    if (!commentLoc || !nodeLoc) {
      return false;
    }

    const isAdjacent = commentLoc.end.line >= nodeLoc.start.line - 1;
    const isExemptMarker = readComment(comment.value).exempt;
    return isAdjacent && isExemptMarker;
  }

  /**
   * Determine whether the function is exported from the current module.
   * @param {WrapperFunctionNode} node Function under inspection.
   * @param {WrapperSource} sourceCode ESLint source code helper.
   * @returns {boolean} True when the function is part of the public module API.
   */
  function isExportedFunction(node, sourceCode) {
    return sourceCode.getAncestors(node).some(isExportBoundary);
  }

  /**
   * Determine whether an ancestor marks a public export boundary.
   * @param {import('estree').Node} ancestor Ancestor node.
   * @returns {boolean} True when the ancestor exports the wrapper.
   */
  function isExportBoundary(ancestor) {
    return (
      ancestor.type === 'ExportNamedDeclaration' ||
      ancestor.type === 'ExportDefaultDeclaration'
    );
  }

  return {
    isTautologicalWrapper,
    helpers: {
      doArgumentsMatchParameters,
      functionNameMatchesCallee,
      getAssignedFunctionName,
      getCalleeName,
      getDeclaredFunctionName,
      getFunctionName,
      getPropertyFunctionName,
      getPropertyKeyName,
      getReturnedExpression,
      getSingleReturnExpression,
      hasDocumentedExemption,
      isExportedFunction,
      isExportBoundary,
      isForwardedIdentifierParameter,
      isForwardedParameter,
      isForwardedRestParameter,
      isImportedCallee,
      isTautologicalWrapper,
      shouldSkipWrapperCheck,
    },
  };
}
