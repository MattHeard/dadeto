import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const html = readFileSync('src/content/pages/quiz-circuit/index.html', 'utf8');

test('a sample of 60 cards per colour has distinct questions with four choices and locks the reveal', () => {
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
  expect(doc.querySelector('footer div').textContent).toContain(message);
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

/**
 * @returns {object} A fresh game and interaction helpers.
 */
function game() {
  const { window } = new JSDOM(
    html.replace('</script>', 'window.decks=decks</script>'),
    { runScripts: 'dangerously' }
  );
  const find = s => window.document.querySelector(s);
  /**
   *
   * @param {string} name Display name.
   * @param {number} level Selected notch.
   */
  function add(name, level) {
    find('#nickname').value = name;
    find('#level').value = level;
    find('#signup button').click();
    find('#setup').onclose();
  }
  /**
   *
   * @param {boolean} correct Select the right answer.
   * @returns {string} Rating of the displayed question.
   */
  function answer(correct) {
    const deck = window.decks.find(d =>
      d.cards.some(card => card.split('|')[0] === find('h1').textContent)
    );
    const i = deck.cards.findIndex(
      card => card.split('|')[0] === find('h1').textContent
    );
    const right = deck.cards[i].split('|')[1];
    [...find('section').children]
      .find(b => (b.lastChild.textContent === right) === correct)
      .click();
    return deck.levels[i];
  }
  return { window, find, add, answer };
}

test('ring target, corrections, turns, removal and final respect individual levels', () => {
  const { window, find, add, answer } = game();
  add('Blue', 1);
  add('Gold', 5);
  find('#goal').value = 1;
  find('#goal').oninput();
  expect(find('#next').disabled).toBe(true);
  find('section button').click();
  expect(answer(true)).toBe('1');
  expect(find('#claim').hidden).toBe(false);
  find('#claim').click();
  find('#next').click();
  expect(find('#next').disabled).toBe(false);
  find('#next').click();
  for (let n = 0; n < 3; n++) {
    expect(answer(false)).toBe('1');
    find('#next').click();
  }
  expect(find('#scores .active').textContent).toContain('Gold · 0/1');
  find('section button').click();
  expect(answer(false)).toBe('5');
  find('#next').click();
  expect(find('#scores .active').textContent).toContain('Blue · 1/1');
  find('#goal').oninput();
  find('.rings button').click();
  expect(find('#next').disabled).toBe(true);
  find('.row > button:last-of-type').click();
  expect(find('#scores').children).toHaveLength(1);
  expect(find('#scores .active').textContent).toContain('Gold');
  window.close();
});

test('each notch draws only its own cards without repeats and every topic has a credited photo', () => {
  const { window, find, add } = game();
  add('Guest', 1);
  const sources = readFileSync(
    'src/content/pages/quiz-circuit/photos/sources.txt',
    'utf8'
  );
  for (const [index, deck] of window.decks.entries()) {
    expect(deck.levels).toMatch(/^[1-5]{300}$/);
    for (let n = 0; n < 6; n++) {
      const id = index * 6 + n;
      expect(sources).toContain(
        `\n${id} https://commons.wikimedia.org/wiki/File:`
      );
      expect(
        readFileSync(
          `src/content/pages/quiz-circuit/photos/${id}.webp`
        ).toString('ascii', 8, 12)
      ).toBe('WEBP');
    }
    for (const level of '12345') {
      const slider = find('.row input');
      slider.value = level;
      slider.oninput();
      const pool = deck.cards.filter((card, i) => deck.levels[i] === level);
      expect(pool.length).toBe(60);
      const dealt = new Set(pool.map(() => window.drawCard(deck)));
      expect([...dealt].sort()).toEqual([...pool].sort());
    }
  }
  window.close();
});

test('camera crop follows zoom and pan and saves only the small portrait', async () => {
  const { window, find, add } = game();
  add('Guest', 3);
  const dialog = find('#portrait');
  dialog.showModal = () => {
    dialog.open = true;
  };
  dialog.close = () => {
    dialog.open = false;
    dialog.onclose();
  };
  const image = { width: 800, height: 600, close: () => {} };
  window.createImageBitmap = async () => image;
  const canvas = find('canvas');
  let crop;
  canvas.getContext = () => ({
    drawImage: (...args) => {
      crop = args;
    },
  });
  canvas.toDataURL = () => 'data:image/jpeg;base64,YQ==';
  find('.row > button:nth-of-type(2)').click();
  const camera = find('#camera');
  Object.defineProperty(camera, 'files', { value: [{}] });
  await camera.onchange();
  find('#zoom').value = 2;
  find('#panX').value = 100;
  find('fieldset').oninput();
  expect(crop).toEqual([image, 500, 150, 300, 300, 0, 0, 256, 256]);
  find('#saveFace').click();
  expect(find('#scores b').style.backgroundImage).toContain('data:image/jpeg');
  find('.row > button:nth-of-type(2)').click();
  find('#clearFace').click();
  expect(find('#scores b').textContent).toBe('G');
  window.close();
});

/**
 * @returns {object} Camera fixture with recorded draw operations and track stops.
 */
function cameraGame() {
  const { window, find, add } = game();
  add('Guest', 3);
  const dialog = find('#portrait');
  dialog.showModal = () => {
    dialog.open = true;
  };
  dialog.close = () => {
    dialog.open = false;
    dialog.onclose();
  };
  const feed = find('#feed');
  feed.play = async () => feed.onplaying();
  const calls = [];
  const stopped = [];
  const context = {};
  for (const name of [
    'save',
    'beginPath',
    'arc',
    'clip',
    'translate',
    'scale',
    'drawImage',
    'restore',
  ]) {
    context[name] = (...args) => calls.push([name, ...args]);
  }
  find('canvas').getContext = () => context;
  find('canvas').toDataURL = () => 'data:image/jpeg;base64,YQ==';
  const stream = side => {
    const track = {
      stop: () => stopped.push(side),
      getSettings: () => ({ facingMode: side }),
    };
    return { getTracks: () => [track], getVideoTracks: () => [track] };
  };
  window.navigator.mediaDevices = {
    getUserMedia: async options => {
      calls.push(options);
      return stream(options.video.facingMode.ideal);
    },
  };
  const open = () => find('.row > button:nth-of-type(2)').click();
  return { window, find, dialog, feed, calls, stopped, stream, open };
}

test.each([
  [1280, 720, 352, 72],
  [720, 1280, 72, 352],
])(
  'live guide crops %i by %i and releases both cameras',
  async (w, h, x, y) => {
    const { window, find, open, feed, calls, stopped } = cameraGame();
    Object.defineProperties(feed, {
      videoWidth: { value: w },
      videoHeight: { value: h },
    });
    open();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(calls[0]).toEqual({
      video: { facingMode: { ideal: 'user' } },
      audio: false,
    });
    expect(find('#snap').disabled).toBe(false);
    find('#snap').click();
    expect(calls).toContainEqual(['scale', -1, 1]);
    expect(calls).toContainEqual(['arc', 128, 128, 128, 0, 2 * Math.PI]);
    expect(calls).toContainEqual([
      'drawImage',
      feed,
      x,
      y,
      576,
      576,
      0,
      0,
      256,
      256,
    ]);
    expect(stopped).toEqual(['user']);
    expect(find('#result').hidden).toBe(false);
    expect(find('fieldset').hidden).toBe(true);
    await find('#retake').onclick();
    await find('#flip').onclick();
    expect(feed.classList.contains('mirror')).toBe(false);
    expect(stopped).toEqual(['user', 'user']);
    find('#snap').click();
    expect(stopped).toEqual(['user', 'user', 'environment']);
    expect(calls.filter(item => item[0] === 'scale')).toHaveLength(1);
    find('#saveFace').click();
    expect(find('#scores b').style.backgroundImage).toContain(
      'data:image/jpeg'
    );
    window.close();
  }
);

test('closing a pending camera request stops a late stream and denial leaves file input usable', async () => {
  const { window, open, dialog, find, stream, stopped } = cameraGame();
  open();
  dialog.close();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(stopped).toEqual(['user']);
  window.navigator.mediaDevices.getUserMedia = async () => {
    throw new Error('Denied');
  };
  open();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(find('#picker').hidden).toBe(false);
  expect(find('#live').hidden).toBe(true);
  window.navigator.mediaDevices.getUserMedia = async () => stream('user');
  await find('#retry').onclick();
  window.dispatchEvent(new window.Event('pagehide'));
  expect(stopped).toEqual(['user', 'user']);
  expect(find('#feed').srcObject).toBeNull();
  dialog.close();
  window.close();
});

test('the question deadline locks late answers, reveals the solution and passes the turn', () => {
  const { window, find, add, answer } = game();
  let time = 0;
  let tick;
  window.performance.now = () => time;
  window.setInterval = callback => {
    tick = callback;
    return 7;
  };
  window.clearInterval = id => {
    if (id === 7) tick = null;
  };
  add('Ada', 2);
  add('Lin', 3);
  find('section button').click();
  expect(find('#clock').textContent).toBe('30');
  time = 25000;
  tick();
  expect(find('#clock').classList.contains('urgent')).toBe(true);
  time = 30000;
  answer(true);
  expect(find('footer div').textContent).toContain('Time’s up!');
  expect(find('#claim').hidden).toBe(true);
  expect(find('section').textContent).toContain('✓');
  expect(find('section button').disabled).toBe(true);
  expect(tick).toBeNull();
  find('#next').click();
  expect(find('#scores .active').textContent).toContain('Lin');
  find('section button').click();
  expect(find('#clock').textContent).toBe('30');
  find('#next').click();
  expect(tick).toBeNull();
  find('#duration').value = '0';
  find('section button').click();
  expect(find('#clock').hidden).toBe(true);
  expect(tick).toBeNull();
  window.close();
});

test('each final question gets the chosen duration and expires only once', () => {
  const { window, find } = game();
  let time = 0;
  let tick;
  window.performance.now = () => time;
  window.setInterval = callback => {
    tick = callback;
    return 8;
  };
  find('#duration').value = '15';
  find('#next').click();
  for (let n = 1; n <= 3; n++) {
    expect(find('#clock').textContent).toBe('15');
    time += 15100;
    tick();
    tick();
    expect(find('footer div').textContent).toContain(`0 of ${n} correct`);
    if (n < 3) find('#next').click();
  }
  expect(find('#next').textContent).toBe('Finish');
  window.close();
});

/**
 * @param {string} [save] Browser snapshot.
 * @returns {object} A game with working origin storage.
 */
function savedGame(save) {
  const { window } = new JSDOM(html, {
    url: 'https://example.test/quiz-circuit/',
    runScripts: 'dangerously',
    beforeParse(browser) {
      if (save) browser.localStorage.setItem('quiz-circuit-v2', save);
    },
  });
  const get = selector => window.document.querySelector(selector);
  return {
    window,
    get,
    snapshot: () => window.localStorage.getItem('quiz-circuit-v2'),
  };
}

test('pause and reload retain the turn, exact choices, time, final score and rings', () => {
  const first = savedGame();
  const { get } = first;
  let time = 0;
  first.window.performance.now = () => time;
  get('#nickname').value = 'Ada';
  get('#signup button').click();
  get('#goal').value = 1;
  get('#goal').oninput();
  get('.rings button').click();
  get('#next').click();
  get('section button').click();
  const result = get('footer div').textContent;
  get('#next').click();
  const text = get('section').textContent;
  time = 8000;
  get('#pause').click();
  time = 60000;
  get('section button').click();
  expect(get('#pause').textContent).toBe('Resume');
  const second = savedGame(first.snapshot());
  first.window.close();
  expect(second.get('section').textContent).toBe(text);
  expect(second.get('#scores').textContent).toContain('Ada · 1/1');
  expect(second.get('#pause').textContent).toBe('Resume');
  second.get('#pause').click();
  expect(second.get('#clock').textContent).toBe('22');
  second.get('section button').click();
  expect(second.get('footer div').textContent).toContain('of 2 correct');
  expect(result).toContain('of 1 correct');
  const third = savedGame(second.snapshot());
  expect(third.get('footer div').textContent).toBe(
    second.get('footer div').textContent
  );
  third.get('#next').click();
  expect(third.get('#pause').hidden).toBe(false);
  second.window.close();
  third.window.close();
});

test('settings disable persistence and change final, sound, photos and reporting', () => {
  const { window, get, snapshot } = savedGame();
  get('#needed').value = '1';
  get('#pictures').checked = false;
  get('#motion').checked = false;
  get('#sound').checked = false;
  get('#recover').checked = false;
  get('#options').oninput();
  get('#next').click();
  expect(get('#scene').hidden).toBe(true);
  expect(window.document.body.classList.contains('still')).toBe(true);
  get('section button').click();
  expect(get('#next').textContent).toBe('Finish');
  expect(get('#flag').hidden).toBe(false);
  get('#problem').value = 'Check this & that';
  get('#prepare').click();
  const link = new URL(get('#issue').href);
  expect(link.searchParams.get('body')).toContain('Check this & that');
  expect(link.searchParams.get('body')).toContain(get('h1').textContent);
  expect(JSON.parse(snapshot()).game).toBeNull();
  window.close();
});

test('all 1800 prompts have four distinct answers, balanced levels and local photos', () => {
  const { window } = game();
  const prompts = new Set();
  const invalid = [];
  for (const deck of window.decks) {
    expect(deck.cards).toHaveLength(300);
    for (const [index, card] of deck.cards.entries()) {
      const [q, ...answers] = card.split('|');
      if (
        prompts.has(q) ||
        !q ||
        q.includes('#') ||
        answers.length !== 4 ||
        answers.some(a => !a) ||
        new Set(answers).size !== 4 ||
        !(deck.photos[index] >= 0 && deck.photos[index] < 36)
      )
        invalid.push(card);
      prompts.add(q);
    }
  }
  expect(invalid).toEqual([]);
  expect(prompts.size).toBe(1800);
  window.close();
});

test('Cast setup is opt-in and shares visible questions without exposing the answer or camera', async () => {
  const { window, find, add, answer } = game();
  const frames = [];
  const session = {
    sendMessage: async (channel, data) => frames.push([channel, data]),
  };
  const context = {
    setOptions: opts => {
      context.options = opts;
    },
    addEventListener: () => {},
    getCurrentSession: () => context.session,
    requestSession: async () => {
      context.session = session;
    },
  };
  expect(find('script[src]')).toBeNull();
  find('#loadCast').click();
  expect(find('script[src]')).toBeNull();
  window.cast = {
    framework: {
      CastContext: { getInstance: () => context },
      CastContextEventType: { SESSION_STATE_CHANGED: 'change' },
    },
  };
  window.chrome = { cast: { AutoJoinPolicy: { PAGE_SCOPED: 'page' } } };
  find('#castId').value = '1234abcd';
  find('#loadCast').click();
  window.__onGCastApiAvailable(true);
  expect(context.options.receiverApplicationId).toBe('1234ABCD');
  await find('#castNow').onclick();
  add('Guest', 3);
  find('section button').click();
  await Promise.resolve();
  const [channel, state] = frames.at(-1);
  expect(channel).toBe('urn:x-cast:net.mattheard.quiz');
  expect(state.choices).toHaveLength(4);
  expect(state.choices.every(c => c.mark === '')).toBe(true);
  expect(state.scores[0].text).toBe('Guest · 0/6');
  expect(state).not.toHaveProperty('right');
  const tv = new JSDOM(
    readFileSync('src/content/pages/quiz-circuit/receiver.html', 'utf8'),
    { runScripts: 'dangerously' }
  );
  tv.window.display(state);
  expect(tv.window.document.querySelector('h1').textContent).toBe(
    find('h1').textContent
  );
  find('#pause').click();
  await Promise.resolve();
  const paused = frames.at(-1)[1];
  expect(paused.choices).toHaveLength(0);
  expect(paused.photo).toBeNull();
  expect(paused.title).toBe('Paused');
  find('#pause').click();
  answer(true);
  await Promise.resolve();
  tv.window.display(frames.at(-1)[1]);
  expect(tv.window.document.querySelectorAll('.right')).toHaveLength(1);
  tv.window.close();
  window.close();
});

test('undo restores the exact card, current turn, ring and score before a rematch', () => {
  const { window, find, add, answer } = game();
  add('Ada', 1);
  add('Lin', 2);
  find('#goal').value = '1';
  find('#goal').oninput();
  find('#needed').value = '1';
  find('section button').click();
  const question = find('h1').textContent;
  const choices = find('section').textContent;
  answer(false);
  find('#next').click();
  expect(find('#scores .active').textContent).toContain('Lin');
  find('#undo').click();
  expect(find('#scores .active').textContent).toContain('Ada');
  expect(find('h1').textContent).toBe(question);
  expect(find('section').textContent).toBe(choices);
  find('#pause').click();
  answer(true);
  find('#claim').click();
  find('#undo').click();
  expect(find('#scores .active').textContent).toContain('0/1');
  find('#pause').click();
  answer(true);
  find('#claim').click();
  find('#next').click();
  find('#next').click();
  answer(true);
  find('#next').click();
  expect(find('#winner').textContent).toBe('Ada wins!');
  expect(find('#results').textContent).toContain('2/2 correct');
  expect(find('#confetti').children.length).toBeGreaterThan(0);
  expect(window.tvFrame().victory).toBe(true);
  find('#rematch').click();
  expect(find('#celebration').hidden).toBe(true);
  expect(find('#scores .active').textContent).toContain('Ada · 0/1');
  expect(find('#undo').hidden).toBe(true);
  window.close();
});

test('reverse prompts are separated even across alternating difficulty levels', () => {
  const { window } = game();
  for (const deck of window.decks) {
    const recent = [];
    for (let i = 0; i < 200; i++) {
      const card = window.drawCard(deck);
      const fact = deck.facts[deck.indices.get(card)];
      expect(recent).not.toContain(fact);
      recent.push(fact);
      if (recent.length > 16) recent.shift();
    }
  }
  window.close();
});

test('TV QR handshake pairs two browser contexts and transmits only public game state', async () => {
  const source = readFileSync(
    'src/content/pages/quiz-circuit/receiver.html',
    'utf8'
  );
  const tv = new JSDOM(source, {
    url: 'https://example.test/quiz-circuit/receiver.html#tv',
    runScripts: 'dangerously',
  }).window;
  let url;
  tv.qrcode = () => ({
    addData: s => {
      url = s;
    },
    make: () => {},
    createImgTag: () => '<img alt="pair">',
  });
  const endpoints = [];
  class PeerStub {
    constructor() {
      this.handlers = {};
      endpoints.push(this);
    }
    on(event, fn) {
      this.handlers[event] = fn;
    }
    destroy() {
      this.destroyed = true;
    }
  }
  tv.Peer = PeerStub;
  await tv.document.querySelector('#begin').onclick();
  endpoints[0].handlers.open();
  expect(url).toMatch(/#tv=[0-9a-f]{32}\.[0-9a-f]{32}$/);
  const phone = new JSDOM(html, {
    url,
    runScripts: 'dangerously',
    beforeParse(w) {
      w.Peer = PeerStub;
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
      };
    },
  }).window;
  const link = () => ({
    open: true,
    handlers: {},
    on(event, fn) {
      this.handlers[event] = fn;
    },
    close() {
      this.open = false;
    },
  });
  const wrong = link();
  endpoints[0].handlers.connection(wrong);
  wrong.handlers.data({ secret: 'bad' });
  expect(wrong.open).toBe(false);
  const sender = link(),
    receiver = link();
  sender.send = data => receiver.handlers.data(data);
  receiver.send = data => sender.handlers.data(data);
  endpoints[0].handlers.connection(receiver);
  phone.document.querySelector('#pair').click();
  endpoints[1].connect = () => sender;
  endpoints[1].handlers.open();
  sender.handlers.open();
  expect(phone.location.hash).toBe('');
  expect(tv.document.querySelector('#join').hidden).toBe(true);
  phone.document.querySelector('section button').click();
  await Promise.resolve();
  expect(tv.document.querySelector('h1').textContent).toBe(
    phone.document.querySelector('h1').textContent
  );
  expect(tv.document.querySelectorAll('section p')).toHaveLength(4);
  expect(tv.document.querySelectorAll('.right')).toHaveLength(0);
  phone.history.replaceState(null, '', url);
  phone.dispatchEvent(new phone.HashChangeEvent('hashchange'));
  expect(endpoints[1].destroyed).toBe(true);
  phone.document.querySelector('#pair').click();
  phone.document.querySelector('#unpair').click();
  expect(endpoints[2].destroyed).toBe(true);
  phone.close();
  tv.close();
});

test('offline install caches all local questions and photos and excludes other Dadeto pages', async () => {
  const listeners = {},
    scope = 'https://example.test/quiz-circuit/';
  const files = new Map();
  const worker = new JSDOM('', { url: scope, runScripts: 'outside-only' })
    .window;
  worker.registration = { scope };
  worker.caches = {
    open: async () => ({
      addAll: urls => {
        for (const url of urls) {
          const name = url.slice(scope.length) || 'index.html';
          files.set(
            url,
            readFileSync(`src/content/pages/quiz-circuit/${name}`)
          );
        }
      },
      match: url => files.get(url),
    }),
  };
  worker.fetch = async () => {
    throw Error('offline');
  };
  worker.addEventListener = (key, fn) => {
    listeners[key] = fn;
  };
  worker.eval(
    readFileSync('src/content/pages/quiz-circuit/offline.js', 'utf8')
  );
  let ready;
  listeners.install({
    waitUntil: p => {
      ready = p;
    },
  });
  await ready;
  expect(files.size).toBe(41);
  let response;
  const request = url =>
    listeners.fetch({
      request: { method: 'GET', url },
      respondWith: p => {
        response = p;
      },
    });
  request('https://example.test/other/');
  expect(response).toBeUndefined();
  request(scope);
  expect(String(await response)).toContain('Quiz Circuit');
  request(`${scope}photos/35.webp`);
  expect((await response).toString('ascii', 8, 12)).toBe('WEBP');
  worker.close();
});
