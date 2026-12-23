import { createNavbar } from '../../src/core/build/navbar.js';
import { JSDOM } from 'jsdom';
import { initializeHomeLayout } from '../../src/core/browser/homeLayout.js';

const setup = () => {
  const { document } = new JSDOM(`<div id="container">
    ${createNavbar()}
    <article class="entry release-beta" id="hidden"></article>
    <article class="entry" id="a"><h2>Alpha</h2><input></article>
    <article class="entry" id="b"><h2>Beta</h2></article>
    <article class="entry" id="c"></article>
    <footer></footer></div>`).window;
  initializeHomeLayout(document);
  const all = selector => [...document.querySelectorAll(selector)];
  const click = (text, index = 0) =>
    all('button')
      .filter(el => el.textContent === text)
      [index].click();
  const pick = (index, slot = 0) => {
    const select = all('.layout-picker')[slot];
    select.selectedIndex = index;
    select.dispatchEvent(new document.defaultView.Event('change'));
  };
  return { all, click, pick };
};

test('groups Credits and Layout below the view filters', () => {
  const { all } = setup();
  const [actions] = all('[data-account-actions]');
  expect(actions.previousElementSibling.textContent).toBe('acc');
  expect(actions.querySelector('a').textContent).toBe('Credits');
  expect(actions.querySelector('button').textContent).toBe('Layout');
  expect(actions.querySelector('.filter-button')).toBeNull();
});

test('skips other pages and empty feeds', () => {
  for (const html of [
    '',
    createNavbar(),
  ]) {
    const { document } = new JSDOM(html).window;
    initializeHomeLayout(document);
    expect(document.querySelector('.layout-action')).toBeNull();
  }
});

test('split, merge and reset preserve live controls and the original article order', () => {
  const { all, click, pick } = setup();
  const field = all('input')[0];
  field.value = 'unfinished';
  expect(all('.layout-board')).toHaveLength(0);
  click('Layout');
  click('Split');
  expect(all('.layout-column')).toHaveLength(2);
  expect(all('.layout-picker option')).toHaveLength(4);
  pick(1);
  click('+ Panel');
  expect(all('.layout-picker')[0].options[1].disabled).toBe(true);
  pick(3);
  all('.layout-slot summary')[0].click();
  click('Split');
  expect(all('.layout-column')).toHaveLength(3);
  expect(all('.layout-slot details')[1].open).toBe(false);
  click('Merge →');
  click('Merge →');
  expect(all('.layout-column')).toHaveLength(1);
  expect(all('.layout-slot details')[1].open).toBe(false);
  expect(all('#a')).toHaveLength(1);
  click('Done');
  expect(all('.layout-board.editing')).toHaveLength(0);
  click('Layout');
  click('Reset layout');
  expect(all('#container > article').map(el => el.id)).toEqual([
    'hidden',
    'a',
    'b',
    'c',
  ]);
  expect(all('input')[0]).toBe(field);
  expect(field.value).toBe('unfinished');
  click('Layout');
  expect(all('.layout-slot')).toHaveLength(0);
});

test('removing a panel restores feed order and clears only empty rows', () => {
  const { all, click, pick } = setup();
  click('Layout');
  click('+ Row');
  click('+ Row');
  expect(all('.layout-row')).toHaveLength(3);
  click('Remove');
  expect(all('.layout-row')).toHaveLength(2);
  pick(3);
  click('+ Panel');
  pick(1);
  click('Remove');
  click('Remove');
  expect(all('.layout-feed article').map(el => el.id)).toEqual([
    'hidden',
    'a',
    'b',
    'c',
  ]);
  expect(all('.layout-row')).toHaveLength(1);
  click('+ Panel');
  click('Remove');
  expect(all('.layout-feed')).toHaveLength(1);
});
