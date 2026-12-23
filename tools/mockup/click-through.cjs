// Clicks through the mockup in a browser: every screen, the five parts of the first session, the player,
// and the video and camera examples. They run side by side, on a clock that goes three times as fast.
//
//   node tools/mockup/click-through.cjs [folder for pictures] [width] [height] [light|evening]
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');

const DOCS = path.join(__dirname, '../../docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.png': 'image/png' };
const [, , folder, width = 1376, height = 1032, look = 'light'] = process.argv;
const SPEED = 3;
const problems = [];

const server = http.createServer((req, res) => {
  let file = decodeURIComponent(req.url.split('?')[0]);
  if (file.endsWith('/')) file += 'index.html';
  fs.readFile(path.join(DOCS, path.normalize(file)), (error, body) => {
    if (error) { res.statusCode = 404; res.end(); return; }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(body);
  });
});

/** Opens the mockup on its own page, with a fast clock and a chosen memory, and gives the helpers for clicking. */
async function open(browser, name, memory, hash = 'today') {
  const context = await browser.newContext({ viewport: { width: Number(width), height: Number(height) }, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', (error) => problems.push(`${name}: ${error.message} ${(error.stack ?? '').split('\n')[1] ?? ''}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${name}: ${m.text()}`); });
  await page.addInitScript(({ speed, state }) => {
    if (!sessionStorage.getItem('begun')) { localStorage.setItem('pianoai-mockup', JSON.stringify(state)); sessionStorage.setItem('begun', '1'); }
    const clock = performance.now.bind(performance);
    performance.now = () => clock() * speed;
    const later = window.setTimeout.bind(window);
    window.setTimeout = (f, ms = 0, ...rest) => later(f, ms / speed, ...rest);
    const time = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime');
    Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { get() { return time.get.call(this) * speed; } });
  }, { speed: SPEED, state: { look, ...memory } });
  await page.goto(`http://localhost:${server.address().port}/mockup/#${hash}`);
  await page.waitForSelector('main > *');
  let count = 0;
  return {
    page,
    see: (text) => page.waitForSelector(`text=${text}`),
    tap: async (text) => { const b = page.locator('button:visible', { hasText: text }).first(); await b.waitFor(); await b.click(); },
    /** Presses drawn keys, one after the other. */
    keys: async (...list) => {
      for (const midi of list) {
        const box = await page.locator(`[data-key="${midi}"] rect`).first().boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.9);
        await page.waitForTimeout(60);
      }
    },
    /** Checks that nothing sticks out, and takes a picture if a folder was given. */
    look: async (label) => {
      const over = await page.evaluate(() => {
        const wide = document.documentElement.scrollWidth - innerWidth;
        const stage = document.querySelector(innerWidth > 820 ? '.stage, .player, .split' : '.stage, .player');
        return { wide, tall: stage ? document.documentElement.scrollHeight - innerHeight : 0 };
      });
      if (over.wide > 0) problems.push(`${name}, ${label}: ${over.wide} pixels too wide`);
      if (over.tall > 2) problems.push(`${name}, ${label}: ${over.tall} pixels too tall for one screen`);
      if (folder) await page.screenshot({ path: path.join(folder, `${name}-${String(++count).padStart(2, '0')}-${label}.png`) });
    },
    close: () => context.close(),
  };
}

