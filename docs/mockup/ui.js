// Shared parts: what the mockup remembers, taps, written notes, the keyboard picture, and listening.
import { Piano, soundKind } from './sound.js';
import { isBlack } from './draw.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// ---- What the mockup remembers, on this device only ----

const KEY = 'pianoai-mockup';
// done: finished parts of the first session. part, bit: where it was left. ended: it was finished. key: whether
// the first step was passed. only: the short version. slow: the player asked for a slower tempo.
export const START = { logo: 'note', look: 'auto', listen: false, moment: 'start', song: 'jingle', level: 1, shelf: 'all', done: [], part: 0, bit: 0, ended: false, key: null, only: false, slow: false };
export const state = { ...START };
try {
  const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  // Only known fields of the right kind, so that an old or damaged memory cannot break anything.
  for (const k of Object.keys(START)) if (kept && typeof kept[k] === typeof START[k] && Array.isArray(kept[k]) === Array.isArray(START[k])) state[k] = kept[k];
  if (kept?.key === true || kept?.key === false) state.key = kept.key;
} catch { /* start fresh */ }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window: nothing is kept */ } }
export function forget() { Object.assign(state, START, { done: [] }); save(); }

export const piano = new Piano('sound');

// ---- Taps ----

/** Every button names its action in data-do, for example data-do="level 3". */
export const actions = {};
let changed = -1e9;
document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-do]');
  if (!el || el.disabled) return;
  // A double tap must not press the button that has just come in the place of the first one.
  if (el.closest('.foot') && performance.now() - changed < 350) return;
  const [name, ...rest] = el.dataset.do.split(' ');
  actions[name]?.(rest.join(' '), el, event);
});
// A page-turning pedal acts as a keyboard, so it can press the main button while both hands play.
document.addEventListener('keydown', (event) => {
  if (!['PageDown', 'ArrowRight'].includes(event.key) || event.target.closest('input')) return;
  const go = $('dialog[open] .go') ?? $('.foot .go, .deck .go');
  if (!go) return;
  event.preventDefault();
  if (!event.repeat) go.click(); // a pedal that is held down counts once
});

/** The buttons under a lesson: quiet ones on the left, the main one always in the middle, a way on at the right. */
export function buttons({ left = '', main = '', right = '' }) {
  const row = $('.stage .foot');
  row.innerHTML = `<div>${left}</div><div>${main}</div><div>${right}</div>`;
  changed = performance.now();
  $('.go', row)?.focus({ preventScroll: true });
}

/** The count before you play, large: the number that sounds is black and the others are grey. */
export const countUp = (now, beats) => `<span class="count" role="img" aria-label="${now}">${Array.from({ length: beats }, (_, i) => `<b class="${i + 1 === now ? 'on' : ''}">${i + 1}</b>`).join('')}</span>`;

