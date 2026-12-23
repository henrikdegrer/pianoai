// Runs the listening test page in a browser, with recorded piano in place of the microphone.
//
//   node tools/listening/check.mjs      (first, to fetch the recordings)
//   node tools/listening/browser.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const DOCS = path.join(__dirname, '../../docs');
const SAMPLES = path.join(os.tmpdir(), 'pianoai-samples', 'tonejs_instrument_piano_mp3_1_1_2');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
// How many of each round to play; the rest are skipped to keep the run short.
const PLAYED = { single: 9, chords: 3, both: 3, pedal: 2 };

const server = http.createServer((req, res) => {
  let file = decodeURIComponent(req.url.split('?')[0]);
  if (file.endsWith('/')) file += 'index.html';
  fs.readFile(path.join(DOCS, path.normalize(file)), (error, body) => {
    if (error) { res.statusCode = 404; res.end(); return; }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(body);
  });
});

function fail(message) { console.error(`FAILED: ${message}`); process.exit(1); }

server.listen(0, async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1376, height: 1032 } });
  page.on('pageerror', (error) => fail(error.message));
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = (window.fakeRoom = new AudioContext({ sampleRate: 48000 }));
      const out = (window.fakeMic = ctx.createMediaStreamDestination());
      const hiss = ctx.createBuffer(1, 48000, 48000);
      hiss.getChannelData(0).forEach((_, i, x) => { x[i] = (Math.random() - 0.5) * 0.002; });
      const source = ctx.createBufferSource();
      source.buffer = hiss;
      source.loop = true;
      source.connect(out);
      source.start();
      return out.stream;
    };
    window.playNotes = (notes) => {
      for (const m of notes) {
        const x = new Float32Array(Uint8Array.from(atob(window.recorded[m]), (c) => c.charCodeAt(0)).buffer);
        const buffer = window.fakeRoom.createBuffer(1, x.length, 48000);
        buffer.copyToChannel(x, 0);
        const source = window.fakeRoom.createBufferSource();
        const gain = window.fakeRoom.createGain();
        const now = window.fakeRoom.currentTime;
        source.buffer = buffer;
        gain.gain.setValueAtTime(0.35, now);
        gain.gain.setValueAtTime(0.35, now + 0.7);
        gain.gain.linearRampToValueAtTime(0, now + 0.8);
        source.connect(gain).connect(window.fakeMic);
        source.start(now);
        source.stop(now + 0.9);
      }
    };
  });
  await page.goto(`http://localhost:${server.address().port}/listen/`);
  const recorded = {};
  for (let m = 48; m <= 76; m++) recorded[m] = fs.readFileSync(path.join(SAMPLES, `${m}.f32`)).subarray(0, 4 * 57600).toString('base64');
  await page.evaluate((data) => { window.recorded = data; }, recorded);
  await page.click('#go');

  const at = (item) => page.waitForFunction((want) => document.getElementById('play').dataset.item === want, item, { timeout: 8000 });
  for (const [round, played] of Object.entries(PLAYED)) {
    await page.waitForSelector('#btGo', { state: 'visible', timeout: 15000 });
    await page.click('#btGo');
    for (let i = 0; ; i++) {
      await at(`${round}:${i}`);
      const [done, all] = (await page.textContent('#count')).split(' of ').map(Number);
      if (i >= played) {
        await page.click('#skip');
      } else {
        await page.waitForTimeout(200);
        const notes = await page.evaluate(() => [...document.querySelectorAll('#keys .l, #keys .r')].map((key) => {
          const x = Number(key.getAttribute('x'));
          const white = Math.round((key.classList.contains('w') ? x - 1 : x - 35) / 50);
          return 48 + 12 * Math.floor(white / 7) + [0, 2, 4, 5, 7, 9, 11][white % 7] + (key.classList.contains('w') ? 0 : 1);
        }));
        await page.evaluate((n) => window.playNotes(n), notes);
        if (round === 'single' && i === 1) { // take one back, as if a wrong key was pressed
          await at('single:2');
          await page.click('#redo');
          await at('single:1');
          await page.waitForTimeout(200);
          await page.evaluate((n) => window.playNotes(n), notes);
        }
      }
      if (done === all) break;
    }
  }
  await page.waitForSelector('#done:not([hidden])', { timeout: 8000 });
  const report = await page.inputValue('#report');
  console.log(report);
  if (!report.includes(`Single notes: ${PLAYED.single} of ${PLAYED.single}`)) fail('single notes');
  if (!report.includes(`Chords: ${PLAYED.chords} of ${PLAYED.chords}`)) fail('chords');
  console.log('OK');
  await browser.close();
  process.exit(0);
});
