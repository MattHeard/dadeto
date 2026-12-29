import { expect, jest, test } from '@jest/globals';
import { createJson1Tool } from '../../src/logic/core/local/json1-tool.js';

test('dispatches only JSON1 and preserves the exact output in one text item', () => {
  const invoke = jest.fn(() => 'line one\n"two"');
  const tool = createJson1Tool(invoke);
  const result = tool({ input: '{}', capabilityId: 'other' });
  expect(invoke.mock.calls).toEqual([[{ capabilityId: 'JSON1', input: '{}' }]]);
  expect(result).toEqual({
    content: [
      {
        type: 'text',
        text: JSON.stringify({
          capabilityId: 'JSON1',
          output: 'line one\n"two"',
        }),
      },
    ],
  });
});
