// Runs the video test page on a clip made here, with recorded piano notes and drawn hands, and a stand-in
// for Claude. It checks that every note is found, that the pictures come from the right moments, and that
// the result is counted correctly. It says nothing about how well the real Claude sees.
//
//   node tools/video/check.cjs [folder for pictures]
//
// Needs Playwright and ffmpeg.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const DOCS = path.join(__dirname, '../../docs');
const DIR = path.join(os.tmpdir(), 'pianoai-video-check');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const folder = process.argv[2];
const GAP = 1.6; // seconds from note to note
// The notes of the clip, and whether the wrist sinks.
const CLIP = [[60, false], [63, false], [66, true], [69, false], [72, true], [60, true], [66, false], [63, false], [69, true], [72, false]];
const NAMES = { 60: 'C', 63: 'Eb', 66: 'F#', 69: 'A', 72: 'C' };

const fail = (text) => { console.error(`FAILED: ${text}`); process.exit(1); };

const server = http.createServer((req, res) => {
  let file = decodeURIComponent(req.url.split('?')[0]);
  if (file.endsWith('/')) file += 'index.html';
  fs.readFile(path.join(DOCS, path.normalize(file)), (error, body) => {
    if (error) { res.statusCode = 404; res.end(); return; }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(body);
  });
});

/** Draws the two hands and puts pictures and sound together. A corner square tells the two apart. */
async function makeClip(browser) {
  fs.mkdirSync(DIR, { recursive: true });
  const { sideHand } = await import(pathToFileURL(path.join(DOCS, 'mockup/draw.js')));
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  for (const [name, kind, colour] of [['level', 'good', '#0a0'], ['sinks', 'sunk', '#d00']]) {
    await page.setContent(`<style>body{margin:0;background:#e8e4da}svg{width:810px;height:540px;margin-left:75px}.arm{fill:#d9a184}.far{fill:#c08b70}.wkey,.wkey.face{fill:#fff;stroke:#aaa}.bed,.bkey{fill:#222}i{position:fixed;left:0;top:0;width:60px;height:60px;background:${colour}}</style><i></i>${sideHand(kind)}`);
    await page.screenshot({ path: path.join(DIR, `${name}.png`) });
  }
  await page.close();
  // The hand changes 0.1 seconds before each note.
  const list = [`file '${DIR}/level.png'`, `duration ${(1 - 0.1).toFixed(2)}`];
  for (const [, sinks] of CLIP) list.push(`file '${DIR}/${sinks ? 'sinks' : 'level'}.png'`, `duration ${GAP}`);
  list.push(`file '${DIR}/level.png'`);
  fs.writeFileSync(path.join(DIR, 'list.txt'), list.join('\n'));
  const sounds = CLIP.flatMap(([midi]) => ['-i', path.join(DOCS, `mockup/sound/${midi}.mp3`)]);
  const parts = CLIP.map((_, i) => `[${i + 1}:a]atrim=0:${GAP - 0.1},afade=t=out:st=${GAP - 0.3}:d=0.2,adelay=${Math.round((1 + i * GAP) * 1000)}[a${i}]`);
  const mix = `${parts.join(';')};anoisesrc=d=${1 + CLIP.length * GAP}:a=0.0015[n];${CLIP.map((_, i) => `[a${i}]`).join('')}[n]amix=inputs=${CLIP.length + 1}:normalize=0[a]`;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(DIR, 'list.txt'), ...sounds, '-filter_complex', mix,
    '-map', '0:v', '-map', '[a]', '-r', '30', '-c:v', 'libvpx', '-b:v', '1500k', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libvorbis', '-t', String(1 + CLIP.length * GAP), path.join(DIR, 'clip.webm')]);
}