/** Keeps the screen on while there is something to play. The iPad forgets it when you look at another app. */
export function stayAwake() {
  if (document.visibilityState === 'visible' && /^#(session|play)$/.test(location.hash)) navigator.wakeLock?.request('screen').catch(() => {});
}
document.addEventListener('visibilitychange', () => { stayAwake(); if (document.visibilityState === 'hidden') piano.quiet?.pause(); });

let turn = 0;
/** Marks the start of something that should stop when the player goes elsewhere. */
export function begin() { const mine = ++turn; piano.stop(); return () => mine !== turn; }

export function toast(text) {
  $('#toast')?.remove();
  const el = document.createElement('div');
  el.id = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  Object.assign(el.style, { position: 'fixed', left: '50%', bottom: '120px', transform: 'translateX(-50%)', background: 'var(--ink)', color: 'var(--paper)', padding: '16px 26px', borderRadius: '16px', zIndex: 20, maxWidth: 'min(720px, 90vw)', fontSize: '20px', textAlign: 'center', pointerEvents: 'none' });
  document.body.append(el);
  setTimeout(() => el.remove(), 3600);
  return el;
}

/** Loads the piano sound. Says so if it takes a while or if it cannot. ahead: nobody waits for it yet. */
export async function soundReady({ ahead = false } = {}) {
  let note = null;
  const slow = ahead ? 0 : setTimeout(() => { note = toast('Loading the piano sound…'); }, 400);
  const ok = await piano.load().then(() => true, () => false);
  clearTimeout(slow);
  note?.remove();
  if (!ok && !ahead) toast('The sound could not be loaded. Check the internet connection and try again.');
  return ok;
}

/**
 * Plays while the buttons stay alive. tap: a promise for the next tap. A tap stops the music and is
 * the answer; null means that the music reached its end.
 */
export async function playOrTap(tap, notes, options) {
  const end = piano.play(notes, options).then(() => null);
  const first = await Promise.race([tap, end]);
  if (first !== null) { piano.stop(); await end; }
  return first;
}

// ---- Written notes ----

/**
 * Draws ABC as large as fits. abc: the text, or a function that makes it for a number of bars per line.
 * height: the most it may take, in pixels. lines: if all of it does not fit at the smallest size, it is enough
 * that this many whole lines fit. label: its name for a screen reader.
 * Returns the notes of each hand in playing order, so that they can be lit.
 */
export function drawNotes(el, abc, { height = Infinity, max = 2.3, min = 0.95, lines = 0, label = 'Written notes' } = {}) {
  el.classList.add('notes');
  el.innerHTML = '<div></div>';
  const box = el.firstChild;
  const width = Math.max(240, Math.floor(box.clientWidth));
  const make = typeof abc === 'function' ? abc : () => abc;

  /** Draws once and tells how much room it took. */
  const draw = (perLine, scale) => {
    window.ABCJS.renderAbc(box, make(perLine), {
      add_classes: true, staffwidth: width - 3, scale, paddingleft: 0, paddingright: 0, paddingtop: 0, paddingbottom: 0,
      format: { vocalfont: '"Instrument Sans" 13', gchordfont: '"Instrument Sans" 12', annotationfont: '"Instrument Sans" 13 bold', stretchlast: 1, vocalspace: 12, staffsep: 46, sysstaffsep: 40 },
    });
    // abcjs enlarges the finished drawing with a transform. The same size set through the viewBox
    // also takes away the empty edges above and below the music, and keeps every measure true.
    const svg = $('svg', box);
    const ink = svg.getBBox();
    const tall = Math.ceil((ink.height + 8) * scale);
    svg.style.transform = 'none';
    svg.setAttribute('viewBox', `0 ${(ink.y - 4).toFixed(1)} ${(width / scale).toFixed(1)} ${(ink.height + 8).toFixed(1)}`);
    svg.setAttribute('width', width);
    svg.setAttribute('height', tall);
    svg.setAttribute('aria-label', label);
    box.style.height = `${tall}px`;
    const top = svg.getBoundingClientRect().top;
    const ends = $$('.abcjs-staff-wrapper', svg).map((line) => line.getBoundingClientRect().bottom - top);
    // Words that nearly touch are first set in the narrow width of the same typeface.
    el.classList.remove('tight');
    if (crowded(box)) el.classList.add('tight');
    const wide = (ink.x + ink.width) * scale > width + 2 || crowded(box);
    return { tall, wide, few: lines && ends.length > lines ? ends[lines - 1] + 8 : tall };
  };

  // As many bars per line as the width allows, then as large as the height allows.
  // Music that is still too tall at the smallest size may run on below; the player scrolls along.
  const top = Math.min(max, width / 330);
  let perLine = 4;
  if (typeof abc === 'function') while (perLine > 1 && draw(perLine, min).wide) perLine = perLine === 4 ? 2 : 1;
  const fit = (which) => {
    let scale = top;
    let now = draw(perLine, scale);
    while ((now.wide || now[which] > height) && scale > min) { scale = Math.max(min, scale - 0.09); now = draw(perLine, scale); }
    return now;
  };
  if (fit('tall').tall > height && lines) fit('few');
  // From here on the drawing follows the width, so that turning the iPad does no harm.
  const svg = $('svg', box);
  box.style.height = 'auto';
  svg.style.height = 'auto';
  svg.style.width = '100%';

  const of = (voice) => $$(`.abcjs-note.abcjs-v${voice}`, el);
  return { r: of(0), l: of(1), bars: () => barBoxes(el) };
}

/** True when two words under the notes touch each other. */
function crowded(box) {
  const words = $$('.abcjs-lyric', box).map((w) => w.getBoundingClientRect()).filter((r) => r.width > 0);
  return words.some((r, i) => { const n = words[i + 1]; return n && Math.abs(n.top - r.top) < 4 && n.left > r.left && n.left - r.right < 5; });
}

/** The place of every bar, from the bar lines, as styles in percent of the drawing. */
function barBoxes(el) {
  const frame = el.getBoundingClientRect();
  const boxes = [];
  const pct = (part, whole) => `${((100 * part) / whole).toFixed(3)}%`;
  const staffs = $$('.abcjs-staff-wrapper', el);
  for (const [k, wrap] of staffs.entries()) {
    const staves = $$('.abcjs-staff', wrap).map((s) => s.getBoundingClientRect());
    if (!staves.length) continue;
    // The frame covers all that belongs to the line: staves, words, finger numbers and chord names.
    // It may be a little larger, but not so large that it reaches into the next line.
    const line = wrap.getBoundingClientRect();
    const air = (from, to) => Math.max(0, Math.min(5, (to - from) / 2));
    const top = line.top - (k ? air(staffs[k - 1].getBoundingClientRect().bottom, line.top) : 5);
    const bottom = line.bottom + (staffs[k + 1] ? air(line.bottom, staffs[k + 1].getBoundingClientRect().top) : 5);
    const left = Math.min(...staves.map((s) => s.left));
    const lines = [...new Set($$('.abcjs-bar', wrap).map((b) => Math.round(b.getBoundingClientRect().left)))].sort((a, b) => a - b).filter((x, i, all) => i === 0 || x - all[i - 1] > 14);
    let from = left;
    for (const x of lines) {
      if (x - from > 30) boxes.push(`left:${pct(from - frame.left, frame.width)};top:${pct(top - frame.top, frame.height)};width:${pct(x - from, frame.width)};height:${pct(bottom - top, frame.height)}`);
      from = x;
    }
  }
  return boxes;
}

const glide = (frame, top) => frame.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
const lineOf = (el) => el?.closest('.abcjs-staff-wrapper');

/**
 * Turns the page for you: when a line has no whole line below it on the screen, it moves to the top,
 * so that you always see what comes next.
 */
export function keepInView(el) {
  const frame = el?.closest('.music');
  if (!frame || frame.scrollHeight <= frame.clientHeight + 4) return;
  const lines = $$('.abcjs-staff-wrapper', frame);
  const now = lineOf(el).getBoundingClientRect();
  const next = lines[lines.indexOf(lineOf(el)) + 1]?.getBoundingClientRect();
  const view = frame.getBoundingClientRect();
  if (now.top >= view.top - 2 && (next ?? now).bottom <= view.bottom + 2) return;
  glide(frame, frame.scrollTop + now.top - view.top - 8);
}

/**
 * Lets a frame show whole lines of notes only, and tells when there is more below. onMore(true or false).
 * Returns what to do when the player asks for more: the next line moves to the top.
 */
export function wholeLines(frame, onMore) {
  const measure = () => {
    const view = frame.getBoundingClientRect();
    const lines = $$('.abcjs-staff-wrapper', frame).map((l) => l.getBoundingClientRect());
    const cut = lines.find((l) => l.bottom > view.bottom + 2);
    const last = lines.filter((l) => l.bottom <= view.bottom + 2 && l.top >= view.top - 12).pop();
    return { view, cut, last, lines };
  };
  const trim = () => {
    const { view, cut, last, lines } = measure();
    // The tips of a line that has gone up do not stay in sight either.
    const over = Math.max(0, ...lines.map((l) => l.bottom - view.top).filter((d) => d < 16));
    frame.style.clipPath = `inset(${over ? over + 1 : 0}px 0 ${cut && last ? Math.max(0, view.bottom - Math.min(last.bottom + 11, cut.top - 2)) : 0}px 0)`;
    onMore(Boolean(cut));
  };
  frame.addEventListener('scroll', trim, { passive: true });
  trim();
  return () => { const { view, cut } = measure(); if (cut) glide(frame, frame.scrollTop + cut.top - view.top - 8); };
}

/** Leaves room below the last line, so that a whole line is at the top when the page is turned to the end. */
export function roomBelow(frame) {
  const page = frame.firstElementChild;
  const lines = $$('.abcjs-staff-wrapper', page).map((l) => l.getBoundingClientRect());
  if (frame.scrollHeight <= frame.clientHeight + 4 || !lines.length) return;
  const tall = (l) => lines[lines.length - 1].bottom - l.top;
  const first = lines.find((l) => tall(l) <= frame.clientHeight - 20);
  // An element of its own, because the frames of the bars are placed in percent of the page.
  if (first) page.insertAdjacentHTML('afterend', `<div style="height:${Math.floor(frame.clientHeight - 14 - tall(first))}px;margin:0"></div>`);
}

/** Lights the notes that sound now. The page turns while the last note of a line still sounds. */
export function follow(drawn, list) {
  const seen = { r: 0, l: 0 };
  const index = new Map();
  const groups = new Map();
  for (const n of list) {
    const key = `${n.hand}${n.at}`;
    if (!groups.has(key)) { groups.set(key, seen[n.hand]); seen[n.hand]++; }
    index.set(n, groups.get(key));
  }
  const clear = (hand) => drawn[hand].forEach((e) => e.classList.remove('now', 'left'));
  const of = (n) => n && drawn[n.hand][index.get(n)];
  return {
    /** notes: the ones that start now. shown: which of them may be lit. */
    now(notes, shown = () => true) {
      if (!notes.length) return;
      for (const hand of new Set(notes.map((n) => n.hand))) {
        clear(hand);
        const el = of(notes.find((n) => n.hand === hand && shown(n)));
        el?.classList.add('now');
        if (hand === 'l') el?.classList.add('left');
      }
      const here = of(notes[0]);
      const next = of(list[list.indexOf(notes[notes.length - 1]) + 1]);
      const goal = next && lineOf(next) !== lineOf(here) ? next : here;
      if (goal) keepInView(goal);
    },
    clear() { clear('r'); clear('l'); },
  };
}

// ---- The keyboard picture ----

/** Lights keys on a drawn keyboard. notes: [{ midi, hand }]. */
export function lightKeys(board, notes, { only = true } = {}) {
  if (!board) return;
  if (only) $$('.on', board).forEach((k) => k.classList.remove('on', 'r', 'l', 'soft'));
  for (const n of notes) $(`[data-key="${n.midi}"]`, board)?.classList.add('on', n.hand);
}

/** Lets the drawn keys be played with a finger, so that the mockup also works away from the piano. */
export function playable(board, onKey) {
  board.addEventListener('pointerdown', async (event) => {
    const key = event.target.closest('[data-key]');
    if (!key) return;
    event.preventDefault();
    const midi = Number(key.dataset.key);
    ear.tapped = performance.now();
    piano.wake();
    if (!piano.buffers.size) await soundReady();
    piano.note(midi, 0, 0.9, isBlack(midi) ? 0.7 : 0.8, board.dataset.ring === '1');
    if (!key.classList.contains('on')) {
      key.classList.add('on', 'r');
      setTimeout(() => key.classList.remove('on', 'r'), 260);
    }
    onKey?.(midi, performance.now());
  });
}

// ---- Listening with the microphone ----

export const ear = {
  mic: null,
  detect: null,
  wanted: false, // on or off, as the player chose last
  opening: null,
  tapped: -1e9, // when a drawn key was tapped last
  /** Opens the microphone. A second tap while it opens does not open another one. */
  start() {
    this.wanted = true;
    return (this.opening ??= this.open().finally(() => { this.opening = null; }));
  },
  async open() {
    if (this.mic) return true;
    try {
      const [{ Mic }, detect] = await Promise.all([import('../listen/mic.js'), import('../listen/detect.js')]);
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
      const mic = new Mic();
      soundKind('play-and-record');
      await mic.open();
      toast('Listening to the room for a moment…');
      await mic.measureRoom();
      if (!this.wanted) { mic.close(); soundKind('playback'); return false; } // switched off meanwhile
      this.mic = mic;
      this.detect = detect;
      return true;
    } catch (error) {
      soundKind('playback');
      toast(error?.name === 'NotAllowedError'
        ? 'The microphone is not on yet. If you just allowed it, tap again. In the Claude app, open this page in Safari instead.'
        : 'The microphone could not be opened here. Everything else works without it.');
      return false;
    }
  },
  stop() { this.wanted = false; if (this.mic) soundKind('playback'); this.mic?.close(); this.mic = null; },
  /** The iPad stops the microphone when it is locked. Any tap wakes it again. */
  wake() { const audio = this.mic?.audio; if (audio && audio.state !== 'running') audio.resume().catch(() => {}); },
  /** The next single note that is played, as { midi, at } or null when cancelled. */
  async note(cancelled) {
    if (!this.mic) { await wait(200); return null; }
    const { rate } = this.mic;
    const sound = await this.mic.next({ cancelled, settle: 0.2 });
    if (!sound) return null;
    const at = performance.now() - 200;
    // After a tap on a drawn key it is the iPad that sounds, and that key has already been counted.
    if (at - this.tapped < 600) return { midi: null, at };
    return { midi: this.detect.singleNote(sound, rate)?.midi ?? null, at };
  },
};
