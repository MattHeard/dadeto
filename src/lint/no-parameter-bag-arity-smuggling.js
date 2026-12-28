import { measureArity } from '../logic/core/lint/no-parameter-bag-arity-smuggling.js';

const DEFAULT_MAXIMUM_ARITY = 4;

/**
 * Create the parameter-bag arity rule.
 * @returns {import('eslint').Rule.RuleModule} ESLint rule module.
 */
export default function createNoParameterBagAritySmugglingRule() {
  return {
    meta: {
      schema: [{ type: 'integer', minimum: 1 }],
      docs: {
        description:
          'report transport-only parameter bags that exceed the effective parameter limit',
      },
      type: 'suggestion',
      messages: {
        excessiveEffectiveArity:
          'Function has syntactic arity {{syntacticArity}} and effective arity {{effectiveArity}} (maximum {{maximumArity}}). Decompose the function instead of packing parameters into an object.',
      },
    },
    create(context) {
      const maximumArity = context.options[0] ?? DEFAULT_MAXIMUM_ARITY;

      return {
        /** @param {import('estree').Function} node Function under review. */
        'FunctionDeclaration, FunctionExpression, ArrowFunctionExpression'(
          node
        ) {
          const arity = measureArity(node, (fn, name) => {
            const variable = /** @type {import('eslint').Scope.Variable} */ (
              context.sourceCode.getScope(fn).set.get(name)
            );
            return variable.references;
          });
          if (arity.effectiveArity > maximumArity) {
            context.report({
              node,
              messageId: 'excessiveEffectiveArity',
              data: { ...arity, maximumArity },
            });
          }
        },
      };
    },
  };
}
