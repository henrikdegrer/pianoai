// The first session: five parts, played step by step. Each step is an ordinary async function that
// draws the screen, waits for a tap, and returns 'next', 'back' or nothing when the player has left.
import { $, $$, actions, begin, drawNotes, ear, follow, lightKeys, piano, playable, playOrTap, save, soundReady, state, wait } from './ui.js';
import * as D from './draw.js';
import * as M from './music.js';
import { PARTS } from './content.js';
import { fixBar } from './player.js';
import { year } from './year.js';

const song = M.songById('jingle');
const LINE = 3; // the first line is bars 1 to 4
const tune = M.events(song, 1, 0, LINE);
const NAMES = ['C', 'C sharp', 'D', 'E flat', 'E', 'F', 'F sharp', 'G', 'A flat', 'A', 'B flat', 'B'];
const say = (midi) => (midi === null ? 'something unclear' : NAMES[midi % 12]);

let left = () => true; // true when the player has gone to another screen
let answer = null;
actions.step = (arg) => answer?.(arg);
const choice = () => new Promise((done) => { answer = done; });
actions.end = () => { piano.stop(); location.hash = 'today'; };

function page({ ask = '', sub = '', body = '', foot = '' }) {
  $('.stage .body').innerHTML = `${ask ? `<div><p class="ask" id="ask">${ask}</p><p class="sub" id="sub">${sub}</p></div>` : ''}${body}`;
  $('.stage .foot').innerHTML = foot;
}
const button = (arg, label, kind = '') => `<button class="${kind}" data-do="step ${arg}">${label}</button>`;
const setAsk = (ask, sub = '') => { $('#ask').innerHTML = ask; $('#sub').innerHTML = sub; };
const foot = (html) => { $('.stage .foot').innerHTML = html; };
const listening = () => foot('<p class="soft" style="font-size:23px">Listen…</p>');

function header(part) {
  const marks = PARTS.map((p, i) => `<i class="${i === part ? 'on' : state.done.includes(i) ? 'done' : ''}">${i + 1}</i>`).join('');
  return `<header class="top"><button class="pill" data-do="end">Leave</button><div class="steps" role="img" aria-label="Part ${part + 1} of 5">${marks}</div><span class="soft" style="min-width:104px;text-align:right">${PARTS[part].name}</span></header>`;
}

export async function sessionScreen(main) {
  left = begin();
  const gone = left;
  navigator.wakeLock?.request('screen').catch(() => {});
  const flow = [[sit, 0], [oneNote, 0], [echo, 0], [copy, 1], [read, 2], [ownSong, 3], [play, 4]];
  let at = Math.max(0, flow.findIndex(([, part]) => part === (state.part ?? 0)));
  while (at < flow.length) {
    const [step, part] = flow[at];
    main.innerHTML = `${header(part)}<div class="stage"><section class="body"></section><section class="foot"></section></div>`;
    main.style.minHeight = '100dvh';
    const result = await step();
    if (gone()) return;
    piano.stop();
    if (result === 'back') { at = Math.max(0, at - 1); continue; }
    if (flow[at + 1]?.[1] !== part && !state.done.includes(part)) { state.done.push(part); state.part = Math.min(4, part + 1); save(); }
    at++;
  }
  await finish(main);
}

// ---- 1. Get ready ----

