// The shell of the mockup: the top bar, moving between screens, and the screens Today, Songs, Path and Set-up.
import { $, $$, START, actions, begin, drawNotes, ear, forget, piano, save, soundReady, state, toast } from './ui.js';
import * as D from './draw.js';
import * as M from './music.js';
import { CHRISTMAS_WEEK, EXTRAS, MOMENTS, PARTS, STAGES, STEPS } from './content.js';
import { sessionScreen } from './session.js';
import { year } from './year.js';
import { playerScreen } from './player.js';
import { addScreen, guideScreen, learnScreen, videoScreen } from './learn.js';

const app = $('#app');
const esc = D.esc;
const now = () => MOMENTS[state.moment];
/** Where the player is: the chosen moment, plus the first step once the first session is finished. */
const progress = () => { const m = { ...now() }; if (m.live && state.ended) { m.sessions = 1; m.passed = state.key ? 1 : 0; } return m; };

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
  return `<header class="top"><button class="brand" data-do="go today" aria-label="PianoAI, to Today">${D.lockup(state.logo)}</button>
    <nav aria-label="Main">${tabs.map(([id, name]) => `<button data-do="go ${id}"${current === id ? ' aria-current="page"' : ''}>${name}</button>`).join('')}</nav>
    <div class="end"><button class="pill" data-do="about">Mockup</button><button class="pill" data-do="go setup"${current === 'setup' ? ' aria-pressed="true"' : ''}>Set-up</button></div></header>`;
}

const SCREENS = {
  today: { tab: 'today', draw: today }, songs: { tab: 'songs', fit: true, turns: true, draw: songsScreen }, path: { tab: 'path', draw: pathScreen }, setup: { tab: 'setup', draw: setupScreen },
  learn: { tab: 'learn', draw: learnScreen }, video: { tab: 'learn', draw: videoScreen }, add: { tab: 'songs', draw: addScreen },
  session: { full: true, draw: sessionScreen }, play: { full: true, turns: true, draw: playerScreen },
};

function render() {
  begin();
  if ($('#about').open) $('#about').close();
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
// Turning the iPad draws the notes of these screens again. The others keep their place: their drawings follow the width.
window.addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; if (SCREENS[location.hash.slice(1)]?.turns) render(); } });
// The iPad stops the sound when it is locked. A tap wakes it, and on some versions only the end of a tap may do so.
for (const kind of ['pointerdown', 'pointerup', 'click']) document.addEventListener(kind, () => { if (piano.ctx) piano.wake(); ear.wake(); });

actions.stage = () => go('path');

// ---- Today ----

