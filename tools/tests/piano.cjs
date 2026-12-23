// Uses the piano parts in a browser the way a player does, on the built test page (cd app && npm run build).
//
//   node tools/tests/piano.cjs [part of a check's name]
//
// The window has the size of the iPad Pro 13" in landscape. Every sound that is handed to the browser is written down,
// so the lights can be compared with what is heard. Five checks run at a time, which takes about a minute.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '../../app/dist');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = http.createServer((request, reply) => {
  const file = path.join(ROOT, new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) return void reply.writeHead(404).end();
  reply.writeHead(200, { 'content-type': TYPE[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(reply);
});

const wrong = [];
const checks = {};

/** Runs in the page before anything else: writes down every sound and every light with its time. */
function listen() {
  window.heard = [];
  window.seen = [];
  const at = (ctx, when) => performance.now() + (when - ctx.currentTime) * 1000;
  const note = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function start(when = 0, ...rest) {
    window.heard.push({ time: at(this.context, Math.max(when, this.context.currentTime)), rate: this.playbackRate.value, source: this });
    return note.call(this, when, ...rest);
  };
  window.clicks = [];
  const click = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function start(when = 0) {
    window.clicks.push(when * 1000); // on the clock of the sound, to measure how long a beat takes
    return click.call(this, when);
  };
  const stop = AudioScheduledSourceNode.prototype.stop;
  AudioScheduledSourceNode.prototype.stop = function halt(when) {
    // Taken back before it began.
    const one = window.heard.find((h) => h.source === this);
    if (one && when === undefined) one.gone = true;
    return stop.call(this, when);
  };
  new MutationObserver((changes) => {
    for (const { target } of changes) {
      if (target.classList?.contains('abcjs-note') && target.classList.contains('p-now')) window.seen.push({ time: performance.now(), left: target.classList.contains('p-left'), note: target });
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
}

const check = (name, song, steps, setup) => { checks[name] = { song, steps, setup }; };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

check('the list has all songs', '', async ({ page, equal }) => {
  equal(await page.locator('.demo li').count(), 69, 'songs');
});

check('lights go with the sound', 'jb', async ({ page, button, ok, equal }) => {
  await button('Level 4, Chord');
  for (let i = 0; i < 24; i++) await button('Faster');
  await button('Play');
  await page.waitForFunction(() => window.seen.length > 34, null, { timeout: 25000 });
  const { seen, heard } = await page.evaluate(() => {
    const order = [...document.querySelectorAll('.piano-page .abcjs-note:not(.abcjs-rest)')];
    const right = order.filter((n) => n.classList.contains('abcjs-v0'));
    return { seen: window.seen.map((s) => ({ time: s.time, left: s.left, i: right.indexOf(s.note) })), heard: window.heard.filter((h) => !h.gone).map((h) => h.time) };
  });
  const tune = seen.filter((s) => !s.left);
  equal(tune.map((s) => s.i).join(), tune.map((_, i) => i).join(), 'notes lit in order');
  const starts = [...new Set(heard.map((t) => Math.round(t / 5)))].map((t) => t * 5).sort((a, b) => a - b);
  const off = tune.map((s) => Math.min(...starts.map((t) => Math.abs(t - s.time))));
  ok(Math.max(...off) < 90, `a light was ${Math.round(Math.max(...off))} ms away from its sound`);
});

check('the page turns in time', 'sn', async ({ page, button, ok, equal }) => {
  await button('Level 4, Chord');
  for (let i = 0; i < 40; i++) await button('Faster');
  equal(await page.locator('.piano-line:not(.p-cut)').count(), 2, 'whole lines at the start');
  await button('Play');
  // At every note: its own line is whole and in sight, and so is the one after it.
  const views = await page.evaluate(() => new Promise((done) => {
    const out = [];
    const lines = [...document.querySelectorAll('.piano-line')];
    const frame = document.querySelector('.piano-score');
    const look = () => {
      const lit = document.querySelector('.piano-page .p-now');
      if (lit) {
        const box = frame.getBoundingClientRect();
        const whole = (line) => { const b = line.getBoundingClientRect(); return b.top >= box.top - 3 && b.bottom <= box.bottom + 3; };
        const i = lines.indexOf(lit.closest('.piano-line'));
        // The page turns while the last note of a line still sounds, so that note may be out of sight.
        const last = [...lines[i].querySelectorAll('.abcjs-v0.abcjs-note:not(.abcjs-rest)')].at(-1) === lit;
        out.push({ i, own: last || whole(lines[i]), next: !lines[i + 1] || whole(lines[i + 1]), still: Math.abs(frame.scrollTop - (window.lastTop ?? frame.scrollTop)) < 1 });
        window.lastTop = frame.scrollTop;
      }
      if (document.querySelector('.piano-deck .piano-go').textContent === 'Play') done(out); else setTimeout(look, 60);
    };
    setTimeout(look, 1500);
  }));
  const still = views.filter((v) => v.still);
  ok(new Set(views.map((v) => v.i)).size === 6, `lines played: ${[...new Set(views.map((v) => v.i))]}`);
  ok(still.every((v) => v.own), 'a line that sounded was not whole');
  ok(still.filter((v) => !v.next).length < still.length * 0.1, `the next line was missing in ${still.filter((v) => !v.next).length} of ${still.length} looks`);
});

check('chosen bars go round without a gap', 'jb', async ({ page, button, ok, equal }) => {
  await button('Bar 3');
  await button('Bar 4');
  for (let i = 0; i < 27; i++) await button('Faster');
  equal(await page.locator('.piano-bar[aria-pressed=true]').count(), 2, 'chosen bars');
  await button('Play bars 3–4');
  await page.waitForFunction(() => window.heard.length >= 21, null, { timeout: 20000 });
  equal(await page.locator('.piano-deck .piano-go').textContent(), 'Stop', 'still playing');
  await button('Stop');
  const times = await page.evaluate(() => window.heard.map((h) => h.time).sort((a, b) => a - b).slice(0, 20));
  const rounds = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((i) => times[i] - times[i - 5]);
  const wanted = (8 * 60000) / 180;
  ok(rounds.every((r) => Math.abs(r - wanted) < 12), `a round took ${rounds.map(Math.round)} ms, not ${Math.round(wanted)}`);
  await button('Whole song');
  equal(await page.locator('.piano-bar[aria-pressed=true]').count(), 0, 'bars after Whole song');
});

check('tempo and hands change while it plays', 'jb', async ({ page, button, ok, equal }) => {
  await button('Level 2, One note');
  for (let i = 0; i < 12; i++) await button('Faster');
  await button('Play');
  await page.waitForFunction(() => window.seen.length > 4, null, { timeout: 15000 });
  await page.locator('.piano-who .p-r').click();
  await sleep(700);
  const lit = await page.evaluate(() => { const n = window.seen.length; return new Promise((done) => setTimeout(() => done(window.seen.slice(n).filter((s) => !s.left).length), 1500)); });
  equal(lit, 0, 'lights of the hand that I play');
  await button('Faster');
  await button('Slower');
  await page.locator('.piano-who .p-r').click();
  const more = await page.evaluate(() => { const n = window.seen.length; return new Promise((done) => setTimeout(() => done(window.seen.slice(n).filter((s) => !s.left).length), 1500)); });
  ok(more > 1, 'the right hand did not come back');
  equal(await page.locator('.piano-deck .piano-go').textContent(), 'Stop', 'still playing');
  // The bar that sounds has a ground, and only one of them.
  equal(await page.locator('.piano-bar.p-here').count(), 1, 'bars that sound');
  await button('Stop');
  await page.waitForFunction(() => !document.querySelector('.piano-bar.p-here, .piano-page .p-now'), null, { timeout: 1000 }).catch(() => ok(false, 'lights stay on after Stop'));
});

check('what is changed while the sound loads counts', 'jb', async ({ page, button, ok, slow }) => {
  slow.wait = 900;
  await button('Level 2, One note');
  await button('Play');
  for (let i = 0; i < 12; i++) await button('Faster');
  await page.locator('.piano-who .p-r').click();
  await page.waitForFunction(() => window.clicks.length > 3 && window.heard.length > 1, null, { timeout: 15000 });
  const { clicks, heard } = await page.evaluate(() => ({ clicks: window.clicks.slice(0, 4), heard: window.heard.map((h) => h.time) }));
  ok(Math.abs(clicks[1] - clicks[0] - 500) < 5, `a beat took ${Math.round(clicks[1] - clicks[0])} ms, not 500`);
  ok(heard[1] - heard[0] > 1500, 'the iPad played the hand that is mine');
}, true);

check('a speaker that stands still is waited for', 'jb', async ({ page, button, equal, ok }) => {
  // As in Safari after a phone call: it says that it runs, but its clock stands.
  await page.evaluate(() => {
    const time = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime');
    window.still = true;
    Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { configurable: true, get() { return window.still ? 0 : time.get.call(this); } });
  });
  await button('Play');
  await page.waitForSelector('.piano-trouble', { timeout: 5000 });
  equal(await page.locator('.piano-deck .piano-go').textContent(), 'Stop', 'the main button while it waits');
  await page.evaluate(() => { window.still = false; });
  await page.waitForSelector('.piano-count b.p-on', { timeout: 5000 });
  equal(await page.locator('.piano-trouble').count(), 0, 'messages when the sound is there');
  await button('Stop');
  await page.evaluate(() => { window.still = true; });
  await button('Play');
  await page.waitForSelector('.piano-trouble', { timeout: 5000 });
  await button('Stop');
  equal(await page.locator('.piano-trouble').count(), 0, 'messages after Stop');
  ok(await page.getByRole('button', { name: 'Play', exact: true }).count() === 1, 'no Play after Stop');
});

check('chosen bars on two lines do not turn the page', 'sn', async ({ page, button, equal }) => {
  await button('Level 4, Chord');
  await button('Bar 4');
  await button('Bar 5');
  for (let i = 0; i < 24; i++) await button('Faster');
  await button('Play bars 4–5');
  await page.waitForSelector('.piano-page .p-now', { timeout: 10000 });
  equal(await page.evaluate(() => new Promise((done) => { const frame = document.querySelector('.piano-score'); let turns = 0; frame.addEventListener('scroll', () => { turns++; }); setTimeout(() => done(turns), 6000); })), 0, 'page turns');
});

check('it goes on from the bar where it was stopped', 'jb', async ({ page, button, equal }) => {
  for (let i = 0; i < 30; i++) await button('Faster');
  await button('Play');
  await page.waitForSelector('.piano-bar.p-here[aria-label="Bar 4"]', { timeout: 15000 });
  await button('Stop');
  equal(await page.locator('.piano-deck .piano-go').textContent(), 'Go on', 'the main button');
  await button('Level 2, One note');
  equal(await page.locator('.piano-under p').first().textContent(), 'Bar 4 starts here', 'the text');
  await button('Go on');
  await page.waitForSelector('.piano-bar.p-here', { timeout: 15000 });
  equal(await page.locator('.piano-bar.p-here').getAttribute('aria-label'), 'Bar 4', 'the first bar that sounds');
  await button('Stop');
  await button('From the start');
  equal(await page.locator('.piano-deck .piano-go').textContent(), 'Play', 'the main button after From the start');
});

check('a song counts as played when the player played', 'ts', async ({ page, button, ok, equal }) => {
  // A chord song of two bars goes round eight times. On level 1 the right hand has nothing to play, and no button.
  equal(await page.locator('.piano-who button').count(), 1, 'buttons for hands');
  const played = () => page.evaluate(() => document.documentElement.dataset.played ?? '');
  for (let i = 0; i < 36; i++) await button('Faster');
  await button('Play');
  await page.waitForSelector('.piano-chart .p-here', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('.piano-deck .piano-go').textContent === 'Play', null, { timeout: 30000 });
  ok((await page.evaluate(() => window.heard.length)) === 24, 'it did not go round eight times');
  equal(await played(), '', 'told after listening');
  await page.locator('.piano-who .p-l').click();
  await page.locator('.piano-chart button').first().click();
  await button('Play bar 1');
  await page.waitForSelector('.piano-chart .p-here', { timeout: 10000 });
  await button('Stop');
  equal(await played(), '', 'told after one bar');
});

check('chord names have room', '', async ({ page, equal }) => {
  const charts = await page.$$eval('.demo > section a', (links) => links.map((link) => link.getAttribute('href').slice(1)));
  equal(charts.length, 36, 'chord songs');
  const tight = [];
  for (const id of charts) {
    await page.evaluate((song) => { location.hash = song; }, id);
    await page.waitForSelector('.piano-chart');
    if (await page.evaluate(() => [...document.querySelectorAll('.piano-chart button')].some((bar) => {
      const box = bar.getBoundingClientRect();
      const names = [...bar.querySelectorAll('span')].map((name) => name.getBoundingClientRect());
      return names.some((name, i) => name.left < box.left + 4 || name.right > box.right - 4 || (i && name.left < names[i - 1].right + 6));
    }))) tight.push(id);
  }
  equal(tight.join(), '', 'songs with names that touch');
});

check('the notes stay in place when the music starts', 'am', async ({ page, button, equal }) => {
  await button('Level 3, Two notes');
  const place = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll('.piano-line')].map((l) => l.getBoundingClientRect().top)));
  const before = await place();
  await button('Play');
  await page.waitForSelector('.piano-count b.p-on');
  equal(await place(), before, 'places during the count');
  // The pickup comes on the third beat, after a whole bar. The number is marked in its own bar only.
  equal(await page.locator('.piano-count b.p-entry').count(), 0, 'marks in the first bar of the count');
  await page.waitForSelector('.piano-count b.p-entry');
  equal(await page.locator('.piano-count b.p-entry').textContent(), '3', 'the beat where the pickup begins');
  await page.waitForSelector('.piano-page .p-now', { timeout: 10000 });
  equal(await page.locator('.piano-count b.p-on').textContent(), '3', 'the number that is lit when it begins');
  equal(await place(), before, 'places while it plays');
  await button('Stop');
  equal(await place(), before, 'places afterwards');
});