const RUNS = {
  async screens(browser) {
    const s = await open(browser, 'screens', { song: 'silent', level: 4 });
    for (const hash of ['today', 'songs', 'path', 'learn', 'setup', 'video', 'add', 'guide-sit', 'guide-arm', 'guide-hand', 'guide-soft', 'guide-pedal', 'guide-fingers']) {
      await s.page.evaluate((h) => { location.hash = h; }, hash);
      await s.page.waitForTimeout(200);
      await s.look(hash);
    }
    for (const moment of ['March', 'September', 'December']) {
      await s.page.evaluate(() => { location.hash = 'path'; });
      await s.tap(moment);
      await s.page.evaluate(() => { location.hash = 'today'; });
      await s.page.waitForTimeout(150);
      await s.look(moment.toLowerCase());
    }
    return s;
  },

  async ready(browser) {
    const s = await open(browser, 'part1', {});
    await s.tap('Start, 15');
    await s.see('First, sit well');
    for (const [name, label] of [['Good', 'sit'], ['Too low', 'low'], ['Shoulders up', 'shoulders']]) { await s.tap(name); await s.look(label); }
    await s.tap('I sit well');
    await s.see('One good sound');
    await s.look('one-note');
    await s.tap('Hear it');
    await s.tap('Next');
    await s.see('Echo the rhythm');
    await s.tap('Start');
    await s.page.waitForFunction(() => document.querySelector('#told').textContent === 'You play');
    // Six taps on the beat of the page's own clock.
    await s.page.evaluate(async () => {
      const key = document.querySelector('[data-key="67"]');
      const from = performance.now();
      for (const at of [0, 1, 2, 4, 5, 6]) {
        while (performance.now() < from + (at * 60000) / 76) await new Promise((r) => requestAnimationFrame(r));
        key.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      }
    });
    await s.see('on the beat');
    await s.look('echo');
    await s.tap('Next');
    await s.see('Listen');
    return s;
  },

  async copy(browser) {
    const s = await open(browser, 'part2', { part: 1, done: [0] }, 'session');
    const E = 64; const F = 65; const G = 67; const C = 60; const D = 62;
    const listen = async () => { await s.tap('Listen'); await s.page.waitForTimeout(250); await s.tap('my turn'); await s.see('Your turn'); };
    await s.look('listen');
    await listen();
    await s.look('my-turn');
    await s.keys(E, E, E);
    await s.see('How was it?');
    await s.look('judge');
    await s.tap('Right');
    await s.see('That is it');
    await s.look('verdict');
    await s.tap('Go on');
    await s.see('Now you see it');
    await s.look('on-paper');
    await s.tap('Next bit');
    // The second bit goes wrong first, and then the keys help.
    await listen();
    await s.keys(E, F, C);
    await s.tap('Right');
    await s.see('should be');
    await s.look('wrong');
    await s.tap('Try again');
    await s.see('The keys show you');
    await s.look('help');
    await s.keys(E, G, C);
    await s.tap('Right');
    await s.tap('Go on');
    await s.tap('Next bit');
    for (const bit of [[C, D, E], [E, G, C, D, E]]) {
      await listen();
      await s.keys(...bit);
      await s.tap('Right');
      await s.tap('Go on');
      if (bit.length < 5) await s.tap('Next bit');
    }
    await s.see('That is the whole first line');
    await s.look('whole-line');
    await s.tap('Hear the line');
    await s.page.waitForTimeout(300);
    await s.tap('Done, go on');
    await s.see('Which note does it start on?');
    return s;
  },

  async read(browser) {
    const s = await open(browser, 'part3', { part: 2, done: [0, 1] }, 'session');
    await s.see('Which note does it start on?');
    await s.look('first-note');
    await s.page.locator('button:visible', { hasText: /^E$/ }).first().click();
    await s.see('Look again');
    for (const note of [/^C$/, /^G$/]) { const b = s.page.locator('button:visible', { hasText: note }); if (await b.count()) await b.first().click(); }
    await s.see('Say it: up, down or same');
    await s.look('say-it');
    await s.tap('Show me');
    await s.look('steps');
    await s.tap('Count me in');
    await s.see('Keep going');
    await s.look('reading');
    await s.tap('Stop');
    await s.see('Was that the line?');
    await s.tap('Hear it');
    await s.tap('Another line');
    await s.see('Which note does it start on?');
    return s;
  },

  async song(browser) {
    const s = await open(browser, 'part4', { part: 3, done: [0, 1, 2] }, 'session');
    await s.see('Play the line you learned');
    await s.look('song');
    await s.tap('Count me in');
    await s.page.waitForTimeout(1700);
    await s.look('playing');
    await s.tap('Stop');
    await s.see('Where did it slip?');
    await s.look('slip');
    await s.page.locator('.barhit').nth(2).click();
    await s.see('Only bar 3');
    await s.look('fix');
    for (const last of [false, true]) {
      await s.tap('Count me in');
      await s.see('How was it?');
      await s.tap('Not quite');
      await s.see('One breath');
      if (!last) await s.look('breath');
      await s.tap('Go on');
    }
    await s.see('hard for most beginners');
    await s.look('easier');
    for (let i = 0; i < 3; i++) { await s.tap('Count me in'); await s.see('How was it?'); await s.page.locator('.foot button', { hasText: /^Right$/ }).click(); if (i < 2) await s.tap('Go on'); }
    await s.see('Now with the bar before');
    await s.look('joined');
    await s.tap('Back to the song');
    await s.see('Play the line you learned');
    await s.tap('Count me in');
    await s.page.waitForTimeout(200);
    await s.tap('Stop');
    await s.tap('Nowhere');
    await s.see('Black keys only');
    return s;
  },

  async fun(browser) {
    const s = await open(browser, 'part5', { part: 4, done: [0, 1, 2, 3] }, 'session');
    await s.see('Black keys only');
    await s.look('black-keys');
    await s.tap('Start the music');
    await s.page.waitForTimeout(400);
    await s.tap('Last step');
    await s.see('And the new line, once more');
    await s.look('once-more');
    await s.tap('Finish');
    await s.see('Session 1 is done');
    await s.tap('Tired');
    await s.look('done');
    await s.tap('To Today');
    await s.see('Done for today');
    await s.look('today');
    return s;
  },

  async player(browser) {
    const s = await open(browser, 'player', { song: 'jingle', level: 2 }, 'play');
    await s.look('jingle');
    await s.tap('Play');
    await s.page.waitForSelector('.now');
    await s.look('running');
    await s.tap('Stop');
    await s.page.locator('[data-do="plevel 5"]').click();
    await s.page.locator('.barhit').nth(4).click();
    await s.page.locator('.barhit').nth(5).click();
    await s.see('Play bars 5–6');
    await s.look('two-bars');
    await s.tap('Play bars');
    await s.page.waitForSelector('.now');
    const lit = await s.page.evaluate(() => [...document.querySelectorAll('.abcjs-note.abcjs-v0:not(.abcjs-rest)')].findIndex((n) => n.classList.contains('now')));
    if (lit < 11 || lit > 19) problems.push(`player: bars 5 and 6 light note ${lit + 1}, which is somewhere else`);
    await s.tap('Stop');
    await s.tap('Fix bar 5');
    await s.see('Only bar 5');
    await s.look('fix');
    await s.tap('Back to the song');
    await s.tap('Words');
    await s.look('no-words');
    // A long song turns its own pages.
    await s.page.evaluate(() => { localStorage.setItem('pianoai-mockup', JSON.stringify({ ...JSON.parse(localStorage.getItem('pianoai-mockup')), song: 'an', level: 3 })); });
    await s.page.reload();
    await s.page.waitForSelector('.barhit');
    await s.look('angels');
    await s.tap('Play');
    await s.page.waitForFunction(() => document.querySelector('.music').scrollTop > 60);
    await s.page.waitForTimeout(500);
    await s.look('page-turned');
    await s.tap('Stop');
    // A chord chart.
    await s.page.evaluate(() => { localStorage.setItem('pianoai-mockup', JSON.stringify({ ...JSON.parse(localStorage.getItem('pianoai-mockup')), song: 'hl', level: 3 })); });
    await s.page.reload();
    await s.page.waitForSelector('.chordbar');
    await s.tap('Play');
    await s.page.waitForSelector('.chordbar.go');
    await s.look('chords');
    await s.tap('Stop');
    return s;
  },

  async examples(browser) {
    const s = await open(browser, 'examples', {}, 'video');
    await s.tap('Film 20 seconds');
    await s.see('You first');
    await s.look('video-you-first');
    await s.tap('Mostly');
    await s.see('Level in five of six');
    await s.look('video-answer');
    await s.tap('Save it');
    await s.page.evaluate(() => { location.hash = 'add'; });
    await s.see('Add a song');
    await s.tap('Take photo');
    await s.tap('Another page');
    await s.tap('Read it with Claude');
    await s.see('Is this right?');
    await s.look('import-check');
    await s.page.locator('button:visible', { hasText: /^A$/ }).click();
    await s.tap('Save to my songs');
    await s.page.waitForSelector('#list');
    await s.tap('Swedish');
    await s.look('swedish');
    await s.page.fill('#find', 'nu');
    await s.look('search');
    await s.tap('Nu är det jul igen');
    await s.see('On the list, but not in the mockup yet');
    await s.page.evaluate(() => { location.hash = 'setup'; });
    await s.page.locator('[data-do="logo note"]').click();
    await s.tap('Mockup');
    await s.see('What works in this mockup');
    await s.look('about');
    return s;
  },
};

server.listen(0, async () => {
  const begun = Date.now();
  if (folder) fs.mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await Promise.all(Object.entries(RUNS).map(async ([name, run]) => {
    const from = Date.now();
    try {
      const s = await run(browser);
      await s.close();
      console.log(`${name}: done in ${Math.round((Date.now() - from) / 1000)} s`);
    } catch (error) {
      problems.push(`${name} stopped: ${error.message.split('\n').slice(0, 3).join(' ')} ${(error.stack ?? '').split('\n').find((l) => l.includes('click-through')) ?? ''}`);
    }
  }));
  await browser.close();
  server.close();
  console.log(problems.length ? `${problems.length} problems:\n${[...new Set(problems)].join('\n')}` : `No problems. ${Math.round((Date.now() - begun) / 1000)} s in all.`);
  process.exit(problems.length ? 1 : 0);
});
