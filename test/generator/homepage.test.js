import { generateBlogOuter } from '../../src/build/generator.js';
import {
  grid,
  panel,
  homepageLayout,
  panelLayout,
} from '../../src/core/build/homepage.js';

test('default homepage keeps the original unwrapped section order', () => {
  const page = generateBlogOuter({ posts: [] });
  expect(page).toEqual(generateBlogOuter({ posts: [] }, homepageLayout));
  expect(page).not.toContain('class="home-grid"');
  expect(
    homepageLayout({ intro: 'a', links: 'b', filters: 'c', posts: 'd' })
  ).toBe('abcd');
});

test('authors can place the feed beside nested selectable panels', () => {
  const page = generateBlogOuter(
    {
      posts: [
        {
          key: 'TEST1',
          title: 'A post',
          publicationDate: '2026-01-01',
          content: [],
        },
      ],
    },
    ({ intro, links, filters, posts }) =>
      intro +
      links +
      filters +
      grid(
        [
          26,
          panel(
            'A & B',
            grid([12, panel('Left', 'one')], [13, panel('Right', 'two')]),
            5
          ),
        ],
        [53, posts]
      )
  );
  expect(page.match(/class="home-grid"/g)).toHaveLength(2);
  expect(page).toContain('--column-cells:53');
  expect(page).toContain('--panel-rows:5');
  expect(page).toContain('A &amp; B');
  expect(page).toContain('>one</div>');
  expect(page.match(/id="TEST1"/g)).toHaveLength(1);
});

test.each([0, -1, 1.5, Infinity, '2ch'])(
  'rejects invalid cell counts %s',
  count => {
    expect(() => grid([count, 'text'])).toThrow(RangeError);
    expect(() => panel('Title', 'text', count)).toThrow(RangeError);
  }
);

test('the panels preset uses the full 80 cells and preserves the controls', () => {
  const page = generateBlogOuter({ posts: [] }, panelLayout);
  expect(page).toContain('--column-cells:39');
  expect(page).toContain('--column-cells:40');
  expect(page).toContain('>About</h2>');
  expect(page).toContain('>Elsewhere</h2>');
  expect(page.match(/data-filter="all"/g)).toHaveLength(1);
});
