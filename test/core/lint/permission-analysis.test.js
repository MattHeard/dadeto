import { expect, test } from '@jest/globals';
import ts from 'typescript';
import { createPermissionAnalysis } from '../../../src/logic/core/lint/allow-effects.js';
import { createAllowEffectsRule } from '../../../src/lint/allow-effects.js';

test('unmapped identifiers fail closed unless they belong to a meta property', () => {
  const reports = [];
  const source = ts.createSourceFile(
    'empty.js',
    '',
    ts.ScriptTarget.Latest,
    true
  );
  const rule = createAllowEffectsRule(ts, () => ({
    getSourceFile: () => source,
    getTypeChecker: () => ({}),
    getSourceFiles: () => [],
  }));
  const visitors = rule.create({
    filename: 'empty.js',
    sourceCode: { text: '' },
    report: report => reports.push(report),
  });
  const node = { type: 'Identifier', range: [1, 2] };
  visitors.Identifier(node);
  visitors.Identifier({ ...node, parent: { type: 'MetaProperty' } });
  expect(reports).toEqual([{ node, messageId: 'compiler' }]);
});

test('match both offsets and prune siblings outside the requested range', () => {
  const source = ts.createSourceFile(
    'calls.js',
    'a(); b(); c();',
    ts.ScriptTarget.Latest,
    true
  );
  const visited = [];
  const api = {
    ...ts,
    forEachChild(node, visit) {
      visited.push(node);
      ts.forEachChild(node, visit);
    },
  };
  const analysis = createPermissionAnalysis(
    api,
    {
      getSourceFiles: () => [],
      getTypeChecker: () => ({ getResolvedSignature: () => undefined }),
    },
    source
  );
  expect(analysis.call([5, 8])).toEqual([]);
  expect(visited).toEqual([
    source,
    source.statements[1],
    source.statements[1].expression,
  ]);
  expect(analysis.call([5, 7])).toEqual(['compiler']);
  expect(analysis.call([6, 8])).toEqual(['compiler']);
  expect(analysis.call([5, 6])).toEqual(['compiler']);
  expect(analysis.call([20, 21])).toEqual(['compiler']);
});

const { FirstAssignment, LastAssignment } = ts.SyntaxKind;
test.each([
  [ts.SyntaxKind.BinaryExpression, FirstAssignment - 1, undefined],
  [ts.SyntaxKind.BinaryExpression, FirstAssignment, 'stored'],
  [ts.SyntaxKind.BinaryExpression, LastAssignment, 'stored'],
  [ts.SyntaxKind.BinaryExpression, LastAssignment + 1, undefined],
  [ts.SyntaxKind.VariableDeclaration, undefined, undefined],
  [ts.SyntaxKind.PropertyAssignment, undefined, undefined],
])(
  'distinguish storage from non-initializer references in syntax %i with operator %s',
  (kind, operator, expected) => {
    const frame = { kind: ts.SyntaxKind.FunctionDeclaration };
    const parent = { kind, operatorToken: { kind: operator }, parent: frame };
    const reference = {
      kind: ts.SyntaxKind.Identifier,
      getStart: () => 1,
      end: 2,
      parent,
    };
    const type = {
      isUnionOrIntersection: () => false,
      getProperties: () => [{ escapedName: 'permission' }],
    };
    const checker = {
      getTypeAtLocation: () => type,
      getSymbolAtLocation: () => ({
        declarations: [
          parent,
          { kind: ts.SyntaxKind.Parameter, parent: frame },
        ],
      }),
    };
    const program = {
      getSourceFiles: () => [
        {
          fileName: '/types/allow-effects.d.ts',
          statements: [{ kind: ts.SyntaxKind.InterfaceDeclaration }],
        },
      ],
      getTypeChecker: () => checker,
    };
    const analysis = createPermissionAnalysis(
      { ...ts, forEachChild: () => undefined },
      program,
      reference
    );
    expect(analysis.identifier([1, 2], false)).toBe(expected);
  }
);