server.listen(0, async () => {
  const browser = await chromium.launch();
  await makeClip(browser);
  const page = await browser.newPage({ viewport: { width: 1376, height: 1032 } });
  page.on('pageerror', (error) => fail(error.message));
  page.on('console', (m) => { if (m.type() === 'error') fail(m.text()); });
  // The stand-in for Claude looks at the corner square of the last moment. It gets the third picture wrong on
  // purpose and does not dare to answer the fourth.
  await page.addInitScript(() => {
    const look = async (blob) => {
      const image = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(image.width, image.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const third = (image.width - 24) / 3 + 12;
      return [0, 1, 2].map((i) => { const [r, g] = ctx.getImageData(Math.round(i * third + 12), 12, 1, 1).data; return r > 150 && g < 90 ? 'sinks' : g > 110 && r < 90 ? 'level' : `r${r} g${g}`; });
    };
    const sample = async () => ({ text: '', truncated: false });
    sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 4, maxInputBytes: 2e7, mediaTypes: ['image/jpeg'] } });
    sample.json = async (prompt, options) => {
      const turn = window.asked.push({ sizes: options.images.map((b) => b.size), moments: await Promise.all(options.images.map(look)) });
      if (options.images.length > 4) throw { code: 'image_rejected' };
      return window.asked[turn - 1].moments.map((m, i) => ({ picture: i + 1, answer: prompt.includes('0:01, on C') && i === 2 ? (m[2] === 'level' ? 'sinks' : 'level') : prompt.includes('0:01, on C') && i === 3 ? 'cannot tell' : m[2], because: '<b>wrist</b> in line' }));
    };
    window.asked = [];
    window.claude = { use: async (name) => (name === 'sample' ? sample : null) };
  });
  await page.goto(`http://localhost:${server.address().port}/video/`);
  const shot = async (name) => { if (folder) { fs.mkdirSync(folder, { recursive: true }); await page.screenshot({ path: path.join(folder, `${name}.png`) }); } };
  await shot('1-start');
  await page.setInputFiles('#file', path.join(DIR, 'clip.webm'));
  await page.waitForSelector('#judge:not([hidden]), #problem:not([hidden])', { timeout: 40000 });
  if (await page.isVisible('#problem')) fail(await page.textContent('#problem'));
  await shot('2-judge');
  if ((await page.textContent('#found')) !== '10 notes found.') fail(await page.textContent('#found'));
  for (const [i, [midi, sinks]] of CLIP.entries()) {
    const text = await page.textContent('#count');
    const at = Math.floor(1 + i * GAP + 0.02);
    if (text !== `${i + 1} of 10, at 0:${String(at).padStart(2, '0')}, on ${NAMES[midi]}`) fail(`picture ${i + 1} says “${text}”, expected 0:${String(at).padStart(2, '0')}, on ${NAMES[midi]}`);
    await page.click(`[data-answer="${sinks ? 'sinks' : 'level'}"]`);
  }
  await page.waitForSelector('#send:visible');
  await shot('3-ask');
  await page.click('#send');
  await page.waitForSelector('#done:not([hidden])');
  await shot('4-result');
  const asked = await page.evaluate(() => window.asked);
  asked.sort((a, b) => b.moments.length - a.moments.length);
  if (asked.map((a) => a.moments.length).join() !== '4,4,2') fail(`portions of ${asked.map((a) => a.moments.length)}`);
  const sizes = asked.flatMap((a) => a.sizes);
  const all = await page.evaluate(() => window.asked.flatMap((a) => a.moments));
  all.forEach((m, i) => { if (new Set(m).size > 1) fail(`picture ${i + 1} mixes two notes: ${m.join(', ')}`); });
  if (all.filter((m) => m[2] === 'sinks').length !== CLIP.filter(([, sinks]) => sinks).length) fail('the pictures do not match the clip');
  const score = await page.textContent('#score');
  if (score !== 'Claude agreed with you on 8 of 9') fail(score);
  if (await page.locator('#table b').count()) fail('Claude’s words were read as markup');
  console.log(`10 of 10 notes found, 30 of 30 pictures from the right moment, ${Math.round(sizes.reduce((a, b) => a + b) / 10240)} kB each. The result is counted correctly.`);
  await browser.close();
  server.close();
  process.exit(0);
});
