import { createPermissionAnalysis } from '../logic/core/lint/allow-effects.js';
/**
 * Build a type-aware lint rule without creating compiler programs inside core.
 * @param {typeof import('typescript')} ts Compiler API supplied by the lint boundary.
 * @param {(filename: string, text: string) => import('typescript').Program} programFor Environment-owned compiler provider.
 * @returns {import('eslint').Rule.RuleModule} Explicit stack-frame capability enforcement.
 */
export function createAllowEffectsRule(ts, programFor) {
  return {
    meta: {
      type: 'problem',
      schema: [],
      messages: {
        unowned:
          'AllowEffects must be a direct parameter of this same function, never a captured or stored value.',
        stored:
          'Do not return, store, or reassign AllowEffects; forward the owning parameter explicitly.',
        mint: 'Only external runtime boundaries may obtain a new AllowEffects value.',
        call: "An effectful call must forward this function's explicit AllowEffects parameter as its first argument.",
        compiler:
          'AllowEffects lint could not map this expression to its compiler source.',
      },
    },
    create(context) {
      const program = programFor(context.filename, context.sourceCode.text);
      const source = program.getSourceFile(context.filename);
      if (!source)
        throw new Error(
          'AllowEffects lint requires the current compiler source.'
        );
      const analysis = createPermissionAnalysis(ts, program, source);
      return {
        Identifier(node) {
          const messageId = analysis.identifier(
            /** @type {[number, number]} */ (node.range),
            node.parent?.type === 'MetaProperty'
          );
          if (messageId) context.report({ node, messageId });
        },
        CallExpression(node) {
          for (const messageId of analysis.call(
            /** @type {[number, number]} */ (node.range)
          ))
            context.report({ node, messageId });
        },
      };
    },
  };
}
