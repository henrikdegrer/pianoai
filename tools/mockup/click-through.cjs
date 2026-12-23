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
    // Buttons that have just come do not listen for a moment, so that a double tap does no harm.
    tap: async (text) => { const b = page.locator('button:visible', { hasText: text }).first(); await b.waitFor(); await page.waitForTimeout(130); await b.click(); },
    go: async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(180); },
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

const YES = 'Yes, that was it';
const RUNS = {
  async screens(browser) {
    const s = await open(browser, 'screens', { song: 'silent', level: 4 });
    for (const hash of ['today', 'songs', 'path', 'learn', 'setup', 'video', 'add', 'guide-sit', 'guide-arm', 'guide-hand', 'guide-soft', 'guide-pedal', 'guide-fingers']) {
      await s.go(hash);
      await s.look(hash);
    }
    for (const moment of ['March', 'September', 'December']) {
      await s.go('path');
      await s.tap(moment);
      await s.look(`path-${moment.toLowerCase()}`);
      await s.go('today');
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
    await s.see('Your right hand first');
    await s.look('hand');
    // A double tap must not skip the next step.
    await s.page.waitForTimeout(200); // the first tap must not come too soon after the step was drawn
    await s.page.evaluate(() => new Promise((done) => {
      const at = document.querySelector('.foot .go').getBoundingClientRect();
      const tap = () => document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2).click();
      // The second tap comes the moment the new button is there, however busy the machine is.
      new MutationObserver((_, watch) => {
        if (document.querySelector('#ask')?.textContent !== 'One good sound') return;
        watch.disconnect();
        tap();
        done();
      }).observe(document.querySelector('#main'), { childList: true, subtree: true });
      tap();
    }));
    await s.page.waitForTimeout(100);
    await s.see('One good sound');
    await s.look('one-note');
    await s.tap('Hear it');
    await s.see('No sound?');
    await s.tap('Next');
    await s.see('Echo the rhythm');
    await s.look('echo');
    await s.tap('Start');
    await s.page.waitForSelector('.ask .count');
    await s.look('count');
    await s.page.waitForFunction(() => document.querySelector('#ask').textContent === 'You play');
    // Six taps on the beat of the page's own clock.
    await s.page.evaluate(async () => {
      const key = document.querySelector('[data-key="67"]');
      const from = performance.now();
      for (const at of [0, 1, 2, 4, 5, 6]) {
        while (performance.now() < from + (at * 60000) / 76) await new Promise((r) => requestAnimationFrame(r));
        key.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      }
    });
    // The player judges first. On a busy machine these taps come late, and then the answer is another one.
    await s.see('How was it?');
    await s.tap(YES);
    await s.page.waitForFunction(() => /on the beat|right rhythm|clicks yet/.test(document.querySelector('#ask').textContent));
    await s.look('echo-done');
    await s.tap('Next');
    await s.see('1 of 4');
    return s;
  },

  async copy(browser) {
    const s = await open(browser, 'part2', { part: 1, done: [0] }, 'session');
    const E = 64; const F = 65; const G = 67; const C = 60;
    const turn = async () => { await s.tap('my turn'); await s.see('Your turn'); };
    await s.look('listen');
    await s.tap('Listen');
    await s.see('time 1 of 3');
    await s.look('hearing');
    await turn();
    await s.look('my-turn');
    // The right notes an octave too high, and then right.
    await s.keys(E + 12, E + 12, E + 12);
    await s.see('How was it?');
    await s.tap(YES);
    await s.see('too high on the piano');
    await s.look('octave');
    await s.tap('Try again');
    await s.see('That is normal');
    await s.tap('My turn');
    await s.see('Play E, E, E');
    await s.keys(E, E, E);
    await s.tap(YES);
    await s.see('Your ear was right');
    await s.look('verdict');
    await s.tap('Go on');
    await s.see('Now you see it');
    await s.look('on-paper');
    await s.tap('Next bit');
    // A wrong note, then a miss without keys, then only the first two notes, then all of it.
    await turn();
    await s.keys(E, F, C);
    await s.tap(YES);
    await s.see('should be G');
    await s.look('wrong');
    await s.tap('Try again');
    await s.tap('My turn');
    await s.see('Play E, G, C');
    await s.look('help');
    await s.tap('Not yet');
    await s.see('Only the first two notes');
    await s.tap('My turn');
    await s.see('Play E, G. ');
    await s.look('two-notes');
    await s.tap(YES);
    await s.see('Good. Now all of it');
    await s.tap('My turn');
    await s.see('Play E, G, C');
    await s.keys(E, G, C);
    await s.tap(YES);
    await s.tap('Go on');
    await s.see('Now you see it');
    await s.tap('Next bit');
    // Four misses lead to an honest way out.
    await turn();
    for (let i = 0; i < 3; i++) { await s.tap('Not yet'); await s.tap('My turn'); await s.see('Your turn'); }
    await s.tap('Not yet');
    await s.see('Leave this bit for today');
    await s.look('leave-it');
    await s.tap('Go on');
    await s.see('Now you see it');
    await s.tap('Next bit');
    await turn();
    await s.tap(YES);
    await s.see('That is the whole first line');
    await s.look('whole-line');
    await s.tap('Hear the line');
    await s.page.waitForTimeout(300);
    await s.tap('Done, go on');
    await s.see('Which note does it start on?');
    // Back leads to the last bit, and the notes are still there.
    await s.tap('Back');
    await s.see('4 of 4');
    const shown = await s.page.locator('.abcjs-note:not(.veil)').count();
    if (shown < 11) problems.push(`part2: after Back only ${shown} notes are on the paper`);
    return s;
  },

  async read(browser) {
    const s = await open(browser, 'part3', { part: 2, done: [0, 1] }, 'session');
    await s.see('Which note does it start on?');
    await s.look('first-note');
    await s.page.locator('.foot button', { hasText: /^E$/ }).click();
    await s.see('Look again');
    await s.look('look-again');
    for (const note of [/^C$/, /^G$/]) { const b = s.page.locator('.foot button', { hasText: note }); if (await b.count()) { await s.page.waitForTimeout(130); await b.first().click(); } }
    await s.see('Say it: up, down or same');
    await s.tap('Show me');
    await s.look('steps');
    await s.tap('Slower');
    await s.see('Faster');
    await s.tap('Count me in');
    await s.page.waitForSelector('.ask .count');
    await s.look('count');
    await s.see('You play');
    await s.tap('Stop');
    await s.see('Was that the line?');
    await s.look('compare');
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
    await s.page.waitForSelector('.ask .count');
    await s.look('count');
    await s.see('You play');
    await s.look('playing');
    await s.see('Where did it go wrong?');
    await s.look('where');
    await s.page.locator('.barhit').nth(2).click();
    await s.see('Only bar 3');
    await s.look('fix');
    await s.tap('Back to the song');
    await s.see('Play the line you learned');
    await s.tap('Slower');
    await s.tap('Count me in');
    await s.see('Where did it go wrong?');
    await s.tap('Nowhere');
    await s.see('Black keys only');
    return s;
  },

  async ladder(browser) {
    const s = await open(browser, 'ladder', { song: 'jingle', level: 1 }, 'play');
    await s.page.locator('.barhit').nth(2).click();
    await s.tap('Fix bar 3');
    await s.see('Only bar 3');
    // The breath ends by itself after five seconds, which is less than two on this clock.
    const on = async () => { await s.page.waitForTimeout(130); await s.page.evaluate(() => [...document.querySelectorAll('.foot button')].find((b) => b.textContent === 'Go on')?.click()); };
    const go = async (answer) => { await s.tap('Count me in'); await s.see('How was it?'); await s.tap(answer); };
    await go('Not yet');
    await s.see('One breath');
    await s.look('breath');
    await on();
    await go('Not yet');
    await s.see('So we make it easier');
    await on();
    await s.look('easier');
    // Two good ones on the first half, two on the second, and only then the whole bar counts.
    await go(YES); await on(); await go(YES); await s.see('A step harder'); await on();
    await s.look('second-half');
    await go(YES); await on(); await go(YES); await s.see('Now the whole bar again'); await on();
    if (await s.page.locator('.dots .heard').count()) problems.push('ladder: the easy version was counted as the whole bar');
    for (let i = 0; i < 3; i++) { await go(YES); if (i < 2) await on(); }
    await s.see('Now with the bar before');
    await s.look('joined');
    await s.tap('Back to the song');
    await s.page.waitForSelector('.barhit');
    return s;
  },

  /** Faults that were found once, so that they do not come back. */
  async repairs(browser) {
    const s = await open(browser, 'repairs', { song: 'silent', level: 2, part: 1, done: [0] });
    const sounding = () => s.page.evaluate(async () => (await import(new URL('ui.js', location.href.split('#')[0]).href)).piano.live.size);
    // Two quick taps on "Listen to the song" start it and stop it again.
    await s.page.evaluate(() => { const b = document.querySelector('[data-do="hear"]'); b.click(); b.click(); });
    await s.page.waitForTimeout(900);
    if (await sounding()) problems.push('repairs: "Listen to the song" tapped twice still plays');
    // One touch of a drawn key is only a try, and no answer.
    await s.go('session');
    await s.tap('Listen');
    await s.tap('my turn');
    await s.see('Your turn');
    await s.keys(64);
    await s.tap(YES);
    await s.see('Now you see it');
    // The hands are shown for the bar that is chosen, and rounds follow each other in time.
    await s.go('play');
    await s.page.waitForSelector('.barhit');
    await s.page.evaluate(async () => {
      const { piano } = await import(new URL('ui.js', location.href.split('#')[0]).href);
      const real = piano.note.bind(piano);
      window.low = [];
      piano.note = (midi, when, ...rest) => { if (midi < 60) window.low.push(when); return real(midi, when, ...rest); };
      document.querySelector('[data-do="bar 16"]').click();
    });
    await s.see('Bar 17 starts here');
    await s.tap('Play bar 17');
    await s.page.waitForFunction(() => window.low.length >= 4, null, { timeout: 25000 });
    const rounds = await s.page.evaluate(() => window.low.slice(0, 4).map((w, i, all) => (i ? w - all[i - 1] : 0)).slice(1));
    if (Math.max(...rounds) - Math.min(...rounds) > 0.01) problems.push(`repairs: the rounds are not in time: ${rounds.map((r) => r.toFixed(3))}`);
    await s.tap('Stop');
    await s.tap('Whole song');
    await s.see('Your hands start here');
    // A tempo changed during the count starts the count again, and the pedal answers the window at the end.
    await s.tap('Play');
    await s.page.waitForSelector('#count:not([hidden])');
    await s.page.evaluate(() => { window.low = []; document.querySelector('[data-do="tempo 4"]').click(); });
    await s.page.waitForTimeout(150);
    if (!(await s.page.isVisible('#count'))) problems.push('repairs: a new tempo during the count skips the count');
    await s.tap('Stop');
    await s.page.evaluate(() => { const box = document.querySelector('#about'); box.innerHTML = '<button class="go" data-do="close">Decide tomorrow</button>'; box.showModal(); });
    await s.page.keyboard.press('PageDown');
    if (await s.page.isVisible('#about')) problems.push('repairs: the pedal does not answer the window');
    if ((await s.page.textContent('#playbutton')) !== 'Play') problems.push('repairs: the pedal starts music behind the window');
    // On level 1 the left hand rests, so there is nothing to choose for it.
    await s.page.click('[data-do="plevel 1"]');
    if (await s.page.isVisible('.who .l')) problems.push('repairs: level 1 offers the left hand');
    // A finished Copy starts from its first bit again.
    await s.page.evaluate(async () => { const { state, save } = await import(new URL('ui.js', location.href.split('#')[0]).href); Object.assign(state, { done: [0, 1], bit: 3, part: 2 }); save(); });
    await s.go('today');
    await s.page.click('[data-do="start 1"]');
    await s.see('1 of 4');
    return s;
  },

  async quick(browser) {
    const s = await open(browser, 'part4b', { part: 3, done: [0, 1, 2] }, 'session');
    await s.tap('Count me in');
    await s.see('Where did it go wrong?');
    await s.tap('Nowhere');
    await s.see('Once more, a little faster?');
    await s.look('faster');
    await s.tap('Next part');
    await s.see('Black keys only');
    // The numbers at the top lead to any part.
    await s.tap('2');
    await s.see('1 of 4');
    await s.page.reload();
    await s.see('1 of 4');
    await s.tap('Leave');
    await s.see('Go on,');
    await s.look('today-open');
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
    await s.tap('Yes, put the key in place');
    await s.see('your first black key is in place');
    await s.tap('Tired');
    await s.look('done');
    await s.page.reload();
    await s.see('Done for today');
    await s.look('today');
    await s.go('path');
    await s.see('1 so far');
    await s.go('today');
    // Playing one part again must not undo the finished session.
    await s.page.locator('.part').nth(4).click();
    await s.see('Black keys only');
    await s.tap('Leave');
    await s.see('Done for today');
    return s;
  },

  async short(browser) {
    const s = await open(browser, 'short', {});
    await s.tap('Only 5 minutes');
    await s.tap('I sit well');
    await s.tap('Next');
    await s.see('One good sound');
    await s.tap('Next');
    await s.see('1 of 4');
    await s.tap('Listen');
    for (let i = 0; i < 4; i++) { await s.tap('my turn'); await s.see('Your turn'); await s.tap(YES); if (i < 3) await s.tap('Next bit'); }
    await s.tap('Done, go on');
    await s.see('And the new line, once more');
    await s.tap('Finish');
    await s.see('That is enough for today');
    await s.look('enough');
    await s.tap('Stop here');
    await s.see('Go on,');
    return s;
  },

  async player(browser) {
    const s = await open(browser, 'player', { song: 'jingle', level: 2 }, 'play');
    const song = async (id, level) => {
      await s.page.evaluate(([i, l]) => { localStorage.setItem('pianoai-mockup', JSON.stringify({ ...JSON.parse(localStorage.getItem('pianoai-mockup')), song: i, level: l })); }, [id, level]);
      await s.page.reload();
      await s.page.waitForSelector('.barhit, .chordbar');
      await s.page.waitForTimeout(120);
    };
    await s.look('jingle');
    await s.tap('Play');
    await s.page.waitForSelector('.topcount .count');
    await s.look('count');
    await s.page.waitForSelector('.now');
    await s.look('running');
    // A new tempo goes on from the bar that sounds.
    await s.page.locator('[data-do="tempo -4"]').click();
    await s.page.waitForTimeout(300);
    if (!(await s.page.locator('.now').count())) problems.push('player: the music stopped after a new tempo');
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
    await s.tap('Fix a bar');
    await s.look('tap-the-bar');
    await s.page.locator('.barhit').nth(1).click();
    await s.see('Only bar 2');
    await s.tap('Back to the song');
    await s.tap('Words');
    await s.look('no-words');
    // A song with a pickup: the first bar is fixed without it.
    await song('am', 2);
    await s.look('away');
    await s.page.locator('.barhit').nth(0).click();
    await s.tap('Fix bar 1');
    await s.see('Only bar 1');
    const notes = await s.page.locator('.abcjs-note.abcjs-v0:not(.abcjs-rest)').count();
    if (notes !== 3) problems.push(`player: bar 1 of Away in a Manger shows ${notes} notes, not 3`);
    await s.tap('Back to the song');
    return s;
  },

  async pages(browser) {
    const s = await open(browser, 'pages', { song: 'an', level: 3 }, 'play');
    await s.look('angels');
    const y = () => s.page.evaluate(() => document.querySelector('.music').scrollTop);
    await s.tap('More below');
    await s.page.waitForTimeout(700);
    if ((await y()) < 60) problems.push('pages: “More below” does not turn the page');
    await s.look('more');
    await s.page.evaluate(() => { document.querySelector('.music').scrollTop = 0; });
    await s.tap('Play');
    await s.page.waitForFunction(() => document.querySelector('.music').scrollTop > 60);
    await s.page.waitForTimeout(500);
    await s.look('page-turned');
    await s.tap('Stop');
    await s.page.evaluate(() => { localStorage.setItem('pianoai-mockup', JSON.stringify({ ...JSON.parse(localStorage.getItem('pianoai-mockup')), song: 'hl', level: 1 })); });
    await s.page.reload();
    await s.page.waitForSelector('.chordbar');
    const keys = await s.page.locator('#under .on').count();
    if (keys !== 1) problems.push(`pages: the bass level of a chord chart lights ${keys} keys, not 1`);
    await s.page.locator('[data-do="plevel 3"]').click();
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
    await s.go('add');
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
    for (const [text, title] of [['stilla natt', 'Silent Night'], ['BJALLER', 'Jingle Bells'], ['ode till', 'Ode to Joy'], ['cottrau', 'Sankta Lucia']]) {
      await s.page.fill('#find', text);
      if ((await s.page.locator('#list button').count()) !== 1 || !(await s.page.textContent('#list button')).includes(title)) problems.push(`examples: “${text}” does not find ${title}`);
    }
    await s.look('search');
    await s.page.fill('#find', 'juleljus');
    await s.tap('Nu tändas tusen juleljus');
    await s.see('On the list, but not in the mockup yet');
    await s.page.fill('#find', 'jul igen');
    await s.tap('Nu är det jul igen');
    await s.page.waitForSelector('#preview svg');
    await s.look('jul-igen');
    await s.go('setup');
    await s.page.locator('[data-do="logo hands"]').click();
    await s.look('logo');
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