const SEATS = {
  good: [{}, 'Elbows level with the white keys, or a little higher.'],
  low: [{ seat: -46 }, 'Too low: the forearm climbs and the wrist sinks.'],
  high: [{ seat: 44 }, 'Much too high: you lean on the keys.'],
  up: [{ shoulders: 22 }, 'Shoulders up: breathe out and let them drop.'],
};
actions.seat = (id) => {
  $('#seat').innerHTML = D.player(SEATS[id][0]);
  $('#seat-text').textContent = SEATS[id][1];
  $$('[data-do^="seat "]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `seat ${id}`));
};
actions.check = (_, el) => el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true');

async function sit() {
  const look = [['good', 'Good'], ['low', 'Too low'], ['high', 'Too high'], ['up', 'Shoulders up']];
  page({
    body: `<div class="two"><div><div id="seat">${D.player({ label: 'A player at an upright piano, elbows level with the keys' })}</div>
        <p id="seat-text" class="small soft" style="text-align:center;min-height:1.5em;margin:4px 0 10px">${SEATS.good[1]}</p>
        <div class="chips" style="justify-content:center">${look.map(([id, name]) => `<button data-do="seat ${id}" aria-pressed="${id === 'good'}">${name}</button>`).join('')}</div></div>
      <div><h1 style="margin-bottom:22px">First, sit well</h1><div class="checks">
        ${['Front half of the bench, feet flat', 'Upper arms hang from the shoulders', 'Elbows level with the white keys', 'Wrist level, fingertip firm'].map((t) => `<button data-do="check" aria-pressed="false">${t}</button>`).join('')}
      </div></div></div>`,
    foot: button('next', 'I sit well', 'go big'),
  });
  return choice();
}

async function oneNote() {
  const pics = [['lift', 'Lift', 'The arm lifts, the hand hangs.'], ['drop', 'Drop', 'Finger 3 lands and stays firm.'], ['rest', 'Rest', 'Stop pressing. Wrist level.'], ['float', 'Float', 'The wrist floats up and takes the finger along.']];
  page({
    ask: 'One good sound', sub: 'Finger 3, the long one, on D: the white key between two black ones. Five times, slowly.',
    body: `<div class="pics">${pics.map(([kind, name, text]) => `<figure>${D.sideHand(kind, { label: `${name}: ${text}` })}<figcaption><b>${name}</b>${text}</figcaption></figure>`).join('')}</div>
      <div class="strip">${D.keyboard({ from: 53, to: 74, height: 120, tap: true, names: [60], lit: { 62: { hand: 'r', finger: 3 } }, label: 'D, between two black keys, with finger 3' })}</div>`,
    foot: `${button('back', 'Back', 'quiet')}${button('hear', 'Hear it')}${button('next', 'Next', 'go big')}`,
  });
  playable($('.strip'));
  for (;;) {
    const c = await choice();
    if (c !== 'hear') return c;
    soundReady().then((ok) => { if (ok && !left() && $('.pics')) piano.play([{ at: 0, beats: 2.6, midi: 62, hand: 'r' }], { tempo: 60, length: 3 }); });
  }
}

const RHYTHM = [0, 1, 2, 4, 5, 6]; // short short long, short short long
async function echo() {
  const long = (i) => (i % 3 === 2 ? 2 : 1);
  const blocks = () => `<div class="blocks" id="blocks">${RHYTHM.map((_, i) => `<i style="flex:${long(i)}">${long(i) === 2 ? 'long' : 'short'}</i>`).join('')}</div>`;
  page({
    ask: 'Echo the rhythm', sub: 'Rock your heels to the beat. Listen once, then play it back on one key.',
    body: `${blocks()}<p id="told" class="sub" style="margin-top:46px;min-height:1.5em"></p><div class="strip">${D.keyboard({ from: 60, to: 72, height: 110, tap: true, names: [], lit: { 67: { hand: 'r', finger: 3 } }, label: 'G, with finger 3' })}</div>`,
    foot: `${button('back', 'Back', 'quiet')}${button('go', 'Start', 'go big')}${button('next', 'Next')}`,
  });
  const taps = [];
  let open = false;
  const heard = (_, at) => { if (open) taps.push(at); };
  playable($('.strip'), heard);
  for (;;) {
    const c = await choice();
    if (c !== 'go') return c;
    if (!(await soundReady())) continue;
    taps.length = 0;
    const tempo = 76;
    const beat = 60000 / tempo;
    const notes = RHYTHM.map((at, i) => ({ at, beats: long(i) * 0.9, midi: 67, hand: 'r', i }));
    const marks = $$('#blocks i');
    marks.forEach((m) => { m.classList.remove('now'); $('b', m)?.remove(); });
    $('#told').textContent = 'Listen';
    let zero = 0;
    const done = piano.play(notes, {
      tempo, countIn: 4, length: 16, clicks: true,
      onNotes: ([n]) => { marks.forEach((m) => m.classList.remove('now')); marks[n.i].classList.add('now'); },
      onBeat: (b) => {
        if (b === 7) $('#told').textContent = 'Your turn…';
        if (b === 8) { zero = performance.now(); open = true; marks.forEach((m) => m.classList.remove('now')); $('#told').textContent = 'You play'; }
      },
    });
    const listening = state.listen && ear.mic ? (async () => { while (!left() && zero === 0) await wait(30); while (open && !left()) { const n = await ear.note(() => !open || left()); if (n) heard(n.midi, n.at); } })() : null;
    if (!(await done)) { open = false; continue; }
    open = false;
    await listening;
    if (left()) return null;
    if (!taps.length) { $('#told').textContent = 'Did it sound the same? If not, once more.'; foot(`${button('back', 'Back', 'quiet')}${button('go', 'Once more')}${button('next', 'It did, go on', 'go big')}`); continue; }
    // Show where each tap came, against where it should be.
    let good = 0;
    RHYTHM.forEach((at, i) => {
      const near = taps.map((t) => t - zero - at * beat).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
      if (Math.abs(near) > beat * 0.6) return;
      if (Math.abs(near) < 130) good++;
      const box = marks[i];
      box.insertAdjacentHTML('beforeend', `<b style="left:${Math.max(-6, (near / beat / long(i)) * 100)}%"></b>`);
    });
    $('#told').textContent = good === 6 ? 'All six on the beat. The marks show where you played.' : `${good} of 6 on the beat. The marks show where you played.`;
    foot(`${button('back', 'Back', 'quiet')}${button('go', 'Once more')}${button('next', 'Next', 'go big')}`);
  }
}

// ---- 2. Copy ----

// Which notes of the line each bit holds, and how many notes are on paper afterwards.
const BITS = [
  { notes: [0, 1, 2], shows: 6, title: 'Three of the same' },
  { notes: [6, 7, 8], shows: 9, title: 'Up, then down' },
  { notes: [8, 9, 10], shows: 11, title: 'Back up' },
  { notes: [6, 7, 8, 9, 10], shows: 11, title: 'The two joined' },
];

async function copy() {
  const words = song.tune.slice(0, LINE + 1).flat().map((n) => n.word.replace(/[-,!]/g, ''));
  let shown = 0;
  let i = 0;
  let tries = 0;
  while (i < BITS.length) {
    const bit = BITS[i];
    const notes = bit.notes.map((k) => tune[k]);
    const t0 = notes[0].at;
    const played = notes.map((n) => ({ ...n, at: n.at - t0 }));
    const length = Math.ceil(Math.max(...played.map((n) => n.at + n.beats)) / 2) * 2;
    page({
      ask: 'Listen', sub: 'Hands in your lap. You hear it three times. Hum along the last time.',
      body: `<div id="paper" class="board" style="min-height:150px"></div><div class="dots" id="dots">${notes.map((_, k) => `<i title="${words[bit.notes[k]]}"></i>`).join('')}</div>
        <div class="strip" id="strip">${D.keyboard({ from: 55, to: 76, height: 150, tap: true, names: [60], label: 'The middle of the keyboard' })}</div>`,
    });
    const paper = drawNotes($('#paper'), (perLine) => M.toAbc(song, 1, { last: LINE, chords: false, fingers: 'none', words: false, perLine }), { height: Math.max(170, innerHeight - 800), max: 2.4, min: 0.9 });
    paper.r.forEach((el, k) => el.classList.toggle('veil', k >= shown));
    const strip = $('#strip');
    const dots = $$('#dots i');
    let heard = [];
    let waiting = null;
    playable(strip, (midi) => waiting?.(midi));

    const listen = async (times, help = true, tempo = song.tempo) => {
      if (!(await soundReady())) return false;
      for (let round = 0; round < times; round++) {
        const ok = await piano.play(played, {
          tempo, length,
          onNotes: (list) => { const k = played.indexOf(list[0]); dots.forEach((d, j) => d.classList.toggle('sing', j === k)); if (help) { lightKeys(strip, list); } },
        });
        if (!ok) return false; // someone else has moved on and cleans up
        dots.forEach((d) => d.classList.remove('sing'));
        lightKeys(strip, []);
      }
      return true;
    };
    const startKey = () => { const k = $(`[data-key="${notes[0].midi}"]`, strip); k.classList.add('on', 'r', 'soft'); };

    foot(`${button('back', 'Back', 'quiet')}${button('listen', 'Listen', 'go big')}`);
    const first = await choice();
    if (first === 'back') { if (i === 0) return 'back'; i--; shown = i ? BITS[i - 1].shows : 0; continue; }
    if (left()) return null;
    foot(button('turn', 'I have it, my turn'));
    // The first time the keys light up. After that the ear has to do it.
    const over = await Promise.race([listen(3, i === 0).then(() => 'turn'), choice()]);
    if (left()) return null;
    if (over === 'turn') piano.stop();

    let help = 0;
    let bitDone = false;
    while (!bitDone) {
      heard = [];
      dots.forEach((d) => { d.className = ''; d.textContent = ''; });
      lightKeys(strip, []);
      startKey();
      const finger = notes[0].finger ?? { 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 }[notes[0].midi];
      setAsk('Your turn', help === 0 ? `Play it on the piano. Start on ${say(notes[0].midi)} with finger ${finger}.` : help === 1 ? 'The keys show you the way this time. Slower is fine.' : 'Only the first two notes. Small bits are how good players work too.');
      if (help === 1) lightAll(strip, notes);
      if (help >= 2) lightAll(strip, notes.slice(0, 2));
      const want = help >= 2 ? 2 : notes.length;
      foot(`${button('again', 'Hear it again')}${button('keys', 'Show the keys')}${button('played', 'I played it', 'go big')}`);
      let result;
      // Notes come from the piano, if listening is on, or from taps on the drawn keys.
      let stopEar = false;
      if (state.listen && ear.mic) (async () => { while (!stopEar && !left()) { const n = await ear.note(() => stopEar || left()); if (n && !stopEar) waiting?.(n.midi); } })();
      waiting = (midi) => {
        if (heard.length >= want) return;
        heard.push(midi);
        dots[heard.length - 1].classList.add('heard');
        if (heard.length === want) setTimeout(() => actions.step('played'), 700);
      };
      for (;;) {
        result = await choice();
        if (left()) { stopEar = true; return null; }
        if (result === 'again') { waiting = null; listening(); await listen(1, help > 0); startKey(); heard = []; dots.forEach((d) => { d.className = ''; }); break; }
        if (result === 'keys') { lightAll(strip, notes); continue; }
        break;
      }
      stopEar = true;
      waiting = null;
      if (result === 'again') continue;
      // First your own judgement, then what the iPad heard.
      setAsk('How was it?', 'Trust your ear first.');
      foot(`${button('miss', 'Not quite')}${button('right', 'Right', 'go big')}`);
      const own = await choice();
      if (left()) return null;
      if (heard.length) {
        const wanted = notes.slice(0, want).map((n) => n.midi);
        const wrong = heard.findIndex((m, k) => m !== wanted[k]);
        const same = wrong === -1 && heard.length === want;
        const names = heard.map(say).join(', ');
        const verdict = same ? `I heard ${names}. That is it.` : heard[wrong] === undefined || heard.length < want ? `I heard ${names}, and then nothing.` : `I heard ${names}. Note ${wrong + 1} should be ${say(wanted[wrong])}.`;
        dots.forEach((d, k) => { if (heard[k] !== undefined) d.textContent = say(heard[k])[0]; });
        setAsk(same === (own === 'right') ? (same ? 'Your ear was right' : 'Your ear was right: not quite') : same ? 'It was better than you thought' : 'Listen once more', verdict);
        foot(same ? button('ok', 'Go on', 'go big') : `${button('retry', 'Try again', 'go big')}${button('ok', 'Go on anyway')}`);
        const c = await choice();
        if (left()) return null;
        if (c === 'retry') { tries++; help = Math.min(2, help + 1); listening(); await listen(1, true); if (left()) return null; continue; }
      } else if (own === 'miss') {
        tries++;
        help = Math.min(2, help + 1);
        setAsk(help === 1 ? 'That is normal' : 'We make it smaller', help === 1 ? 'Listen once more. This time the keys light up.' : 'Two notes first, then the rest.');
        listening();
        await listen(1, true);
        if (left()) return null;
        continue;
      }
      if (help >= 2) { help = 1; continue; }
      bitDone = true;
    }

    // Only now the same notes on paper.
    strip.hidden = true;
    $('#dots').hidden = true;
    paper.r.forEach((el, k) => { el.classList.toggle('veil', k >= bit.shows); el.classList.toggle('fresh', k >= shown && k < bit.shows); });
    shown = Math.max(shown, bit.shows);
    setAsk(i === BITS.length - 1 ? 'That is the whole first line' : 'Now you see it', i === 0 ? 'The same three notes, and the line says them twice. Play them again while you look at the paper.' : 'The same notes on paper. Play them again while you look at them.');
    foot(`${button('hear', 'Hear the line so far')}${button('next', i === BITS.length - 1 ? 'Done, go on' : 'Next bit', 'go big')}`);
    for (;;) {
      const c = await choice();
      if (left()) return null;
      if (c !== 'hear') break;
      const so = tune.slice(0, shown);
      const light = follow(paper, so);
      piano.play(so, { tempo: song.tempo, onNotes: (n) => light.now(n) }).then(() => light.clear());
    }
    piano.stop();
    i++;
  }
  return 'next';
}

/** Shows which keys a bit uses, each with its finger. */
function lightAll(strip, notes) {
  const fingers = { 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 };
  const lit = Object.fromEntries(notes.map((n) => [n.midi, { hand: 'r', finger: fingers[n.midi] }]));
  const fresh = document.createElement('div');
  fresh.innerHTML = D.keyboard({ from: 55, to: 76, height: 150, tap: true, names: [60], lit, label: 'The keys to play' });
  strip.replaceChildren(fresh.firstChild);
}

// ---- 3. Read ----

let lineSeed = 1;
async function read() {
  for (;;) {
    const line = M.readingLine(song, lineSeed);
    const notes = M.events(line, 1);
    page({ ask: 'Which note does it start on?', sub: 'A new line, with the rhythm you just played.', body: '<div id="paper" class="board"></div><p id="told" class="sub" style="min-height:1.5em"></p>' });
    const room = { height: Math.max(230, innerHeight - 560), max: 2.7, min: 0.9 };
    let paper = drawNotes($('#paper'), (perLine) => M.toAbc(line, 1, { chords: false, words: false, perLine }), room);
    const firstMidi = notes[0].midi;
    const options = [...new Set([60, 64, 67, firstMidi])].sort((a, b) => a - b).slice(0, 4);
    foot(`${button('back', 'Back', 'quiet')}${options.map((m) => button(`is ${m}`, NAMES[m % 12], 'big')).join('')}`);
    let known = false;
    while (!known) {
      const c = await choice();
      if (left()) return null;
      if (c === 'back') return 'back';
      known = c === `is ${firstMidi}`;
      $('#told').textContent = known ? '' : 'Look again. Middle C sits on its own short line below the staff, and the curl of the clef circles G.';
    }
    paper.r[0].classList.add('now');
    const steps = notes.map((n, i) => (i === 0 ? NAMES[n.midi % 12] : n.midi === notes[i - 1].midi ? 'same' : n.midi > notes[i - 1].midi ? 'up' : 'down'));
    setAsk('Say it: up, down or same', `Start on ${NAMES[firstMidi % 12]} with finger ${line.start.finger}. Then play it in time.`);
    foot(`${button('steps', 'Show me')}${button('go', 'Count me in', 'go big')}${button('skip', 'Next part')}`);
    let tapped = null;
    for (;;) {
      const c = tapped ?? await choice();
      tapped = null;
      if (left()) return null;
      if (c === 'skip') return 'next';
      if (c === 'other') { lineSeed++; break; }
      if (c === 'steps') {
        // The words go right under their notes.
        line.tune.flat().forEach((n, i) => { n.word = steps[i]; });
        paper = drawNotes($('#paper'), (perLine) => M.toAbc(line, 1, { chords: false, perLine }), room);
        continue;
      }
      if (!(await soundReady())) continue;
      paper.r.forEach((el) => el.classList.remove('now'));
      if (c === 'go') {
        // No help on the screen while you read. Only the beat.
        const got = [];
        let over = false;
        if (state.listen && ear.mic) (async () => { while (!over && !left()) { const n = await ear.note(() => over || left()); if (n && !over) got.push(n.midi); } })();
        foot(button('stop', 'Stop'));
        const stopped = choice().then(() => { piano.stop(); });
        await piano.play([], { tempo: line.tempo, countIn: 4, length: 16, clicks: true, onBeat: (b) => { $('#told').textContent = b < 0 ? String(b + 5) : 'Keep going, also after a slip'; } });
        void stopped;
        await wait(got.length ? 500 : 0);
        over = true;
        if (left()) return null;
        const right = got.filter((m, i) => m === notes[i]?.midi).length;
        $('#told').textContent = got.length ? `I heard ${right} of ${notes.length} notes in the right place.` : '';
        setAsk('Was that the line?', 'Hear it and compare.');
      }
      if (c === 'hear') {
        const light = follow(paper, notes);
        tapped = await playOrTap(choice(), notes, { tempo: line.tempo, length: 16, onNotes: (n) => light.now(n) });
        light.clear();
        if (left()) return null;
      }
      foot(`${button('go', 'Once more')}${button('hear', 'Hear it')}${button('other', 'Another line')}${button('skip', 'Next part', 'go big')}`);
    }
  }
}

// ---- 4. Your song ----

async function ownSong() {
  let round = 0;
  for (;;) {
    page({ ask: 'Play the line you learned', sub: 'You play the tune. The iPad plays one low note under each bar.', body: '<div id="paper" class="board"></div>', foot: `${button('back', 'Back', 'quiet')}${button('hear', 'Hear it first')}${button('go', 'Count me in', 'go big')}` });
    const paper = drawNotes($('#paper'), (perLine) => M.toAbc(song, 2, { last: LINE, perLine }), { height: Math.max(260, innerHeight - 430), max: 2.6, min: 0.85 });
    const notes = M.events(song, 2, 0, LINE);
    const light = follow(paper, notes);
    let c;
    for (;;) {
      c = await choice();
      if (left()) return null;
      if (c === 'back') return 'back';
      if (c === 'skip') return 'next';
      if (!(await soundReady())) continue;
      foot(button('stop', 'Stop'));
      choice().then(() => piano.stop());
      const me = c === 'go';
      setAsk(me ? 'You play' : 'Listen', me ? 'Keep going, also after a slip.' : 'This is how it sounds with both hands.');
      await piano.play(notes, { tempo: 72, countIn: 4, length: 16, mute: { r: me }, onNotes: (n) => light.now(n.filter((x) => !me || x.hand === 'l')) });
      light.clear();
      if (left()) return null;
      if (me) break;
      setAsk('Play the line you learned', 'You play the tune. The iPad plays one low note under each bar.');
      foot(`${button('hear', 'Hear it again')}${button('go', 'Count me in', 'go big')}`);
    }
    round++;
    setAsk('Where did it slip?', 'Tap the bar, or go on if it did not.');
    foot(`${button('go', 'Play it again')}${button('skip', 'Nowhere, go on', 'go big')}`);
    const boxes = paper.bars();
    $('#paper').insertAdjacentHTML('beforeend', boxes.map((b, i) => `<button class="barhit" data-do="step bar ${i}" aria-label="Bar ${i + 1}" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px"></button>`).join(''));
    c = await choice();
    if (left()) return null;
    if (c === 'skip') return 'next';
    if (c?.startsWith('bar')) {
      await fixBar(song, Number(c.split(' ')[1]), 1, { left, tempo: 72 });
      if (left()) return null;
      if (round > 0) continue;
    }
  }
}

// ---- 5. Play ----

const BACKING = (() => {
  // Two soft chords that fit every black key.
  const out = [];
  [[42, 49, 58, 61], [39, 46, 58, 61], [42, 49, 58, 61], [47, 54, 58, 63]].forEach((c, bar) => [0, 1, 2, 3, 2, 1].forEach((k, i) => out.push({ at: bar * 6 + i, beats: 1, midi: c[k], hand: 'l' })));
  return out;
})();
async function play() {
  page({
    ask: 'Black keys only', sub: 'Hold the right pedal down. Every black key fits, so play a few, slowly, and listen to them ring.',
    body: `<div class="board" id="strip" data-ring="1">${D.keyboard({ from: 60, to: 88, height: 250, tap: true, names: [], label: 'The black keys' })}</div>`,
    foot: `${button('back', 'Back', 'quiet')}${button('go', 'Start the music', 'go big')}${button('next', 'Last step')}`,
  });
  playable($('#strip'));
  let on = false;
  for (;;) {
    const c = await choice();
    if (left()) return null;
    if (c === 'back') return c;
    if (c === 'next') break;
    if (on) { on = false; piano.stop(); } else if (await soundReady()) {
      on = true;
      (async () => { while (on && !left() && (await piano.play(BACKING, { tempo: 118, length: 24, beatsPerBar: 6, ring: true, loud: { l: 0.8 } })));  })();
    }
    foot(`${button('go', on ? 'Stop the music' : 'Start the music', on ? '' : 'go big')}${button('next', 'Last step', on ? 'go big' : '')}`);
  }
  on = false;
  piano.stop();
  // The new bit comes last, so that it is what you sleep on.
  page({ ask: 'And the new line, once more', sub: 'Slowly and calmly, without the notes. It is the last thing you play today.', body: `<div class="board">${D.keyboard({ from: 55, to: 76, height: 170, tap: true, names: [60], lit: { 64: { hand: 'r', finger: 3 } }, label: 'Start on E with finger 3' })}</div>`, foot: `${button('hear', 'Hear it')}${button('next', 'Finish', 'go big')}` });
  playable($('.board'));
  for (;;) {
    const c = await choice();
    if (left()) return null;
    if (c !== 'hear') return 'next';
    soundReady().then((ok) => { if (ok && !left() && $('.board')) piano.play(tune, { tempo: 76 }); });
  }
}

// ---- The end ----

async function finish(main) {
  main.innerHTML = `<div class="stage" style="grid-template-rows:1fr auto auto"><section class="body" style="max-width:1060px;margin:0 auto;width:100%"><div><p class="ask">Session 1 is done</p><p class="sub">You learned the first line of Jingle Bells by ear, and then you read it. Your first black key is in place.</p></div>
      <div class="two" style="align-items:start;margin-top:20px"><div><h2 style="margin-bottom:12px">How do your hands feel?</h2><div class="chips">${['Fine', 'Tired', 'Pain or tingling'].map((t) => `<button data-do="body ${t}" aria-pressed="false" style="min-height:56px;font-size:20px;padding:8px 22px">${t}</button>`).join('')}</div><p id="body" class="soft" style="margin-top:12px;min-height:4.2em"></p></div>
      <div><h2 style="margin-bottom:12px">Until next time</h2><p style="margin-bottom:14px">Listen to Jingle Bells once or twice. Sit still while you do. Next time you start with this line, before any help.</p><button data-do="hear">Listen to the song</button></div></div></section>
      <section class="foot"><button class="go big" data-do="go today">To Today</button></section>
      <section class="year">${year({ week: 1, passed: 1 })}<div class="foot"><span><b>●</b> You are here: week 1.</span><span><b>1 of 36</b> steps passed</span></div></section></div>`;
}
actions.body = (text, el) => {
  $$('[data-do^="body "]').forEach((b) => b.setAttribute('aria-pressed', b === el));
  $('#body').textContent = { Fine: 'Good. Same length next time.', Tired: 'Stop here and rest. A shorter session tomorrow is just as good.', 'Pain or tingling': 'Stop for today. If it comes back or lasts, see a doctor or a physiotherapist. The app will not suggest exercises against pain.' }[text];
};
