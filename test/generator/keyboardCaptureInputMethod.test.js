import { describe, expect, it } from '@jest/globals';
import { generateBlogOuter } from '../../src/build/generator.js';

describe('keyboard capture input method', () => {
  it('renders keyboard capture as a selectable input method', () => {
    const html = generateBlogOuter({
      posts: [
        {
          key: 'keyboard',
          title: 'Keyboard',
          publicationDate: '2026-01-01',
          toy: {
            modulePath: 'keyboard.js',
            functionName: 'capture',
            defaultInputMethod: 'keyboard-capture',
          },
        },
      ],
    });
    expect(html).toContain(
      '<option value="keyboard-capture" selected>Keyboard capture</option>'
    );
  });
});
