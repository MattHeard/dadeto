import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const html = readFileSync('src/content/pages/quiz-circuit/index.html', 'utf8');

test('each colour deals 60 distinct questions with four choices and locks the reveal', () => {
  const { window } = new JSDOM(html, { runScripts: 'dangerously' });
  const doc = window.document;
  expect(doc.querySelector('#fullscreen').hidden).toBe(true);
  const cards = new Set();
  for (let i = 0; i < 6; i++) {
    for (let n = 0; n < 60; n++) {
      doc.querySelectorAll('section button')[i].click();
      cards.add(doc.querySelector('h1').textContent);
      const choices = [...doc.querySelectorAll('section button')];
      expect(new Set(choices.map(b => b.lastChild.textContent)).size).toBe(4);
      choices[0].click();
      expect(choices.filter(b => b.textContent.includes('✓'))).toHaveLength(1);
      expect(choices.every(b => b.disabled)).toBe(true);
      doc.querySelector('footer button').click();
    }
  }
  expect(cards.size).toBe(360);
  window.close();
});

test.each([
  [true, 'You win!'],
  [false, 'Try again'],
])('final uses best of five with last answer %s', (win, message) => {
  const { window } = new JSDOM(
    html.replace('</script>', 'window.bank=decks.flatMap(d=>d.cards)</script>'),
    { runScripts: 'dangerously' }
  );
  const doc = window.document;
  const next = doc.querySelector('footer button');
  next.click();
  for (const correct of [true, false, true, false, win]) {
    const question = doc.querySelector('h1').textContent;
    const right = window.bank
      .find(card => card.split('|')[0] === question)
      .split('|')[1];
    const buttons = [...doc.querySelectorAll('section button')];
    buttons.find(b => (b.lastChild.textContent === right) === correct).click();
    if (next.textContent !== 'Finish') next.click();
  }
  expect(doc.querySelector('div').textContent).toContain(message);
  next.click();
  expect(doc.querySelectorAll('section button')).toHaveLength(6);
  window.close();
});

test('fullscreen follows browser changes and preserves the current question', async () => {
  const { window } = new JSDOM(html, {
    runScripts: 'dangerously',
    beforeParse(browser) {
      browser.document.fullscreenEnabled = true;
      browser.Element.prototype.requestFullscreen = function () {
        browser.document.fullscreenElement = this;
        browser.document.dispatchEvent(new browser.Event('fullscreenchange'));
      };
    },
  });
  const doc = window.document;
  const toggle = doc.querySelector('#fullscreen');
  expect(toggle.hidden).toBe(false);
  doc.querySelector('section button').click();
  const choice = doc.querySelector('section button');
  doc.exitFullscreen = () => {
    doc.fullscreenElement = null;
    doc.dispatchEvent(new window.Event('fullscreenchange'));
  };
  toggle.click();
  expect(doc.fullscreenElement).toBe(doc.documentElement);
  expect(toggle.textContent).toBe('Exit fullscreen');
  doc.exitFullscreen();
  expect(toggle.textContent).toBe('Fullscreen');
  toggle.click();
  toggle.click();
  expect(doc.fullscreenElement).toBeNull();
  doc.documentElement.requestFullscreen = () =>
    Promise.reject(new Error('Denied'));
  await toggle.onclick();
  expect(doc.querySelector('#notice').textContent).toContain('Try again');
  expect(doc.querySelector('section button')).toBe(choice);
  window.close();
});
