// The first session: five parts, played step by step. Each step is an ordinary async function that
// draws the screen, waits for a tap, and returns 'next', 'back' or nothing when the player has left.
import { $, $$, actions, begin, buttons, countUp, drawNotes, ear, follow, lightKeys, piano, playable, playOrTap, save, soundReady, state, stayAwake, wait } from './ui.js';
import * as D from './draw.js';
import * as M from './music.js';
import { PARTS, STEPS } from './content.js';
import { fixBar } from './player.js';
import { year } from './year.js';

const song = M.songById('jingle');
const LINE = 3; // the first line is bars 1 to 4
const tune = M.events(song, 1, 0, LINE);
const FINGER = { 60: 1, 62: 2, 64: 3, 65: 4, 67: 5 };
const NAMES = ['C', 'C sharp', 'D', 'E flat', 'E', 'F', 'F sharp', 'G', 'A flat', 'A', 'B flat', 'B'];
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
const say = (midi) => (midi === null ? 'something unclear' : NAMES[midi % 12]);
const hears = () => Boolean(state.listen && ear.mic);
const pace = (normal, slow) => (state.slow ? slow : normal);
const GAP = 0.3; // stage 1 has separate notes, so the iPad plays its examples that way too

let step = 0; // the step that is shown
let answer = null;
actions.step = (arg) => answer?.(arg);
const choice = () => new Promise((done) => { answer = done; });
actions.end = () => { piano.stop(); location.hash = 'today'; };
actions.jump = (part) => { state.part = Number(part); state.only = false; if (state.done.includes(1)) state.bit = 0; save(); sessionScreen($('#main')); };
actions.hearing = async () => {
  if (hears()) { ear.stop(); state.listen = false; } else if (await ear.start()) state.listen = true; else return;
  save();
  // Measuring the room takes a moment, and the player may have gone to another screen.
  if (location.hash === '#session' && $('[data-do="hearing"]')) sessionScreen($('#main'), step);
};

const button = (arg, label, kind = '') => `<button class="${kind}" data-do="step ${arg}">${label}</button>`;
const setAsk = (ask, sub = '') => { $('#ask').innerHTML = ask; $('#sub').innerHTML = sub; };
/** Draws a step: what to do on top, always in the same place, the work below it, and the buttons. */
function page({ ask, sub = '', body = '', row = {} }) {
  $('.stage .body').innerHTML = `<div class="say" aria-live="polite"><h1 class="ask" id="ask">${ask}</h1><p class="sub" id="sub">${sub}</p></div><div class="work">${body}</div>`;
  buttons(row);
}
/** The count-in as a heading, and then whose turn it is. */
const countIn = (beats, then, start = `You start after ${beats}.`) => (b) => { if (b < 0) setAsk(countUp(b + beats + 1, beats), start); else if (b === 0) setAsk(...then); };

function header(part) {
  const keys = PARTS.map((p, i) => `<button class="${i === part ? 'on' : state.done.includes(i) ? 'done' : ''}" data-do="jump ${i}" aria-label="Part ${i + 1}, ${p.name}"${i === part ? ' aria-current="step"' : ''}>${i + 1}${i === part ? ` ${p.name}` : ''}</button>`).join('');
  return `<header class="top"><button class="pill" data-do="end">Leave</button><nav class="steps" aria-label="The five parts">${keys}</nav><button class="pill" data-do="hearing" aria-pressed="${hears()}">${hears() ? 'Microphone on' : 'Microphone off'}</button></header>`;
}

/** at: the step to start with, if it is not the first one of the part that was left. */
export async function sessionScreen(main, at = -1) {
  const left = begin(); // true when the player has gone to another screen
  stayAwake();
  // The short version is the bit that matters most: the new bit by ear, and the same once more at the end.
  const flow = state.only
    ? [[sit, 0], [hand, 0], [oneNote, 0], [copy, 1], [onceMore, 1]]
    : [[sit, 0], [hand, 0], [oneNote, 0], [echo, 0], [copy, 1], [read, 2], [ownSong, 3], [blackKeys, 4], [onceMore, 4]];
  if (at < 0) at = Math.max(0, flow.findIndex(([, part]) => part === state.part));
  while (at < flow.length) {
    const [show, part] = flow[at];
    step = at;
    state.part = part;
    save();
    main.innerHTML = `${header(part)}<div class="stage"><section class="body"></section><section class="foot"></section></div>`;
    main.style.minHeight = '100dvh';
    const result = await show(left);
    if (left()) return;
    piano.stop();
    if (result === 'back') { at = Math.max(0, at - 1); continue; }
    if (flow[at + 1]?.[1] !== part && !state.done.includes(part)) state.done.push(part);
    at++;
  }
  if (state.only) enough(main); else finish(main);
}

// ---- 1. Get ready ----