check('the page stays where it is when the level changes', 'sn', async ({ page, button, equal, ok }) => {
  const top = () => page.evaluate(() => { const frame = document.querySelector('.piano-score').getBoundingClientRect(); return [...document.querySelectorAll('.piano-line:not(.p-cut)')].filter((line) => line.getBoundingClientRect().top >= frame.top - 2)[0]?.querySelector('.piano-bar').getAttribute('aria-label'); });
  await button('Level 4, Chord');
  await button('More below ↓');
  await sleep(700);
  equal(await top(), 'Bar 9', 'the first bar in sight');
  await button('Level 5, Broken chord');
  await sleep(200);
  equal(await top(), 'Bar 9', 'the first bar in sight on another level');
  // A change in the middle of a page turn leaves the page with whole lines too.
  await button('More below ↓');
  await button('Level 4, Chord');
  await sleep(700);
  ok(await page.locator('.piano-line:not(.p-cut)').count() >= 2, 'not two whole lines after a change during a page turn');
  await button('Play');
  await page.waitForSelector('.piano-page .p-now', { timeout: 10000 });
  equal(await top(), 'Bar 1', 'the first bar in sight when it plays from the beginning');
  // Notes that are drawn again while they sound keep their lights.
  await page.setViewportSize({ width: 1376, height: 1032 });
  await sleep(60);
  ok(await page.locator('.piano-page .p-now').count() > 0, 'the lights are gone after a change of the window');
  ok(await page.locator('.piano-bar.p-here').count() === 1, 'the bar that sounds is not shown');
});

