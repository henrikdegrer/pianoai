// The shell of the mockup: the top bar, moving between screens, and the screens Today, Songs, Path and Set-up.
import { $, $$, actions, begin, drawNotes, ear, forget, piano, save, soundReady, state, toast } from './ui.js';
import * as D from './draw.js';
import * as M from './music.js';
import { CHRISTMAS_WEEK, MOMENTS, PARTS, STAGES, STEPS } from './content.js';
import { sessionScreen } from './session.js';
import { year } from './year.js';
import { playerScreen } from './player.js';
import { addScreen, guideScreen, learnScreen, videoScreen } from './learn.js';

const app = $('#app');
const esc = D.esc;
const now = () => MOMENTS[state.moment];

// ---- Light or evening ----

const night = matchMedia('(prefers-color-scheme: dark)');
function dress() {
  const page = document.documentElement.dataset.theme;
  const auto = page ? page === 'dark' : night.matches;
  document.documentElement.dataset.look = (state.look === 'auto' ? auto : state.look === 'evening') ? 'evening' : 'light';
}
night.addEventListener('change', dress);
new MutationObserver(dress).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

// ---- Moving between screens ----

export const go = (name) => { if (location.hash.slice(1) === name) render(); else location.hash = name; };
actions.go = go;

function topBar(current) {
  const tabs = [['today', 'Today'], ['songs', 'Songs'], ['path', 'Path'], ['learn', 'Learn']];
  return `<header class="top"><button class="brand" data-do="go today" aria-label="PianoAI, to Today">${D.logoIcon(state.logo, 42)}${D.wordmark()}</button>
    <nav aria-label="Main">${tabs.map(([id, name]) => `<button data-do="go ${id}"${current === id ? ' aria-current="page"' : ''}>${name}</button>`).join('')}</nav>
    <div class="end"><button class="pill" data-do="about">Mockup</button><button class="pill" data-do="go setup"${current === 'setup' ? ' aria-pressed="true"' : ''}>Set-up</button></div></header>`;
}

const SCREENS = {
  today: { tab: 'today', draw: today }, songs: { tab: 'songs', fit: true, draw: songsScreen }, path: { tab: 'path', draw: pathScreen }, setup: { tab: 'setup', draw: setupScreen },
  learn: { tab: 'learn', draw: learnScreen }, video: { tab: 'learn', draw: videoScreen }, add: { tab: 'songs', draw: addScreen },
  session: { full: true, draw: sessionScreen }, play: { full: true, draw: playerScreen },
};

function render() {
  begin();
  const name = location.hash.slice(1) || 'today';
  const guide = name.startsWith('guide-') ? name.slice(6) : null;
  const screen = guide ? { tab: 'learn', draw: (el) => guideScreen(el, guide) } : SCREENS[name] ?? SCREENS.today;
  app.classList.toggle('fit', Boolean(screen.fit)); // the list and the song scroll, not the page
  app.innerHTML = `${screen.full ? '' : topBar(screen.tab)}<main id="main" tabindex="-1"></main>`;
  screen.draw($('#main'));
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);
let width = innerWidth;
window.addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (!SCREENS[location.hash.slice(1)]?.full) render(); } });
document.addEventListener('pointerdown', () => { if (piano.ctx) piano.wake(); });

actions.stage = () => go('path');

// ---- Today ----

