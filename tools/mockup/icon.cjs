// Makes the picture for the home screen from one of the logo ideas in docs/mockup/draw.js.
//
//   node tools/mockup/icon.cjs [note|key|hands|family]
const { chromium } = require('playwright');
const path = require('path');
const { pathToFileURL } = require('url');

const MOCKUP = path.join(__dirname, '../../docs/mockup');
const name = process.argv[2] ?? 'hands';
// The colours of the logo shapes, the same as in style.css.
const COLOURS = `.k-w{fill:#fff}.k-l{fill:#cfccc4}.k-b,.k-ink{fill:#17171a}.k-r{fill:#2e74ee}
  .k-sl{stroke:#dc6a1c;stroke-width:17;stroke-linecap:round}.k-sr{stroke:#1c5fd4;stroke-width:17;stroke-linecap:round}.k-si{stroke:#17171a;stroke-width:9;stroke-linecap:round}`;

(async () => {
  const { LOGOS } = await import(pathToFileURL(path.join(MOCKUP, 'draw.js')));
  if (!LOGOS[name]) throw new Error(`No logo called ${name}. There are: ${Object.keys(LOGOS).join(', ')}`);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 180, height: 180 } });
  await page.setContent(`<style>body{margin:0}svg{display:block}${COLOURS}</style><svg viewBox="0 0 120 120" width="180" height="180">${LOGOS[name].svg}</svg>`);
  await page.screenshot({ path: path.join(MOCKUP, 'icon.png') });
  await browser.close();
})();