check('colour means a hand, and the main button stands out', 'sn', async ({ page, button, equal, ok }) => {
  const colour = (selector, what) => page.evaluate(([one, name]) => getComputedStyle(document.querySelector(one))[name], [selector, what]);
  const BLUE = 'rgb(28, 95, 212)';
  const ORANGE = 'rgb(189, 82, 13)';
  await button('Level 4, Chord');
  equal(await colour('.piano-group.p-left [aria-pressed=true]', 'backgroundColor'), ORANGE, 'the chosen level');
  equal(await colour('.piano-under .p-on.p-r rect', 'fill'), BLUE, 'the key where the right hand starts');
  equal(await colour('.piano-under .p-on.p-l rect', 'fill'), ORANGE, 'a key where the left hand starts');
  equal(await colour('.piano-deck .piano-go', 'backgroundColor'), 'rgb(23, 23, 26)', 'the main button');
  equal(await colour('.piano-top .piano-round', 'borderRadius'), '999px', 'a round button');
  await button('Play');
  await page.waitForSelector('.piano-page .p-now', { timeout: 10000 });
  equal(await colour('.piano-page .p-now:not(.p-left) path', 'fill'), BLUE, 'a note of the right hand');
  equal(await colour('.piano-page .p-now.p-left path', 'fill'), ORANGE, 'a note of the left hand');
  ok(!/, 0\)$|transparent/.test(await colour('.piano-bar.p-here', 'backgroundColor')), 'the bar that sounds has no ground');
  await page.locator('.piano-who .p-r').click();
  equal(await colour('.piano-who .p-r', 'backgroundColor'), BLUE, 'my right hand');
});

