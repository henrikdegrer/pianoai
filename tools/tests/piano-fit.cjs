// Measures the written notes of every tune on every level, on the built test page: four bars on a line, at least two
// whole lines in sight, nothing outside the frame, no words that touch, and a page that can be turned to the end.
//
//   node tools/tests/piano-fit.cjs [width x height …]      without sizes: the iPad Pro 13" in landscape, as an app and
//                                                         in Safari, and a place beside a menu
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

const SIZES = process.argv.length > 2 ? process.argv.slice(2) : ['1376x1032', '1376x892', '1156x892'];
const PARTS = 3; // pages that work side by side for every size

/** What stands on the page now. */
function measure() {
  const frame = document.querySelector('.piano-score');
  const box = frame.getBoundingClientRect();
  const lines = [...document.querySelectorAll('.piano-line')];
  const whole = lines.filter((line) => !line.classList.contains('p-cut'));
  const boxes = (line, what) => [...line.querySelectorAll(what)].map((one) => one.getBoundingClientRect()).filter((one) => one.width);
  const problems = [];
  if (whole.length < Math.min(2, lines.length)) problems.push(`only ${whole.length} whole line of ${lines.length}`);
  if (whole.some((line) => { const one = line.getBoundingClientRect(); return one.top < box.top - 1 || one.bottom > box.bottom + 1; })) problems.push('a line reaches out of the frame');
  if (lines.some((line, i) => i < lines.length - 1 && line.querySelectorAll('.piano-bar').length !== 4)) problems.push('not four bars on a line');
  for (const line of lines) {
    const words = boxes(line, '.abcjs-lyric');
    if (words.some((word, i) => i && word.left > words[i - 1].left && word.left - words[i - 1].right < 3)) problems.push('words touch');
    if (boxes(line, '.abcjs-bar').some((bar) => bar.right > box.right)) problems.push('a line is too wide');
    // Every note lies in the box of its bar, so a tap on it chooses that bar.
    const bars = boxes(line, '.piano-bar');
    if (boxes(line, '.abcjs-note:not(.abcjs-rest) .abcjs-notehead').some((note) => !bars.some((bar) => note.left >= bar.left - 1 && note.right <= bar.right + 1))) problems.push('a note lies outside its bar');
  }
  frame.scrollTop = 1e6;
  const top = lines.map((line) => line.getBoundingClientRect().top - box.top);
  if (frame.scrollHeight > frame.clientHeight + 4 && !top.some((y) => y >= 0 && y < 14)) problems.push('the last page does not begin with a whole line');
  frame.scrollTop = 0;
  return { problems, staff: Math.round(document.querySelector('.piano-page .abcjs-staff').getBoundingClientRect().height), all: whole.length === lines.length };
}

(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch();
  const wrong = [];
  const part = async (size, k) => {
    const [width, height] = size.split('x').map(Number);
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', (error) => wrong.push(`${size}: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'warning') wrong.push(`${size}: ${message.text()}`); });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const songs = (await page.$$eval('.demo > div a', (links) => links.map((link) => link.getAttribute('href').slice(1)))).filter((_, i) => i % PARTS === k);
    const found = [];
    for (const song of songs) {
      await page.evaluate((id) => { location.hash = id; }, song);
      await page.waitForSelector('.piano-line');
      for (let level = 1; level <= 5; level++) {
        await page.evaluate((n) => { document.querySelectorAll('.piano-top .piano-group button')[n - 1].click(); return new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }); }, level);
        const now = await page.evaluate(measure);
        found.push(now);
        for (const problem of new Set(now.problems)) wrong.push(`${size}, ${song} on level ${level}: ${problem}`);
      }
    }
    await page.close();
    return found;
  };
  const jobs = SIZES.flatMap((size) => Array.from({ length: PARTS }, (_, k) => ({ size, k })));
  const found = Object.fromEntries(SIZES.map((size) => [size, []]));
  await Promise.all(Array.from({ length: 4 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) found[job.size].push(...(await part(job.size, job.k))); }));
  await browser.close();
  server.close();
  for (const size of SIZES) {
    const all = found[size];
    console.log(`${size}: ${all.length} pages, the smallest staff is ${Math.min(...all.map((one) => one.staff))} pixels high, ${all.filter((one) => one.all).length} need no page turn`);
  }
  if (wrong.length) { console.log(wrong.join('\n')); process.exit(1); }
  console.log('No problems.');
})();