function today(main) {
  const m = progress();
  const finished = m.live && state.ended;
  const next = m.live ? PARTS.findIndex((_, i) => !state.done.includes(i)) : 0;
  const open = PARTS.filter((_, i) => !state.done.includes(i)).reduce((sum, p) => sum + p.minutes, 0);
  const begun = m.live && state.done.length > 0 && next >= 0; // also when the session is played a second time
  const sessions = m.sessions || (begun && state.done.includes(1) ? 1 : 0);
  main.innerHTML = `<div class="today">
    <section class="sheet">
      <div class="head">
        <div><p class="soft" style="margin:0 0 8px;font-size:20px">Week ${m.week}, ${m.date}</p><h1>${m.title}</h1><p class="soft">${finished ? 'Done for today. Listen to it once more before you go to bed.' : m.lede}</p></div>
        <div style="flex:none;display:grid;gap:14px;justify-items:end">
          <button class="go big" data-do="start">${begun ? `Go on, ${open} minutes` : finished ? 'Play it again' : 'Start, 15 minutes'}</button>
          <div class="week" role="img" aria-label="${sessions} of 4 or 5 sessions this week">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < sessions ? 'on' : i === 4 ? 'extra' : ''}"></i>`).join('')}<span class="soft">this week</span></div>
        </div>
      </div>
      <div class="parts">
        ${PARTS.map((p, i) => `<button class="part${m.live && (finished || state.done.includes(i)) ? ' done' : ''}${i === next && !finished ? ' next' : ''}" data-do="start ${i}"><i>${p.minutes} minutes</i><strong><b>${m.live && (finished || state.done.includes(i)) ? '✓' : i + 1}</b>${p.name}</strong><span>${m.parts?.[i] ?? p.text}</span></button>`).join('')}
        ${[20, 40, 80].map((x, i) => `<b class="blackkey" style="left:${x + [-0.8, 0.8, -0.8][i]}%"></b>`).join('')}
      </div>
      <div class="row between">
        <p><b>Think of this today:</b> ${m.tip}</p>
        <div class="row"><button class="pill" data-do="hear">Listen to the song</button><button class="pill" data-do="start 0 only">Only 5 minutes today</button></div>
      </div>
    </section>
    <section class="year">${year(m)}<div class="foot"><span><b>●</b> You are here: week ${m.week}. Christmas is in week ${CHRISTMAS_WEEK}.</span><span><b>${m.passed} of ${STEPS.length}</b> steps passed</span></div></section>
  </div>`;
}
/** Starts the session: at a part, or where it was left. With "only" it is the short version. */
actions.start = (arg = '') => {
  if (!now().live) { toast('In this mockup only the first session can be played. Choose “First day” on the Path screen.'); return; }
  const [part, only] = arg.split(' ');
  const left = PARTS.findIndex((_, i) => !state.done.includes(i));
  if (part === '' && (left < 0 || (state.ended && !state.done.length))) Object.assign(state, { done: [], part: 0, bit: 0 });
  else if (part !== '') {
    state.part = Number(part);
    if (part === '0' || state.done.includes(1)) state.bit = 0; // a finished Copy starts from its first bit again
  }
  else if (state.done.includes(state.part)) state.part = left;
  state.only = only === 'only';
  save();
  soundReady({ ahead: true }); // loads while the first screen is read
  go('session');
};
let hearing = 0;
actions.hear = async (_, button) => {
  const off = () => { delete button.dataset.on; button.textContent = 'Listen to the song'; };
  if (button.dataset.on) { off(); piano.stop(); return; }
  // The button counts from the tap on, also while the sound still loads.
  const mine = String(++hearing);
  button.dataset.on = mine;
  button.textContent = 'Stop';
  const still = () => button.isConnected && button.dataset.on === mine;
  if ((await soundReady()) && still()) {
    const { song: id, level } = now();
    const song = M.songById(id);
    await piano.play(M.events(song, now().live ? 4 : level), { tempo: song.tempo, length: M.lengthOf(song) });
  }
  if (still()) off();
};

// ---- Songs ----

const SHELVES = [['all', 'All'], ['christmas', 'Christmas'], ['swedish', 'Swedish'], ['famous', 'Famous'], ['folk', 'Folk and classics']];
const catalogue = () => [...M.songs, ...M.COMING].sort((a, b) => (a.stage ?? 9) - (b.stage ?? 9) || (a.chart ? 1 : 0) - (b.chart ? 1 : 0) || a.title.localeCompare(b.title, 'sv'));
let find = '';

function songRows() {
  // Searching looks on every shelf, in the title, the Swedish title and the composer. Accents do not matter.
  const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const wanted = catalogue().filter((s) => (find ? plain(`${s.title} ${M.SWEDISH[s.id] ?? ''} ${s.by}`).includes(plain(find.trim())) : state.shelf === 'all' || s.shelf === state.shelf));
  if (!wanted.length) return '<p class="soft" style="padding:20px">No song with that name. You can add it with the camera.</p>';
  return wanted.map((s) => `<button data-do="song ${s.id}" aria-pressed="${s.id === state.song}"><span>${esc(s.title)}<span>${esc(M.SWEDISH[s.id] ?? s.by)}</span></span><em>${s.coming ? 'Later' : s.chart ? 'Chords' : `From ${STAGES[s.stage - 1].begins}`}</em></button>`).join('');
}

function songsScreen(main) {
  main.innerHTML = `<div class="split"><section class="side"><div class="tools">
      <div class="row between"><h2>Songs</h2><button class="pill go" data-do="go add">Add a song</button></div>
      <input type="search" id="find" placeholder="Find a song, also in Swedish" aria-label="Find a song" value="${esc(find)}">
      <div class="chips">${SHELVES.map(([id, name]) => `<button data-do="shelf ${id}" aria-pressed="${state.shelf === id}">${name}</button>`).join('')}</div></div>
      <div class="list" id="list">${songRows()}</div></section>
    <section class="view" id="view"></section></div>`;
  $('#find').addEventListener('input', (e) => { find = e.target.value; $('#list').innerHTML = songRows(); $('#list').scrollTop = 0; });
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
  view.innerHTML = `<div class="row between" style="align-items:flex-start;flex-wrap:nowrap"><div><h1>${esc(song.title)}</h1><p class="soft">${esc([M.SWEDISH[song.id], song.by, song.part].filter(Boolean).join(', '))}. ${song.chart ? (song.was === song.key ? 'Chords only.' : `Chords only, moved to ${song.key} so that you mostly need white keys.`) : `${esc(song.reach)}.`}</p></div><button class="go big" style="flex:none" data-do="open">Open</button></div>
    <h3 style="margin-top:6px">${song.chart ? 'What your hands do' : 'What your left hand does'}</h3>
    <div class="levels${song.chart ? '' : ' lefthand'}" role="group" aria-label="${song.chart ? 'What your hands do' : 'What your left hand does'}">${levels.map((l) => `<button data-do="level ${l.n}" aria-pressed="${state.level === l.n}"><b>${l.n}</b>${l.name}</button>`).join('')}</div>
    <p class="soft" style="margin-top:-6px">${levels[state.level - 1].left}.${song.chart ? '' : ' The right hand plays the tune on every level.'}${song.chart || state.level < 3 ? '' : ' The letters above the notes name the chord of the left hand.'}${song.chart || song.fingered ? '' : ' The finger numbers come from a set of rules. No teacher has checked them yet.'}</p>
    <div id="preview"></div>`;
  const box = $('#preview');
  if (song.chart) box.innerHTML = chordGrid(song);
  else drawNotes(box, (perLine) => M.toAbc(song, state.level, { perLine, chords: state.level > 2 }), { max: 1.5, min: 0.85, label: `${song.title}, written notes` });
}
export const chordGrid = (song) => `<div class="grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${song.harmony.map((bar, i) => `<div data-bar="${i}" style="border:1.5px solid var(--line);border-radius:12px;min-height:74px;display:flex;align-items:center;justify-content:space-around;font-size:28px;font-weight:650">${bar.map((c) => `<span>${esc(c)}</span>`).join('')}</div>`).join('')}</div>`;
actions.song = (id) => { state.song = id; save(); $$('#list [data-do]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `song ${id}`)); songView(); $('#view').scrollTop = 0; };
actions.shelf = (id) => { state.shelf = id; find = ''; $('#find').value = ''; save(); $$('.chips button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `shelf ${id}`)); $('#list').innerHTML = songRows(); $('#list').scrollTop = 0; };
actions.level = (n) => { state.level = Number(n); save(); songView(); };
actions.open = () => { soundReady({ ahead: true }); go('play'); };

// ---- Path ----

function pathScreen(main) {
  const m = progress();
  main.innerHTML = `<div class="page">
    <div class="row between" style="align-items:flex-end"><div><h1>Ten songs by Christmas</h1><p class="soft" style="max-width:44em;margin-top:8px">With both hands, at least six of them carols. Most with one low note in the left hand, two to four with chords. Your pace decides, not the calendar.</p></div>
      <div class="chips" role="group" aria-label="Jump in time, only in the mockup">${Object.entries(MOMENTS).map(([id, x]) => `<button data-do="moment ${id}" aria-pressed="${state.moment === id}">${x.label}</button>`).join('')}</div></div>
    <section class="year" style="border-radius:20px;overflow:hidden;padding-top:20px">${year(m, { height: 118 })}<div class="foot" style="padding:14px 18px 18px"><span><b>52 white keys, 52 weeks.</b> The dot is this week.</span><span><b>36 black keys, 36 steps.</b> Each one you pass puts a key in place. ${m.passed} so far.</span></div></section>
    <div class="cols">${STAGES.map((s, i) => {
    const before = STEPS.findIndex((x) => x.stage === i);
    return `<section aria-label="${s.name}"><ul>${s.steps.map((t, k) => `<li class="${before + k < m.passed ? 'on' : before + k === m.passed ? 'next' : ''}">${esc(t.replace('♪', '♪ '))}</li>`).join('')}</ul></section>`;
  }).join('')}</div>
    <p class="extras small soft"><b>If you like:</b> ${EXTRAS.join(' · ')}</p></div>`;
}
actions.moment = (id) => { state.moment = id; save(); render(); };

// ---- Set-up ----

function setupScreen(main) {
  const choice = (name, options) => `<div class="row" role="group">${options.map(([id, label]) => `<button data-do="set ${name} ${id}" aria-pressed="${String(state[name]) === id}">${label}</button>`).join('')}</div>`;
  main.innerHTML = `<div class="page"><h1>Set-up</h1>
    <section><h2 style="margin-bottom:6px">Which logo do you like?</h2><p class="soft" style="margin-bottom:16px">Tap one to try it at the top of the screen.</p><div class="logos">${Object.entries(D.LOGOS).map(([id, l]) => `<button data-do="logo ${id}" aria-pressed="${state.logo === id}"><span class="sizes">${D.logoIcon(id, 128)}${D.logoIcon(id, 60)}${D.logoIcon(id, 30)}</span><span class="name">${D.lockup(id, 40)}</span><b>${l.name}</b><span class="soft">${l.why}</span></button>`).join('')}</div></section>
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
  if (location.hash === '#setup') render(); // measuring the room takes a moment, and the player may have gone on
};
actions.logo = (id) => { const y = scrollY; state.logo = id; save(); render(); scrollTo(0, y); };
actions.later = () => toast('This comes with the real app.');
actions.forget = () => { ear.stop(); forget(); dress(); go('today'); toast('The mockup starts from the first day again.'); };

actions.about = () => {
  const box = $('#about');
  box.innerHTML = `<h2 id="about-title">What works in this mockup</h2>
    <ul><li>The whole first session, all five parts. Away from the piano you can tap the keys on the screen.</li><li>${M.songs.length} songs on five levels and with sound: all 61 from GuitAIr, four Swedish ones, When the Saints and Für Elise. ${M.songs.filter((s) => s.chart).length} of them are chord charts, because the songs are still under copyright.</li><li>Jumping in time on the Path screen, the drawings, the logos and the evening look.</li><li>Listening, if you turn it on in Set-up and open the page in Safari.</li></ul>
    <h2>What is only a picture</h2><ul><li>The weekly video and reading sheet music with the camera show made-up results.</li><li>Your progress is not saved, apart from the first session.</li></ul>
    <h2>If the screen goes dark while you play</h2><p style="margin:10px 0 22px">A test page may not keep the iPad awake. Set Auto-Lock to 15 minutes, in Settings under Display and Brightness. The real app will do this by itself.</p>
    <p class="small soft" style="margin-bottom:20px">Piano sound: Salamander Grand Piano by Alexander Holm, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, shortened and made smaller. Written notes: abcjs. Typeface: Instrument Sans.</p>
    <button class="go" data-do="close">Close</button>`;
  box.showModal();
};
actions.close = () => $('#about').close();

window.addEventListener('pagehide', () => ear.stop());
state.listen = false; // the microphone has to be allowed again on every visit
// A choice that an earlier version of the mockup knew may be gone by now.
const known = {
  logo: (v) => Object.hasOwn(D.LOGOS, v), look: (v) => ['auto', 'light', 'evening'].includes(v), moment: (v) => Object.hasOwn(MOMENTS, v),
  song: (v) => catalogue().some((s) => s.id === v), level: (v) => [1, 2, 3, 4, 5].includes(v), shelf: (v) => SHELVES.some(([id]) => id === v),
  done: (v) => v.every((i) => PARTS[i]), part: (v) => Boolean(PARTS[v]), bit: (v) => [0, 1, 2, 3].includes(v),
};
for (const [name, ok] of Object.entries(known)) if (!ok(state[name])) state[name] = Array.isArray(START[name]) ? [...START[name]] : START[name];
dress();
if (window.ABCJS) render(); else window.addEventListener('load', render);