check('a pedal presses the main button', 'jb', async ({ page, equal }) => {
  const go = page.locator('.piano-deck .piano-go');
  await page.keyboard.press('PageDown');
  await page.waitForSelector('.piano-count b.p-on');
  equal(await go.textContent(), 'Stop', 'after the pedal');
  await page.keyboard.down('PageDown');
  for (let i = 0; i < 5; i++) await page.keyboard.down('PageDown'); // held: counts once
  await page.keyboard.up('PageDown');
  equal(await go.textContent(), 'Play', 'after a long press');
});

check('stop counts while the sound loads', 'jb', async ({ page, button, equal, slow }) => {
  slow.wait = 1200;
  await button('Play');
  await page.waitForSelector('text=Loading the piano');
  await button('Stop');
  await sleep(2200);
  equal(await page.evaluate(() => window.heard.length), 0, 'sounds');
  equal(await page.locator('.piano-deck .piano-go').textContent(), 'Play', 'the button');
}, true);

check('a sound that cannot be loaded is said, and tried again', 'jb', async ({ page, button, equal, slow }) => {
  slow.fail = true;
  await button('Play');
  await page.waitForSelector('.piano-trouble');
  equal(await page.locator('.piano-deck .piano-go').textContent(), 'Play', 'the button');
  slow.fail = false;
  await button('Play');
  await page.waitForSelector('.piano-page .p-now', { timeout: 10000 });
  equal(await page.locator('.piano-trouble').count(), 0, 'messages');
}, true);

