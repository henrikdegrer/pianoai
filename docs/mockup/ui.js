// Shared parts: what the mockup remembers, taps, written notes, the keyboard picture, and listening.
import { Piano, soundKind } from './sound.js';
import { isBlack } from './draw.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// ---- What the mockup remembers, on this device only ----

const KEY = 'pianoai-mockup';
const START = { logo: 'hands', look: 'auto', listen: false, moment: 'start', song: 'jingle', level: 1, shelf: 'all', done: [], ended: false };
export const state = { ...START };
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* start fresh */ }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window: nothing is kept */ } }
export function forget() { Object.assign(state, START, { done: [] }); save(); }

export const piano = new Piano('sound');

// ---- Taps ----

/** Every button names its action in data-do, for example data-do="level 3". */
export const actions = {};
document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-do]');
  if (!el || el.disabled) return;
  const [name, ...rest] = el.dataset.do.split(' ');
  actions[name]?.(rest.join(' '), el, event);
});

let turn = 0;
/** Marks the start of something that should stop when the player goes elsewhere. */
export function begin() { const mine = ++turn; piano.stop(); return () => mine !== turn; }

export function toast(text) {
  $('#toast')?.remove();
  const el = document.createElement('div');
  el.id = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  Object.assign(el.style, { position: 'fixed', left: '50%', bottom: '120px', transform: 'translateX(-50%)', background: 'var(--ink)', color: 'var(--paper)', padding: '16px 26px', borderRadius: '16px', zIndex: 20, maxWidth: 'min(720px, 90vw)', fontSize: '20px', textAlign: 'center' });
  document.body.append(el);
  setTimeout(() => el.remove(), 3600);
}

/** Loads the piano sound, and says so if it cannot. */
export async function soundReady() {
  try { await piano.load(); return true; } catch { toast('The sound could not be loaded. Check the internet connection and try again.'); return false; }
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
 * height: the most it may take, in pixels. Returns the notes of each hand in playing order, so that they can be lit.
 */
export function drawNotes(el, abc, { height = Infinity, max = 2.3, min = 0.95 } = {}) {
  el.classList.add('notes');
  el.innerHTML = '<div></div>';
  const box = el.firstChild;
  const width = Math.max(240, Math.floor(box.clientWidth));
  const make = typeof abc === 'function' ? abc : () => abc;

  /** Draws once and tells how much room it took. */
  const draw = (perLine, scale) => {
    window.ABCJS.renderAbc(box, make(perLine), {
      add_classes: true, staffwidth: width - 3, scale, paddingleft: 0, paddingright: 0, paddingtop: 0, paddingbottom: 0,
      format: { vocalfont: '"Instrument Sans" 13', gchordfont: '"Instrument Sans" 13 bold', annotationfont: '"Instrument Sans" 10 bold', stretchlast: 1, vocalspace: 12, staffsep: 46, sysstaffsep: 40 },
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
    box.style.height = `${tall}px`;
    // Words that nearly touch are first set in the narrow width of the same typeface.
    el.classList.remove('tight');
    if (crowded(box)) el.classList.add('tight');
    const wide = (ink.x + ink.width) * scale > width + 2 || crowded(box);
    return { tall, wide };
  };

  // As many bars per line as the width allows, then as large as the height allows.
  // Music that is still too tall at the smallest size may run on below; the player scrolls along.
  const top = Math.min(max, width / 330);
  let perLine = 4;
  if (typeof abc === 'function') while (perLine > 1 && draw(perLine, min).wide) perLine = perLine === 4 ? 2 : 1;
  let scale = top;
  for (let now = draw(perLine, scale); (now.wide || now.tall > height) && scale > min; now = draw(perLine, scale)) scale = Math.max(min, scale - 0.09);

  const of = (voice) => $$(`.abcjs-note.abcjs-v${voice}`, el);
  return { r: of(0), l: of(1), bars: () => barBoxes(el) };
}

/** True when two words under the notes touch each other. */
function crowded(box) {
  const words = $$('.abcjs-lyric', box).map((w) => w.getBoundingClientRect()).filter((r) => r.width > 0);
  return words.some((r, i) => { const n = words[i + 1]; return n && Math.abs(n.top - r.top) < 4 && n.left > r.left && n.left - r.right < 5; });
}

/** The place of every bar on the screen, from the bar lines: [{ x, y, w, h }]. */
function barBoxes(el) {
  const frame = el.getBoundingClientRect();
  const boxes = [];
  const staffs = $$('.abcjs-staff-wrapper', el);
  for (const wrap of staffs) {
    const staves = $$('.abcjs-staff', wrap).map((s) => s.getBoundingClientRect());
    if (!staves.length) continue;
    const top = Math.min(...staves.map((s) => s.top));
    const bottom = Math.max(...staves.map((s) => s.bottom));
    const left = Math.min(...staves.map((s) => s.left));
    const lines = [...new Set($$('.abcjs-bar', wrap).map((b) => Math.round(b.getBoundingClientRect().left)))].sort((a, b) => a - b).filter((x, i, all) => i === 0 || x - all[i - 1] > 14);
    let from = left;
    for (const x of lines) {
      if (x - from > 30) boxes.push({ x: from - frame.left, y: top - frame.top - 26, w: x - from, h: bottom - top + 52 });
      from = x;
    }
  }
  return boxes;
}

/**
 * Turns the page for you: when the line that starts now has no full line below it on the screen,
 * it moves to the top, so that you always see what comes next.
 */
function keepInView(el) {
  const frame = el.closest('.music');
  if (!frame || frame.scrollHeight <= frame.clientHeight + 4) return;
  const line = el.closest('.abcjs-staff-wrapper');
  const lines = $$('.abcjs-staff-wrapper', frame);
  const now = line.getBoundingClientRect();
  const next = lines[lines.indexOf(line) + 1]?.getBoundingClientRect();
  const view = frame.getBoundingClientRect();
  if (now.top >= view.top - 2 && (next ?? now).bottom <= view.bottom + 2) return;
  frame.scrollTo({ top: frame.scrollTop + now.top - view.top - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/** Lights the notes that sound now. order: how many notes of each hand have started before. */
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
  return {
    now(notes) {
      for (const hand of new Set(notes.map((n) => n.hand))) {
        clear(hand);
        const el = drawn[hand][index.get(notes.find((n) => n.hand === hand))];
        el?.classList.add('now');
        if (hand === 'l') el?.classList.add('left');
        else if (el) keepInView(el);
      }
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
  async start() {
    if (this.mic) return true;
    try {
      const [{ Mic }, detect] = await Promise.all([import('../listen/mic.js'), import('../listen/detect.js')]);
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
      const mic = new Mic();
      soundKind('play-and-record');
      await mic.open();
      toast('Listening to the room for a moment…');
      await mic.measureRoom();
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
  stop() { if (this.mic) soundKind('playback'); this.mic?.close(); this.mic = null; },
  /** The next single note that is played, as { midi, at } or null when cancelled. */
  async note(cancelled) {
    const sound = await this.mic.next({ cancelled });
    if (!sound) return null;
    return { midi: this.detect.singleNote(sound, this.mic.rate)?.midi ?? null, at: performance.now() - 430 };
  },
};