function today(main) {
  const m = { ...now() };
  const next = m.live ? PARTS.findIndex((_, i) => !state.done.includes(i)) : 0;
  const finished = m.live && next === -1;
  const sessions = m.sessions + (finished ? 1 : 0);
  if (finished) m.passed = 1;
  main.innerHTML = `<div class="today">
    <section class="sheet">
      <div class="head">
        <div><p class="soft" style="margin:0 0 8px">Week ${m.week}, ${m.date}</p><h1>${m.title}</h1><p class="soft">${finished ? 'Done for today. Listen to it once more before you go to bed.' : m.lede}</p></div>
        <div style="flex:none;display:grid;gap:14px;justify-items:end">
          <button class="go big" data-do="start">${finished ? 'Play it again' : next > 0 ? `Go on with part ${next + 1}` : 'Start, 15 minutes'}</button>
          <div class="week" role="img" aria-label="${sessions} of 4 or 5 sessions this week">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < sessions ? 'on' : i === 4 ? 'extra' : ''}"></i>`).join('')}<span class="small soft">this week</span></div>
        </div>
      </div>
      <div class="parts">
        ${PARTS.map((p, i) => `<button class="part${m.live && state.done.includes(i) ? ' done' : ''}${i === next ? ' next' : ''}" data-do="start ${i}"><i>${p.minutes} minutes</i><strong>${p.name}</strong><span>${p.text}</span></button>`).join('')}
        ${[20, 40, 80].map((x, i) => `<b class="blackkey" style="left:${x + [-0.8, 0.8, -0.8][i]}%"></b>`).join('')}
      </div>
      <div class="row between small">
        <p><b>One thing today:</b> ${m.live ? 'arm free, wrist level, fingertip firm.' : 'the tune sings, the left hand whispers.'}</p>
        <div class="row"><button class="pill" data-do="hear">Listen to the song</button><button class="pill" data-do="start 1">Only 5 minutes today</button></div>
      </div>
    </section>
    <section class="year">${year(m)}<div class="foot"><span><b>●</b> You are here: week ${m.week}. Christmas is in week ${CHRISTMAS_WEEK}.</span><span><b>${m.passed} of 36</b> steps passed</span></div></section>
  </div>`;
}
actions.start = (part) => {
  if (!now().live) { toast('In this mockup only the first session can be played. Choose “First day” on the Path screen.'); return; }
  state.part = part === '' ? Math.max(0, PARTS.findIndex((_, i) => !state.done.includes(i))) : Number(part);
  if (state.done.length === PARTS.length) state.done = [];
  save();
  soundReady(); // loads while the first screen is read
  go('session');
};
actions.hear = async (_, button) => {
  if (button.dataset.on) { piano.stop(); return; }
  if (!(await soundReady())) return;
  const label = button.textContent;
  button.dataset.on = '1';
  button.textContent = 'Stop';
  const song = M.songById('jingle');
  await piano.play(M.events(song, 4), { tempo: song.tempo, length: M.lengthOf(song) });
  delete button.dataset.on;
  button.textContent = label;
};

// ---- Songs ----

const SHELVES = [['all', 'All'], ['christmas', 'Christmas'], ['swedish', 'Swedish'], ['famous', 'Famous'], ['folk', 'Folk and classics']];
const catalogue = () => [...M.songs, ...M.COMING].sort((a, b) => (a.stage ?? 9) - (b.stage ?? 9) || (a.chart ? 1 : 0) - (b.chart ? 1 : 0) || a.title.localeCompare(b.title, 'sv'));
let find = '';

function songRows() {
  const wanted = catalogue().filter((s) => (state.shelf === 'all' || s.shelf === state.shelf) && s.title.toLowerCase().includes(find.toLowerCase()));
  if (!wanted.length) return '<p class="soft" style="padding:20px">No song with that name. You can add it with the camera.</p>';
  return wanted.map((s) => `<button data-do="song ${s.id}" aria-pressed="${s.id === state.song}"><span style="color:inherit;font:inherit">${esc(s.title)}<span>${esc(s.by)}</span></span><em>${s.coming ? 'Later' : s.chart ? 'Chords' : `Stage ${s.stage}`}</em></button>`).join('');
}

function songsScreen(main) {
  main.innerHTML = `<div class="split"><section class="side"><div class="tools">
      <div class="row between"><h2>Songs</h2><button class="pill go" data-do="go add">Add a song</button></div>
      <input type="search" id="find" placeholder="Find a song" aria-label="Find a song" value="${esc(find)}" style="font:inherit;min-height:52px;border-radius:12px;border:1.5px solid var(--line);padding:8px 16px;background:var(--paper);color:var(--ink);-webkit-appearance:none">
      <div class="chips">${SHELVES.map(([id, name]) => `<button data-do="shelf ${id}" aria-pressed="${state.shelf === id}">${name}</button>`).join('')}</div></div>
      <div class="list" id="list">${songRows()}</div></section>
    <section class="view" id="view"></section></div>`;
  $('#find').addEventListener('input', (e) => { find = e.target.value; $('#list').innerHTML = songRows(); });
  songView();
  $('#list [aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
}

function songView() {
  const view = $('#view');
  if (!view) return;
  const coming = M.COMING.find((s) => s.id === state.song);
  if (coming) {
    view.innerHTML = `<div><h1>${esc(coming.title)}</h1><p class="soft">${esc(coming.by)}</p></div><p style="max-width:32em">On the list, but not in the mockup yet. The tune first has to be checked against a score, and both tune and words must be free to publish. If you own the sheet music, you can add it yourself.</p><div class="row"><button class="go" data-do="go add">Add it with the camera</button></div>`;
    return;
  }
  const song = M.songById(state.song);
  const levels = song.chart ? M.CHART_LEVELS : M.LEVELS;
  view.innerHTML = `<div class="row between" style="align-items:flex-start;flex-wrap:nowrap"><div><h1>${esc(song.title)}</h1><p class="soft">${esc(song.by)}${song.part ? `, ${song.part}` : ''}. ${song.chart ? `Chords only, moved to ${song.key} so that you mostly need white keys.` : `${esc(song.reach)}.`}</p></div><button class="go big" style="flex:none" data-do="open">Open</button></div>
    <div class="levels" role="group" aria-label="How much the left hand does">${levels.map((l) => `<button data-do="level ${l.n}" aria-pressed="${state.level === l.n}"><b>${l.n}</b>${l.name}</button>`).join('')}</div>
    <p class="soft" style="margin-top:-6px">${levels[state.level - 1].left}.${song.chart || state.level === 1 ? '' : ' The right hand stays the same.'}${!song.chart && !song.fingered ? ' Finger numbers are not added yet.' : ''}</p>
    <div id="preview"></div>`;
  const box = $('#preview');
  if (song.chart) box.innerHTML = chordGrid(song);
  else drawNotes(box, (perLine) => M.toAbc(song, state.level, { perLine }), { max: 1.5, min: 0.85 });
}
export const chordGrid = (song) => `<div class="grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${song.harmony.map((bar, i) => `<div data-bar="${i}" style="border:1.5px solid var(--line);border-radius:12px;min-height:74px;display:flex;align-items:center;justify-content:space-around;font-size:28px;font-weight:650">${bar.map((c) => `<span>${esc(c)}</span>`).join('')}</div>`).join('')}</div>`;
actions.song = (id) => { state.song = id; save(); $$('#list [data-do]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `song ${id}`)); songView(); $('#view').scrollTop = 0; };
actions.shelf = (id) => { state.shelf = id; save(); $$('.chips button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `shelf ${id}`)); $('#list').innerHTML = songRows(); $('#list').scrollTop = 0; };
actions.level = (n) => { state.level = Number(n); save(); songView(); };
actions.open = () => { soundReady(); go('play'); };

// ---- Path ----

function pathScreen(main) {
  const m = now();
  main.innerHTML = `<div class="page">
    <div class="row between" style="align-items:flex-end"><div><h1>Ten songs by Christmas</h1><p class="soft" style="max-width:44em;margin-top:8px">With both hands, at least six of them carols. Most with one low note in the left hand, two to four with chords. Your pace decides, not the calendar.</p></div>
      <div class="chips" role="group" aria-label="Jump in time, only in the mockup">${Object.entries(MOMENTS).map(([id, x]) => `<button data-do="moment ${id}" aria-pressed="${state.moment === id}">${x.label}</button>`).join('')}</div></div>
    <section class="year" style="border-radius:20px;overflow:hidden;padding-top:20px">${year(m, { height: 118 })}<div class="foot" style="padding:14px 18px 18px"><span><b>52 white keys, 52 weeks.</b> The dot is this week.</span><span><b>36 black keys, 36 steps.</b> Each one you pass puts a key in place. ${m.passed} so far.</span></div></section>
    <div class="cols">${STAGES.map((s, i) => {
    const before = STEPS.findIndex((x) => x.stage === i);
    return `<section class="${m.passed <= before - 1 && before > m.passed ? 'later' : ''}"><h3>${s.name}</h3><p class="small soft">${s.months}</p><ul style="margin-top:8px">${s.steps.map((t, k) => `<li class="${before + k < m.passed ? 'on' : before + k === m.passed ? 'next' : ''}${t.startsWith('♪') ? ' song' : ''}">${esc(t.replace('♪', ''))}</li>`).join('')}</ul></section>`;
  }).join('')}</div></div>`;
}
actions.moment = (id) => { state.moment = id; save(); render(); };

// ---- Set-up ----

function setupScreen(main) {
  const choice = (name, options) => `<div class="row" role="group">${options.map(([id, label]) => `<button data-do="set ${name} ${id}" aria-pressed="${String(state[name]) === id}">${label}</button>`).join('')}</div>`;
  main.innerHTML = `<div class="page"><h1>Set-up</h1>
    <section><h2 style="margin-bottom:6px">Which logo do you like?</h2><p class="soft" style="margin-bottom:16px">Tap one to try it at the top of the screen.</p><div class="logos">${Object.entries(D.LOGOS).map(([id, l]) => `<button data-do="logo ${id}" aria-pressed="${state.logo === id}"><span class="sizes">${D.logoIcon(id, 128)}${D.logoIcon(id, 60)}${D.logoIcon(id, 30)}</span><b style="font-size:21px">${l.name}</b><span class="soft">${l.why}</span></button>`).join('')}</div></section>
    <div class="set">
      <div><h3>Listening</h3><p class="soft">Lets the iPad hear single notes while you copy and read. Every lesson also works without it.</p>${choice('listen', [['true', 'On'], ['false', 'Off']])}</div>
      <div><h3>Screen</h3><p class="soft">Evening is dark, so it does not dazzle you in a dim room.</p>${choice('look', [['auto', 'Automatic'], ['light', 'Light'], ['evening', 'Evening']])}</div>
      <div><h3>Your Claude key</h3><p class="soft">Needed for reading sheet music and for the weekly video. It stays on this iPad. The mockup does not use it.</p><input type="password" placeholder="Not used in the mockup" aria-label="Claude API key, not used in the mockup" disabled></div>
      <div><h3>Your songs</h3><p class="soft">Songs you add stay on this iPad. A backup file could also be opened in GuitAIr.</p><div class="row"><button data-do="later">Save a backup</button><button data-do="later">Open a backup</button></div></div>
      <div><h3>Start over</h3><p class="soft">Clears what the mockup remembers on this device.</p><div class="row"><button data-do="forget">Start the mockup again</button></div></div>
    </div></div>`;
}
actions.set = async (args) => {
  const [name, value] = args.split(' ');
  if (name === 'listen') {
    if (value === 'true' && !(await ear.start())) return;
    if (value === 'false') ear.stop();
    state.listen = value === 'true';
  } else state[name] = value;
  save();
  dress();
  render();
};
actions.logo = (id) => { const y = scrollY; state.logo = id; save(); render(); scrollTo(0, y); };
actions.later = () => toast('This comes with the real app.');
actions.forget = () => { ear.stop(); forget(); dress(); go('today'); toast('The mockup starts from the first day again.'); };

actions.about = () => {
  const box = $('#about');
  box.innerHTML = `<h2 id="about-title">What works in this mockup</h2>
    <ul><li>The whole first session, all five parts. Away from the piano you can tap the keys on the screen.</li><li>${M.songs.length} songs from GuitAIr on five levels, with sound. ${M.songs.filter((s) => s.chart).length} of them are chord charts, because the songs are still under copyright.</li><li>Jumping in time on the Path screen, the drawings, the logos and the evening look.</li><li>Listening, if you turn it on in Set-up and open the page in Safari.</li></ul>
    <h2>What is only a picture</h2><ul><li>The weekly video and reading sheet music with the camera show made-up results.</li><li>Your progress is not saved, apart from the first session.</li></ul>
    <h2>If the screen goes dark while you play</h2><p style="margin:10px 0 22px">A test page may not keep the iPad awake. Set Auto-Lock to 15 minutes, in Settings under Display and Brightness. The real app will do this by itself.</p>
    <p class="small soft" style="margin-bottom:20px">Piano sound: Salamander Grand Piano by Alexander Holm, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, shortened and made smaller. Written notes: abcjs. Typeface: Instrument Sans.</p>
    <button class="go" data-do="close">Close</button>`;
  box.showModal();
};
actions.close = () => $('#about').close();

window.addEventListener('pagehide', () => ear.stop());
if (state.listen) state.listen = false; // the microphone has to be allowed again on every visit
dress();
if (window.ABCJS) render(); else window.addEventListener('load', render);