check('the music stops when the app is put away', 'jb', async ({ page, button, equal }) => {
  await button('Play');
  await page.waitForSelector('.piano-count b.p-on');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await sleep(100);
  equal(await page.locator('.piano-deck .piano-go').textContent(), 'Play', 'the button');
});

check('choices are remembered for every song', 'jb', async ({ page, button, equal }) => {
  await button('Level 3, Two notes');
  await button('Words');
  await button('Faster');
  await button('Songs');
  await page.locator('a[href="#oj"]').click();
  equal(await page.locator('.piano-group.p-left [aria-pressed=true]').textContent(), '1', 'level of another song');
  await page.reload();
  await page.evaluate(() => { location.hash = 'jb'; });
  await page.waitForSelector('.piano-group.p-left [aria-label="Level 3, Two notes"][aria-pressed=true]');
  equal(await page.getByRole('button', { name: 'Words' }).getAttribute('aria-pressed'), 'false', 'words');
  equal(await page.locator('.piano-group > span b').textContent(), '76', 'tempo');
});

check('fix a bar, from two misses to three good ones', 'jw', async ({ page, button, ok, equal }) => {
  const ask = page.locator('.piano-say h2');
  const tried = async (answer) => {
    await button('Count me in');
    await page.waitForSelector(`text=${answer}`, { timeout: 15000 });
    await sleep(380);
    await button(answer);
    await sleep(380);
  };
  await button('Level 3, Two notes');
  for (let i = 0; i < 34; i++) await button('Faster');
  await button('Singing tempo');
  for (let i = 0; i < 2; i++) await button('Faster');
  await button('Fix a bar');
  equal(await page.locator('.piano-bar small').count(), 19, 'bars that can be tapped');
  await button('Bar 9');
  await page.waitForSelector('text=Only bar 9');
  equal(await page.locator('.piano-page .piano-line').count(), 1, 'lines');
  await sleep(380); // right after a change a tap counts as the second half of a double tap
  await button('Hear it');
  await page.waitForSelector('.piano-page .p-now');
  await page.waitForSelector('text=Now you');
  await sleep(380);
  // The words "You play" come after the count, never before it, and no light stays on from the iPad's turn.
  await page.evaluate(() => { window.said = []; const look = () => { const h = document.querySelector('.piano-say h2')?.textContent; if (h !== undefined && window.said.at(-1) !== h) window.said.push(h); requestAnimationFrame(look); }; look(); });
  // A double tap on "Count me in" starts, and its second tap does not stop.
  await page.getByRole('button', { name: 'Count me in' }).dblclick();
  await sleep(200);
  equal(await page.getByRole('button', { name: 'Stop' }).count(), 1, 'Stop after a double tap');
  await page.waitForSelector('text=You play', { timeout: 15000 });
  equal(await page.locator('.piano-page .p-now').count(), 0, 'lights while I play');
  await page.waitForSelector('text=Not yet', { timeout: 15000 });
  const said = await page.evaluate(() => window.said);
  equal([...new Set(said.filter((text) => !/^1/.test(text)))].join(), 'Now you,You play,How was it?', 'what was said during a try');
  ok(said.indexOf('You play') > said.indexOf('12'), '"You play" came before the count');
  await sleep(380);
  await button('Not yet');
  equal(await ask.textContent(), 'Once more', 'after one miss');
  await sleep(380);
  await button('Go on');
  await sleep(380);
  await tried('Not yet');
  ok((await ask.textContent()).includes('easier'), 'after two misses');
  equal(await page.getByRole('button', { name: 'Right hand only' }).getAttribute('aria-pressed'), 'true', 'right hand only');
  equal(await page.locator('.piano-page .abcjs-v1').count(), 0, 'notes of the left hand');
  await button('Right hand only');
  await sleep(380);
  for (let i = 0; i < 3; i++) {
    await tried('Yes, that was it');
    if (i < 2) { equal(await page.locator('.piano-dots .p-on').count(), i + 1, 'good ones'); await button('Go on'); await sleep(380); }
  }
  equal(await ask.textContent(), 'Three in a row. Now with the bar before', 'after three good ones');
  await button('Count me in');
  await page.waitForSelector('.piano-foot .piano-go:has-text("Back to the song")', { timeout: 15000 });
  equal(await ask.textContent(), 'Enough for this bar today', 'at the end');
  await sleep(380);
  await page.locator('.piano-foot .piano-go').dblclick();
  await page.waitForSelector('.piano-deck');
  await sleep(100);
  equal(await page.locator('.piano-deck .piano-go').textContent(), 'Play', 'Play after a double tap on "Back to the song"');
  equal(await page.locator('.piano-line:not(.p-cut) [aria-label="Bar 9"]').count(), 1, 'the fixed bar is in sight');
});

