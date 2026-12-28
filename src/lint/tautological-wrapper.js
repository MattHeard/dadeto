import { createWrapperAnalysis } from '../logic/core/lint/tautological-wrapper.js';
import {
  getPropertyKeyName,
  readComment,
} from '../logic/boundary/lint/wrapper-metadata.js';

/** @typedef {import('../logic/core/lint/tautological-wrapper.js').WrapperFunctionNode} WrapperFunctionNode */
const { isTautologicalWrapper } = createWrapperAnalysis(
  getPropertyKeyName,
  readComment
);
/**
 * Flag functions that only forward their inputs unchanged to another function.
 * @type {import('eslint').Rule.RuleModule}
 */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow wrapper functions that only forward their inputs unchanged.',
    },
    schema: [],
    messages: {
      tautologicalWrapper:
        'This function only forwards its inputs unchanged. Inline it, add real logic, or document an exemption if it is a public API boundary.',
    },
  },
  create(context) {
    /** @type {Set<string>} */
    const importNames = new Set();

    return {
      /** @param {import('estree').ImportDeclaration} node Import declaration. */
      ImportDeclaration(node) {
        node.specifiers.forEach(specifier => {
          importNames.add(specifier.local.name);
        });
      },

      /** @param {WrapperFunctionNode} node Function-like node. */
      'FunctionDeclaration, FunctionExpression, ArrowFunctionExpression'(node) {
        if (isTautologicalWrapper(node, context.sourceCode, importNames)) {
          context.report({ node, messageId: 'tautologicalWrapper' });
        }
      },
    };
  },
};