const SEATS = {
  good: [{}, 'Elbows level with the white keys, or a little higher.'],
  low: [{ seat: -62 }, 'Too low: the forearm climbs and the wrist sinks.'],
  high: [{ seat: 34 }, 'Much too high: you lean on the keys.'],
  up: [{ shoulders: 22 }, 'Shoulders up: breathe out and let them drop.'],
};
actions.seat = (id) => {
  $('#seat').innerHTML = D.player({ ...SEATS[id][0], label: SEATS[id][1] });
  $('#seat-text').textContent = SEATS[id][1];
  $$('[data-do^="seat "]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `seat ${id}`));
};
actions.check = (_, el) => el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true');

async function sit() {
  const look = [['good', 'Good'], ['low', 'Too low'], ['high', 'Too high'], ['up', 'Shoulders up']];
  $('.stage .body').innerHTML = `<div class="two" style="margin:auto 0"><div><div id="seat">${D.player({ label: SEATS.good[1] })}</div>
        <p id="seat-text" class="soft" style="text-align:center;min-height:1.5em;margin:4px 0 10px" aria-live="polite">${SEATS.good[1]}</p>
        <div class="chips" style="justify-content:center">${look.map(([id, name]) => `<button data-do="seat ${id}" aria-pressed="${id === 'good'}">${name}</button>`).join('')}</div></div>
      <div><h1 style="margin-bottom:20px">First, sit well</h1><div class="checks">
        ${['Front half of the bench, feet flat', 'Upper arms hang from the shoulders', 'Elbows as high as the white keys. If they are lower, raise the bench', 'Wrist level, fingertip firm'].map((t) => `<button data-do="check" aria-pressed="false">${t}</button>`).join('')}
      </div><p class="soft" style="margin-top:18px">To check alone, slide your forearms straight towards the keys. If they meet the wood below the keys, you sit too low. No knob on the bench? Use a firm cushion.</p></div></div>`;
  buttons({ main: button('next', 'I sit well', 'go big') });
  return choice();
}

async function hand() {
  page({
    ask: 'Your right hand first', sub: 'The thumb is 1, the long finger is 3 and the little finger is 5.',
    body: `<div style="width:min(660px, 58vh);margin:0 auto">${D.fingerMap()}</div>
      <p class="sub" style="color:var(--ink)">On the guitar, 1 is the index finger. Here it is the thumb.<br><b style="color:var(--r)">Blue</b> always means the right hand, <b style="color:var(--l)">orange</b> the left.</p>`,
    row: { left: button('back', 'Back', 'quiet'), main: button('next', 'Next', 'go big') },
  });
  return choice();
}

async function oneNote(left) {
  const pics = [['lift', 'Lift', 'The arm lifts, the hand hangs.'], ['drop', 'Drop', 'Let the arm fall. Do not hit. Finger 3 lands and stays firm.'], ['rest', 'Rest', 'Keep the key down, but stop pushing. The note rings on.'], ['float', 'Float', 'The wrist floats up and takes the finger along.']];
  page({
    ask: 'One good sound', sub: 'Right hand, finger 3, on D: the white key in the middle of a pair of black keys. Take the one nearest the middle of your piano.',
    body: `<div class="pics">${pics.map(([kind, name, text]) => `<figure>${D.sideHand(kind, { label: `${name}: ${text}` })}<figcaption><b>${name}</b>${text}</figcaption></figure>`).join('')}</div>
      <div class="row" style="flex-wrap:nowrap;gap:32px"><div class="strip" style="flex:1.2">${D.keyboard({ from: 48, to: 67, height: 100, tap: true, names: [60], lit: { 50: { hand: 'l', finger: 3, soft: true }, 62: { hand: 'r', finger: 3 } }, label: 'D for the right hand, and one octave lower D for the left hand, both with finger 3' })}</div>
      <p style="flex:1">Five times, slowly, with a breath in between. Then three times with the left hand, on the D one octave lower. <b>Nothing should hurt. If it does, stop.</b></p></div><p id="help" class="soft" role="status" style="margin:14px 0 0;min-height:1.5em;text-align:center"></p>`,
    row: { left: button('back', 'Back', 'quiet') + button('hear', 'Hear it'), main: button('next', 'Next', 'go big') },
  });
  playable($('.strip'));
  for (;;) {
    const c = await choice();
    if (c !== 'hear') return c;
    soundReady().then((ok) => { if (ok && !left() && $('.pics')) piano.play([{ at: 0, beats: 2.6, midi: 62, hand: 'r' }], { tempo: 60, length: 3 }); });
    $('#help').textContent = 'No sound? Swipe down from the top right corner of the iPad, turn off Silent Mode and raise the volume.';
  }
}

const RHYTHM = [0, 1, 2, 4, 5, 6]; // short short long, short short long
async function echo(left) {
  const long = (i) => (i % 3 === 2 ? 2 : 1);
  const title = ['Echo the rhythm', 'Keep your toes on the floor and lift your heels on every beat. Listen once, then play it back with finger 3 on G.'];
  page({
    ask: title[0], sub: title[1],
    body: `<div class="blocks" id="blocks">${RHYTHM.map((_, i) => `<i style="flex:${long(i)}">${long(i) === 2 ? 'long' : 'short'}</i>`).join('')}</div>
      <p id="told" class="sub" style="margin-top:34px;min-height:1.5em" role="status"></p><div class="strip narrow">${D.keyboard({ from: 60, to: 71, height: 120, tap: true, names: [60], lit: { 67: { hand: 'r', finger: 3 } }, label: 'G, with finger 3' })}</div>`,
    row: { left: button('back', 'Back', 'quiet'), main: button('go', 'Start', 'go big'), right: button('next', 'Next') },
  });
  const taps = [];
  let open = 0; // from when on taps count, or 0
  const heard = (midi, at) => { if (open && at > open && midi !== null && midi % 12 === 7) taps.push(at); }; // only G counts, not the clicks
  playable($('.strip'), (_, at) => heard(67, at));
  for (;;) {
    const c = await choice();
    if (left()) return null;
    if (c !== 'go') return c;
    if (!(await soundReady())) continue;
    taps.length = 0;
    const tempo = 76;
    const beat = 60000 / tempo;
    const notes = RHYTHM.map((at, i) => ({ at, beats: long(i) * 0.9, midi: 67, hand: 'r', i }));
    const marks = $$('#blocks i');
    marks.forEach((m) => { m.classList.remove('now'); $('b', m)?.remove(); });
    $('#told').textContent = '';
    buttons({ main: button('stop', 'Stop', 'big') });
    let zero = 0;
    const listening = hears() ? (async () => { while (!left() && !open && zero === 0) await wait(30); while (open && !left()) { const n = await ear.note(() => !open || left()); if (n) heard(n.midi, n.at); } })() : null;
    const stopped = await playOrTap(choice(), notes, {
      tempo, countIn: 4, length: 16, clicks: true,
      onNotes: ([n]) => { marks.forEach((m) => m.classList.remove('now')); marks[n.i].classList.add('now'); },
      onBeat: (b) => {
        if (b < 0) setAsk(countUp(b + 5, 4), 'First you listen.');
        if (b === 0) setAsk('Listen', 'Your turn comes right after.');
        if (b === 4) setAsk('Your turn after this', 'Finger 3 on G.');
        if (b === 7) open = performance.now() + beat * 0.4; // many people come in a little early
        if (b === 8) { zero = performance.now(); marks.forEach((m) => m.classList.remove('now')); setAsk('You play', 'Play it back, with the clicks.'); }
      },
    });
    open = 0;
    if (zero === 0) zero = -1;
    await listening;
    if (left()) return null;
    marks.forEach((m) => m.classList.remove('now'));
    if (stopped !== null) { setAsk(...title); buttons({ left: button('back', 'Back', 'quiet'), main: button('go', 'Start', 'go big'), right: button('next', 'Next') }); continue; }
    // One or two taps on the drawn key are only a try: then the echo was played on the piano.
    if (taps.length < (hears() ? 1 : 3)) {
      setAsk('Did it sound the same?', 'If not, once more. It comes slowly for most people, so there is a short echo in every session.');
      buttons({ left: button('back', 'Back', 'quiet') + button('go', 'Once more'), main: button('next', 'Next', 'go big') });
      continue;
    }
    // You judge first, as everywhere.
    setAsk('How was it?', 'Trust your ear first. Then I show you what I heard.');
    buttons({ main: button('miss', 'Not yet', 'big') + button('right', 'Yes, that was it', 'big') });
    await choice();
    if (left()) return null;
    // Show where each tap came, against where it should be.
    let good = 0;
    const off = [];
    RHYTHM.forEach((at, i) => {
      const near = taps.map((t) => t - zero - at * beat).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
      if (Math.abs(near) > beat * 0.6) return;
      if (Math.abs(near) < 130) good++;
      off.push(near);
      marks[i].insertAdjacentHTML('beforeend', `<b style="left:${Math.max(-6, (near / beat / long(i)) * 100)}%"></b>`);
    });
    const mean = off.reduce((sum, d) => sum + d, 0) / off.length;
    const even = off.length === 6 && off.every((d) => Math.abs(d - mean) < 100);
    setAsk(good === 6 ? 'All six on the beat' : even ? `The right rhythm, a little ${mean > 0 ? 'late' : 'early'}` : good ? `${COUNT[good]} of six on the beat` : 'Not with the clicks yet', 'The small marks show where you played.');
    buttons({ left: button('back', 'Back', 'quiet') + button('go', 'Once more'), main: button('next', 'Next', 'go big') });
  }
}

// ---- 2. Copy ----

// Which notes of the line each bit holds, and how many notes are on paper afterwards.
const BITS = [
  { notes: [0, 1, 2], shows: 6, title: 'Three of the same', hint: 'One small drop of the arm for each note.', seen: 'The same three notes. They come twice in the line. Play them again while you look at them.' },
  { notes: [6, 7, 8], shows: 9, title: 'Up, then down', hint: 'The little finger takes the high note, the thumb the low one.' },
  { notes: [8, 9, 10], shows: 11, title: 'Back up', hint: 'The thumb first, and then the next two fingers.' },
  { notes: [6, 7, 8, 9, 10], shows: 11, title: 'The two joined', hint: 'The last two bits, one after the other.' },
];
const middle = (lit = {}) => D.keyboard({ from: 55, to: 76, height: 130, tap: true, names: [60], lit, label: Object.keys(lit).length ? 'The keys to play' : 'The middle of the keyboard' });

async function copy(left) {
  let i = Math.min(state.bit, BITS.length - 1);
  let waits = true; // the first sound after opening this part waits for a tap
  while (i < BITS.length) {
    state.bit = i;
    save();
    const bit = BITS[i];
    const notes = bit.notes.map((k) => tune[k]);
    const played = notes.map((n) => ({ ...n, at: n.at - notes[0].at }));
    const before = i ? BITS[i - 1].shows : 0;
    const title = `${i + 1} of ${BITS.length}: ${bit.title}`;
    page({
      ask: 'Listen', sub: `${title}. Hands in your lap. You hear it three times.`,
      body: `<div id="paper" class="board"></div><div class="dots" id="dots" aria-hidden="true">${notes.map(() => '<i></i>').join('')}</div><div class="strip" id="strip">${middle()}</div>`,
    });
    const paper = drawNotes($('#paper'), (perLine) => M.toAbc(song, 1, { last: LINE, chords: false, fingers: 'none', words: false, perLine }), { height: Math.max(130, innerHeight - 640), max: 3, min: 0.9, label: 'The first line of Jingle Bells, as far as you have played it' });
    paper.r.forEach((el, k) => el.classList.toggle('veil', k >= before));
    const strip = $('#strip');
    const dots = $$('#dots i');
    const rings = (show) => { $('#dots').style.visibility = show ? 'visible' : 'hidden'; };
    rings(false);
    let onKey = null;
    playable(strip, (midi) => onKey?.(midi));

    /** Plays the bit, or only its first notes. Returns what was tapped meanwhile, or null. */
    const hear = async ({ times = 1, help = false, tempo = song.tempo, count = played.length, tap = new Promise(() => {}) } = {}) => {
      const ok = await soundReady();
      if (left()) return null;
      if (!ok) return 'nosound';
      const list = played.slice(0, count);
      const length = Math.ceil(Math.max(...list.map((n) => n.at + n.beats)) / 2) * 2;
      rings(true);
      for (let round = 1; round <= times; round++) {
        if (times > 1) $('#sub').textContent = `${title}. ${COUNT[count]} notes, time ${round} of ${times}.${round === times ? ' Hum along.' : ''}`;
        const tapped = await playOrTap(tap, list, { tempo, length, gap: GAP, onNotes: ([n]) => { dots.forEach((d, j) => d.classList.toggle('sing', j === list.indexOf(n))); if (help) lightKeys(strip, [n]); } });
        dots.forEach((d) => d.classList.remove('sing'));
        if (help) lightKeys(strip, []);
        if (tapped !== null || left()) return tapped;
      }
      return null;
    };

    if (waits) {
      buttons({ left: button('back', 'Back', 'quiet'), main: button('listen', 'Listen', 'go big') });
      const c = await choice();
      if (left()) return null;
      if (c === 'back') { if (i === 0) return 'back'; i--; continue; }
      waits = false;
    } else { await wait(700); if (left()) return null; }
    buttons({ left: i ? button('back', 'Back', 'quiet') : '', main: button('turn', 'I have it, my turn', 'big') });
    // The first time the keys light up. After that the ear has to do it.
    const early = await hear({ times: 3, help: i === 0, tap: choice() });
    if (left()) return null;
    if (early === 'nosound') { waits = true; continue; }
    if (early === 'back') { i--; continue; }

    let misses = 0;
    let small = false; // only the first notes
    let on = false;
    while (!on) {
      const want = small ? Math.ceil(notes.length / 2) : notes.length;
      const part = notes.slice(0, want);
      const names = part.map((n) => say(n.midi));
      const shown = misses > 0;
      const heard = [];
      dots.forEach((d, k) => { d.className = ''; d.hidden = k >= want; d.textContent = shown && k < want ? names[k] : ''; });
      rings(shown || hears());
      strip.innerHTML = middle(shown ? Object.fromEntries(part.map((n) => [n.midi, { hand: 'r', finger: FINGER[n.midi] }])) : { [notes[0].midi]: { hand: 'r', finger: FINGER[notes[0].midi], soft: true } });
      const judge = i === 0 && !hears() && !shown ? ' The iPad cannot hear you now, so you are the judge.' : '';
      setAsk('Your turn', shown ? `Play ${names.join(', ')}. Slower is fine.` : `Right hand. Start on ${names[0]} with finger ${FINGER[notes[0].midi]}. ${bit.hint}${judge}`);
      buttons({
        left: button('again', 'Hear it again') + (shown ? '' : button('keys', 'Show the keys')),
        main: button('miss', 'Not yet', 'big') + button('right', 'Yes, that was it', 'big'),
        right: misses ? button('skip', 'Go on anyway') : '',
      });
      // Notes come from the piano, if listening is on, or from taps on the drawn keys.
      let open = true;
      let timer = 0;
      onKey = (midi) => {
        if (heard.length >= want) { heard.length = 0; dots.forEach((d) => d.classList.remove('heard')); }
        heard.push(midi);
        rings(true);
        dots[heard.length - 1].classList.add('heard');
        clearTimeout(timer);
        if (heard.length === want) timer = setTimeout(() => { if (open && !left()) setAsk('How was it?', 'Trust your ear first. Then I tell you what I heard.'); }, 600);
      };
      if (hears()) (async () => { while (open && !left()) { const n = await ear.note(() => !open || left()); if (n && open && n.midi !== null) onKey?.(n.midi); } })();
      let own = await choice();
      open = false;
      onKey = null;
      clearTimeout(timer);
      if (left()) return null;
      if (own === 'again') { buttons({ main: button('turn', 'My turn', 'big') }); setAsk('Listen', title); await hear({ help: shown, count: want, tempo: shown ? 60 : song.tempo, tap: choice() }); if (left()) return null; continue; }
      if (own === 'keys') { misses = Math.max(1, misses); continue; }
      if (own === 'skip') break;

      // Fewer taps than notes, with the microphone off, are only a try: then the piano was played.
      if (heard.length === want || (heard.length && hears())) {
        const wanted = part.map((n) => n.midi);
        const wrong = heard.findIndex((m, k) => m !== wanted[k]);
        const same = wrong === -1 && heard.length === want;
        const shift = heard[0] - wanted[0];
        const octave = !same && heard.length === want && shift % 12 === 0 && heard.every((m, k) => m - wanted[k] === shift);
        dots.forEach((d, k) => { if (heard[k] !== undefined) d.textContent = say(heard[k])[0]; });
        const told = `I heard ${heard.map(say).join(', ')}`;
        const verdict = same ? `${told}. That is it.` : octave ? `The right notes, but too ${shift > 0 ? 'high' : 'low'} on the piano. Start on the ${names[0]} just to the right of middle C.`
          : heard.length < want ? `${told}, and then nothing.` : `${told}. Note ${wrong + 1} should be ${names[wrong]}.`;
        setAsk(same ? (own === 'right' ? 'Your ear was right' : 'It was better than you thought') : own === 'miss' ? 'Your ear was right: not yet' : 'Listen once more', verdict);
        buttons(same ? { main: button('ok', 'Go on', 'go big') } : { left: '', main: button('retry', 'Try again', 'go big'), right: button('skip', 'Go on anyway') });
        const c = await choice();
        if (left()) return null;
        if (c === 'skip') break;
        own = same ? 'right' : 'miss';
      }
      if (own === 'right') {
        if (!small) { on = true; continue; }
        small = false;
        setAsk('Good. Now all of it', `${names.join(', ')}, and then the rest.`);
        buttons({ main: button('turn', 'My turn', 'big') });
        await hear({ help: true, tempo: 60, tap: choice() });
        if (left()) return null;
        continue;
      }
      misses++;
      if (misses >= 4) {
        setAsk('Leave this bit for today', 'It often goes better tomorrow.');
        buttons({ left: button('retry', 'Once more'), main: button('skip', 'Go on', 'go big') });
        const c = await choice();
        if (left()) return null;
        if (c === 'skip') break;
        misses = 1;
        small = false;
        continue;
      }
      small = misses > 1;
      const less = Math.ceil(notes.length / 2);
      setAsk(small ? 'We make it smaller' : 'That is normal', small ? `Only the first ${COUNT[less].toLowerCase()} notes.` : 'Listen once more, slowly. The keys light up.');
      buttons({ main: button('turn', 'My turn', 'big') });
      dots.forEach((d, k) => { d.className = ''; d.textContent = ''; d.hidden = small && k >= less; });
      await hear({ help: true, tempo: 60, count: small ? less : notes.length, tap: choice() });
      if (left()) return null;
    }

    // Only now the same notes on paper. The keyboard stays, so that nothing jumps.
    const last = i === BITS.length - 1;
    const shows = Math.max(before, bit.shows);
    rings(false);
    strip.innerHTML = middle();
    paper.r.forEach((el, k) => { el.classList.toggle('veil', k >= shows); el.classList.toggle('fresh', k >= before && k < shows); });
    setAsk(last ? 'That is the whole first line' : 'Now you see it', last ? 'Now play all of it, from the first E. Slowly, while you look at the notes.' : bit.seen ?? 'The same notes, written. Play them again while you look at them.');
    buttons({ left: button('hear', last ? 'Hear the line' : 'Hear the line so far'), main: button('next', last ? 'Done, go on' : 'Next bit', 'go big') });
    for (;;) {
      const c = await choice();
      if (left()) return null;
      if (c !== 'hear') break;
      const so = tune.slice(0, shows);
      const light = follow(paper, so);
      soundReady().then((ok) => { if (ok && !left() && paper.r[0].isConnected) piano.play(so, { tempo: 72, gap: GAP, onNotes: (n) => light.now(n) }).then(() => light.clear()); });
    }
    piano.stop();
    i++;
  }
  return 'next';
}

// ---- 3. Read ----

let lineSeed = 1;
const slower = () => button('pace', state.slow ? 'Faster' : 'Slower');

async function read(left) {
  for (;;) {
    const line = M.readingLine(song, lineSeed);
    const notes = M.events(line, 1);
    page({ ask: 'Which note does it start on?', sub: 'A new line, with the rhythm you just played.', body: '<div id="paper" class="board"></div><p id="told" class="sub" style="min-height:2.9em" role="status"></p>' });
    const room = { height: Math.max(200, innerHeight - 560), max: 3, min: 0.9, label: 'A new line to read' };
    let paper = drawNotes($('#paper'), (perLine) => M.toAbc(line, 1, { chords: false, words: false, perLine }), room);
    const firstMidi = notes[0].midi;
    const options = [...new Set([60, 64, 67, firstMidi])].sort((a, b) => a - b);
    buttons({ left: button('back', 'Back', 'quiet'), main: options.map((m) => button(`is ${m}`, NAMES[m % 12], 'big')).join('') });
    for (let known = false; !known;) {
      const c = await choice();
      if (left()) return null;
      if (c === 'back') return 'back';
      known = c === `is ${firstMidi}`;
      $('#told').textContent = known ? '' : 'Look again. Middle C has a short line of its own below the staff. E sits on the lowest line. G sits on the second line from below, where the clef curls around it.';
    }
    paper.r[0].classList.add('now');
    const steps = notes.map((n, i) => (i === 0 ? NAMES[n.midi % 12] : n.midi === notes[i - 1].midi ? 'same' : n.midi > notes[i - 1].midi ? 'up' : 'down'));
    const start = `Start on ${NAMES[firstMidi % 12]} with finger ${line.start.finger}.`;
    setAsk('Say it: up, down or same', `${start} Then play it in time.`);
    let told = false; // up, down and same stand under the notes
    let row = () => buttons({ left: button('steps', told ? 'Hide the words' : 'Show me') + slower(), main: button('go', 'Count me in', 'go big'), right: button('skip', 'Next part') });
    row();
    let tapped = null;
    for (;;) {
      const c = tapped ?? await choice();
      tapped = null;
      if (left()) return null;
      if (c === 'skip') return 'next';
      if (c === 'other') { lineSeed++; break; }
      if (c === 'pace') { state.slow = !state.slow; save(); row(); continue; }
      if (c === 'steps') {
        // The words go right under their notes.
        told = !told;
        line.tune.flat().forEach((n, i) => { n.word = steps[i]; });
        paper = drawNotes($('#paper'), (perLine) => M.toAbc(line, 1, { chords: false, words: told, perLine }), room);
        row();
        continue;
      }
      if (c !== 'go' && c !== 'hear') { row(); continue; }
      if (!(await soundReady())) continue;
      paper.r.forEach((el) => el.classList.remove('now'));
      const tempo = pace(72, 54);
      if (c === 'go') {
        // No help on the screen while you read. Only the beat.
        const got = [];
        let open = true;
        if (hears()) (async () => { while (open && !left()) { const n = await ear.note(() => !open || left()); if (n && open && n.midi !== null && n.midi < 80) got.push(n.midi); } })();
        buttons({ main: button('stop', 'Stop', 'big') });
        await playOrTap(choice(), [], { tempo, countIn: 4, length: 16, clicks: true, onBeat: countIn(4, ['You play', 'Keep going, also after a mistake.'], start) });
        await wait(got.length ? 500 : 0);
        open = false;
        if (left()) return null;
        const right = got.filter((m, i) => m === notes[i]?.midi).length;
        $('#told').textContent = got.length ? `I heard ${right} of ${notes.length} notes in the right place.` : '';
        setAsk('Was that the line?', 'Hear it and compare.');
      } else {
        const light = follow(paper, notes);
        tapped = await playOrTap(choice(), notes, { tempo, length: 16, gap: GAP, onNotes: (n) => light.now(n) });
        light.clear();
        if (left()) return null;
      }
      row = () => buttons({ left: button('hear', 'Hear it') + slower() + button('go', 'Once more'), main: button('skip', 'Next part', 'go big'), right: button('other', 'Another line') });
      if (tapped === null) row();
    }
  }
}

// ---- 4. Your song ----

async function ownSong(left) {
  let quick = false; // everything went well, and now a little faster
  let go = false; // start counting at once
  for (;;) {
    const intro = ['Play the line you learned', 'You play the tune with your right hand. The iPad plays one low note under each bar.'];
    page({ ask: intro[0], sub: intro[1], body: '<div id="paper" class="board"></div>' });
    const paper = drawNotes($('#paper'), (perLine) => M.toAbc(song, 2, { last: LINE, chords: false, perLine }), { height: Math.max(260, innerHeight - 400), max: 2.8, min: 0.85, label: 'The first line of Jingle Bells' });
    const notes = M.events(song, 2, 0, LINE);
    const light = follow(paper, notes);
    let c = go ? 'go' : null;
    go = false;
    for (;;) {
      if (c === null) {
        buttons({ left: button('back', 'Back', 'quiet') + button('hear', 'Hear it first') + slower(), main: button('go', 'Count me in', 'go big'), right: button('skip', 'Next part') });
        c = await choice();
      }
      if (left()) return null;
      if (c === 'back') return 'back';
      if (c === 'skip') return 'next';
      if (c === 'pace') { state.slow = !state.slow; save(); c = null; continue; }
      if ((c !== 'go' && c !== 'hear') || !(await soundReady())) { c = null; continue; }
      const me = c === 'go';
      buttons({ main: button('stop', 'Stop', 'big') });
      if (!me) setAsk('Listen', 'This is how it sounds with both hands.');
      const tempo = quick ? 88 : pace(72, 56);
      const cut = await playOrTap(choice(), notes, { tempo, countIn: me ? 4 : 0, length: 16, mute: { r: me }, onNotes: (n) => light.now(n, (x) => !me || x.hand === 'l'), onBeat: me ? countIn(4, ['You play', 'Keep going, also after a mistake.'], 'Finger 3 on E. You start after 4.') : null });
      light.clear();
      if (left()) return null;
      c = null;
      if (me && cut === null) break;
      setAsk(...intro);
    }
    setAsk('Where did it go wrong?', 'Tap that bar. A bar (takt) is the space between two upright lines.');
    $('#paper').insertAdjacentHTML('beforeend', paper.bars().map((at, i) => `<button class="barhit pick" data-do="step bar ${i}" aria-label="Bar ${i + 1}" style="${at}"></button>`).join(''));
    buttons({ left: button('go', 'Play it again'), main: button('fine', 'Nowhere, go on', 'go big') });
    c = await choice();
    if (left()) return null;
    if (c === 'go') { go = true; continue; }
    if (c?.startsWith('bar')) {
      await fixBar(song, Number(c.split(' ')[1]), 1, { left, tempo: pace(72, 56) });
      if (left()) return null;
      $('#main').innerHTML = `${header(3)}<div class="stage"><section class="body"></section><section class="foot"></section></div>`;
      continue;
    }
    if (quick || state.slow) return 'next';
    // Nothing went wrong: there is time for one round a little faster.
    quick = true;
    $$('.barhit').forEach((b) => b.remove());
    setAsk('Good. Once more, a little faster?', 'At the speed of the song.');
    buttons({ main: button('go', 'Count me in', 'go big'), right: button('skip', 'Next part') });
    c = await choice();
    if (left()) return null;
    if (c !== 'go') return 'next';
    go = true;
  }
}

// ---- 5. Play ----

// Two soft chords that fit every black key.
const BACKING = [[42, 49, 58, 61], [39, 46, 58, 61], [42, 49, 58, 61], [47, 54, 58, 63]]
  .flatMap((c, bar) => [0, 1, 2, 3, 2, 1].map((k, i) => ({ at: bar * 6 + i, beats: 1, midi: c[k], hand: 'l' })));

async function blackKeys(left) {
  page({
    ask: 'Black keys only', sub: 'Press the pedal furthest to the right with your right foot, and keep it down. Every black key fits, so play a few, slowly, and listen to them ring.',
    body: `<div class="board" id="strip" data-ring="1">${D.keyboard({ from: 60, to: 83, height: 170, tap: true, names: [60], label: 'The black keys' })}</div>`,
  });
  playable($('#strip'));
  let on = false;
  const row = () => buttons({ left: button('back', 'Back', 'quiet') + (on ? button('go', 'Stop the music') : ''), main: on ? button('next', 'Last step', 'go big') : button('go', 'Start the music', 'go big'), right: on ? '' : button('next', 'Last step') });
  row();
  for (;;) {
    const c = await choice();
    if (left()) return null;
    if (c === 'back' || c === 'next') { on = false; piano.stop(); return c; }
    if (on) { on = false; piano.stop(); row(); continue; }
    if (!(await soundReady()) || left()) continue;
    on = true;
    row();
    (async () => { for (let after = false; on && !left() && (await piano.play(BACKING, { tempo: 118, length: 24, beatsPerBar: 6, ring: true, loud: { l: 0.8 }, round: true, after })); after = true); })();
  }
}

/** The new bit comes last, so that it is what you sleep on. */
async function onceMore(left) {
  page({
    ask: 'And the new line, once more', sub: 'Slowly and calmly, without the notes. It is the last thing you play today. Start on E with finger 3.',
    body: `<div class="strip" id="strip">${middle({ 64: { hand: 'r', finger: 3 } })}</div>`,
    row: { left: button('back', 'Back', 'quiet') + button('hear', 'Hear it'), main: button('next', 'Finish', 'go big') },
  });
  playable($('#strip'));
  for (;;) {
    const c = await choice();
    if (left()) return null;
    if (c !== 'hear') return c;
    soundReady().then((ok) => { if (ok && !left() && $('#strip')) piano.play(tune, { tempo: 72, gap: GAP }); });
  }
}

// ---- The end ----

const HANDS = {
  Fine: 'Good. Same length next time.',
  Tired: 'Stop here and rest. A shorter session tomorrow is just as good.',
  'Pain or tingling': 'Stop for today. If it comes back or lasts, see a doctor or a physiotherapist. The app will not suggest exercises against pain.',
};
actions.body = (text, el) => {
  $$('[data-do^="body "]').forEach((b) => b.setAttribute('aria-pressed', b === el));
  $('#body').textContent = HANDS[text];
};
/** The first step of the path: the player decides whether it is passed. */
actions.key = (yes) => { state.key = yes === 'yes'; save(); $('#year').innerHTML = ending(); $$('[data-do^="key "]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `key ${yes}`)); };
const ending = () => `${year({ week: 1, passed: state.key ? 1 : 0 })}<div class="foot2"><span><b>●</b> You are here: week 1.</span><span>${state.key ? `<b>${STEPS[0].text}:</b> your first black key is in place.` : `<b>0 of ${STEPS.length}</b> steps passed`}</span></div>`;

function finish(main) {
  Object.assign(state, { ended: true, part: 0, bit: 0, key: null, slow: false });
  save();
  // Opening the page again leads to Today and not back into the last step.
  history.replaceState(null, '', '#today');
  const pick = (name, list) => list.map(([arg, text]) => `<button data-do="${name} ${arg}" aria-pressed="false">${text}</button>`).join('');
  main.innerHTML = `<div class="stage" style="grid-template-rows:1fr auto auto"><section class="body" style="max-width:1120px;margin:0 auto;width:100%;padding-top:7vh"><div class="say"><h1 class="ask">Session 1 is done</h1><p class="sub">You learned the first line of Jingle Bells by ear, and then you read it.</p></div>
      <div class="work"><div class="set">
        <div><h2>Did you sit well, with a free arm?</h2><p class="soft">That is the first step on the path. You decide.</p><div class="row">${pick('key', [['yes', 'Yes, put the key in place'], ['no', 'Not yet']])}</div></div>
        <div><h2>How do your hands feel?</h2><div class="row">${pick('body', Object.keys(HANDS).map((t) => [t, t]))}</div><p id="body" class="soft" style="min-height:4.2em" role="status"></p></div>
        <div style="grid-column:1/-1"><h2>Until next time</h2><p>Listen to Jingle Bells once or twice, and sit still while you do. Next time you start with this line, before any help.</p></div></div></div></section>
      <section class="foot"></section><section class="year" id="year">${ending()}</section></div>`;
  buttons({ left: '<button data-do="hear">Listen to the song</button>', main: '<button class="go big" data-do="go today">To Today</button>' });
}

function enough(main) {
  Object.assign(state, { only: false, part: 2 });
  save();
  history.replaceState(null, '', '#today');
  main.innerHTML = '<div class="stage"><section class="body"><div class="say" style="margin-top:22vh"><h1 class="ask">That is enough for today</h1><p class="sub">Five minutes count too. You know the first line of Jingle Bells by ear. Listen to it once more tonight, and sit still while you do.</p></div></section><section class="foot"></section></div>';
  buttons({ main: '<button class="go big" data-do="go today">Stop here</button>', right: '<button data-do="start 2">Go on with Read</button>' });
}