check('half of a bar, slowly', 'jb', async ({ page, button, ok, equal }) => {
  await button('Fix a bar');
  await button('Bar 3'); // E, G, C and D
  await sleep(380);
  await button('First half');
  await button('Slower');
  await sleep(380);
  await button('Hear it');
  await page.waitForSelector('text=Now you', { timeout: 15000 });
  // E and G are each one key above their recording, and C has its own. The C belongs to both halves.
  equal(await page.evaluate(() => window.heard.map((h) => h.rate.toFixed(2)).join()), '1.06,1.06,1.00', 'the first half');
  await sleep(380);
  await button('Count me in');
  await page.waitForFunction(() => window.clicks.length > 2, null, { timeout: 8000 });
  const beat = await page.evaluate(() => window.clicks[1] - window.clicks[0]);
  ok(Math.abs(beat - 60000 / 43) < 5, `a slow beat took ${Math.round(beat)} ms, not ${Math.round(60000 / 43)}`);
});

check('a second tap on "Back to the song" does nothing', 'jb', async ({ page, button, equal }) => {
  await button('Fix a bar');
  await button('Bar 3');
  await page.waitForSelector('text=Only bar 3');
  // At the left end, where the app has its own way back.
  const box = await page.getByRole('button', { name: 'Back to the song' }).boundingBox();
  await page.mouse.dblclick(box.x + 40, box.y + box.height / 2);
  await sleep(200);
  equal(await page.locator('.piano-deck').count(), 1, 'the song is still open');
  await sleep(300);
  await button('Songs');
  await page.waitForSelector('.demo li', { timeout: 2000 });
});

check('smaller notes show more, and the choice is kept', 'sn', async ({ page, button, equal, ok }) => {
  const bars = () => page.evaluate(() => document.querySelectorAll('.piano-line:not(.p-cut) .piano-bar').length);
  const smaller = page.getByRole('button', { name: 'Smaller notes, more bars' });
  const larger = page.getByRole('button', { name: 'Larger notes' });
  await button('Level 4, Chord');
  equal(await larger.isDisabled(), true, 'nothing is larger at the start');
  const seen = [await bars()];
  while (!(await smaller.isDisabled())) { await smaller.click(); await sleep(60); seen.push(await bars()); }
  ok(seen.length > 2 && seen.every((n, i) => !i || n > seen[i - 1]), `bars in sight: ${seen}`);
  equal(seen.at(-1), 24, 'bars at the smallest size');
  // Another song opens in the same size, also after the page was closed.
  await button('Songs');
  await page.locator('a[href="#wk"]').click();
  await page.waitForSelector('.piano-line');
  await button('Level 4, Chord');
  await sleep(60);
  const next = await bars();
  ok(next > 8 && next < 32, `bars of the next song: ${next}`);
  await page.reload();
  await page.waitForSelector('.piano-line');
  equal(await bars(), next, 'bars after a new start');
  // While the music plays, the page stays with the bar that sounds and the lights stay on.
  for (let i = 0; i < 20; i++) await button('Faster');
  await button('Play');
  await page.waitForSelector('.piano-bar.p-here[aria-label="Bar 3"]', { timeout: 15000 });
  while (!(await larger.isDisabled())) { await larger.click(); await sleep(60); }
  equal(await bars(), 8, 'bars at the largest size');
  ok(await page.locator('.piano-line:not(.p-cut) .piano-bar.p-here').count() === 1, 'the bar that sounds is out of sight');
  ok(await page.locator('.piano-page .p-now').count() > 0, 'no light after the change');
  await button('Stop');
});

check('a chord chart plays and shows its keys', 'wc', async ({ page, button, equal, ok }) => {
  await button('Level 5, Broken chord');
  equal(await page.locator('.piano-keys .p-on').count(), 4, 'keys of the first chord');
  for (let i = 0; i < 20; i++) await button('Faster');
  await button('Play');
  await page.waitForSelector('.piano-chart .p-here', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('.piano-chart .p-here')?.getAttribute('aria-label') === 'Bar 3, Dm', null, { timeout: 10000 });
  equal(await page.evaluate(() => [...document.querySelectorAll('.piano-keys .p-on')].map((k) => k.dataset.key).sort().join()), '38,62,65,69', 'keys of Dm');
  await button('Stop');
  const n = await page.evaluate(() => window.heard.length);
  await page.locator('.piano-keys [data-key="60"]').click();
  await sleep(200);
  ok((await page.evaluate(() => window.heard.length)) === n + 1, 'a tapped key sounds');
});

(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const address = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const only = process.argv[2];
  const first = 'fix a bar'; // the longest one, so that nobody waits for it at the end
  const names = Object.keys(checks).filter((name) => !only || name.includes(only)).sort((a, b) => Number(b.startsWith(first)) - Number(a.startsWith(first)));
  const run = async (name) => {
    const { song, steps, setup } = checks[name];
    const say = (text) => wrong.push(`${name}: ${text}`);
    const page = await browser.newPage({ viewport: { width: 1376, height: 892 } });
    page.setDefaultTimeout(8000);
    page.on('pageerror', (error) => say(`error ${error.message}`));
    const slow = { wait: 0, fail: false };
    page.on('console', (message) => { if (['error', 'warning'].includes(message.type()) && !slow.fail && !/Failed to load resource/.test(message.text())) say(message.text()); });
    if (setup) await page.route('**/*.mp3', async (route) => { if (slow.fail) return route.abort(); await sleep(slow.wait); return route.continue(); });
    await page.addInitScript(listen);
    try {
      await page.goto(`${address}#${song}`);
      await page.waitForSelector(song ? '.piano-line, .piano-chart' : '.demo li');
      await steps({
        page, slow,
        button: (label) => page.getByRole('button', { name: label, exact: true }).first().click(),
        equal: (is, wanted, what) => { if (is !== wanted) say(`${what}: ${is}, not ${wanted}`); },
        ok: (right, what) => { if (!right) say(what); },
      });
    } catch (error) {
      const line = error.stack.match(/piano\.cjs:(\d+)/)?.[1];
      say(`${error.message.split('\n')[0]} (line ${line})`);
    }
    await page.close();
  };
  // A few at a time, so that a busy machine does not make the music stumble.
  const waiting = [...names];
  await Promise.all(Array.from({ length: 5 }, async () => { while (waiting.length) await run(waiting.shift()); }));
  await browser.close();
  server.close();
  if (wrong.length) { console.log(wrong.join('\n')); process.exit(1); }
  console.log(`${names.length} checks. No problems.`);
})();
