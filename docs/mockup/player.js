// The song player, and the exercise that fixes one bar.
import { $, $$, actions, begin, buttons, countUp, drawNotes, follow, keepInView, lightKeys, piano, playOrTap, roomBelow, save, soundReady, state, stayAwake, wait, wholeLines } from './ui.js';
import * as D from './draw.js';
import * as M from './music.js';

const { esc } = D;
const tempos = {};
let who = { r: 'ipad', l: 'ipad' };
let words = true;

/** A song opens at the tempo of the lesson. The tempo it is sung at is one tap away. */
const learning = (song) => song.learn ?? (song.chart || song.unit === 8 ? song.tempo : Math.min(song.tempo, 72));
/** How many beats to count first. A pickup eats the end of the count, as a conductor does it. */
const countBeats = (song, lead) => { const bar = song.beats === 2 ? 4 : song.beats; const n = bar - lead; return n >= 3 ? n : bar + n; };

export function playerScreen(main) {
  const left = begin();
  stayAwake();
  const song = M.songById(state.song);
  const chart = Boolean(song.chart);
  const levels = chart ? M.CHART_LEVELS : M.LEVELS;
  let level = state.level;
  let tempo = tempos[song.id] ?? learning(song);
  let from = null; // the chosen bars, or null for the whole song
  let to = null;
  let playing = false;
  let run = 0; // which start of the music counts
  let here = 0; // the bar that sounds
  let moved = false; // tempo or hands changed while it played
  let picking = false; // "Fix a bar" waits for a bar
  let drawn = null;
  let more = null;

  main.classList.add('fixed');
  main.innerHTML = `<header class="top"><button class="pill" data-do="go songs">Songs</button>
      <div class="title"><h1>${esc(song.title)}</h1><p class="soft">${chart ? `Chords, in ${song.key}` : esc(song.by)}</p></div>
      <p id="count" class="topcount" hidden></p>
      <div class="end"><span class="soft">${chart ? 'Hands' : 'Left hand'}</span><div class="group levels5${chart ? '' : ' lefthand'}" role="group" aria-label="${chart ? 'What your hands do' : 'What your left hand does'}">${levels.map((l) => `<button data-do="plevel ${l.n}" aria-label="Level ${l.n}, ${l.name}">${l.n}</button>`).join('')}</div><b id="levelname"></b>
      ${chart || song.wordless ? '' : `<button class="pill" data-do="words" aria-pressed="${words}">Words</button>`}</div></header>
    <div class="player"><div class="sheet-frame"><section class="music" id="music"></section></div><section id="under"></section>
      <section class="deck">
        <button class="go big" id="playbutton" data-do="play">Play</button>
        <div class="group" role="group" aria-label="Tempo"><button data-do="tempo -4" aria-label="Slower">−</button><span class="num" id="tempo"></span><button data-do="tempo 4" aria-label="Faster">+</button></div>
        <button data-do="sung" id="sung">Singing tempo</button>
        <div class="who" role="group" aria-label="Who plays which hand">${[['l', 'Left hand'], ['r', 'Right hand']].map(([h, name]) => `<button class="${h}" data-do="who ${h}">${name}<span></span></button>`).join('')}</div>
        <button data-do="fix" id="fixbutton">Fix a bar</button>
        <button data-do="whole" id="whole" hidden>Whole song</button>
      </section></div>`;

  const chosen = () => from !== null;
  const range = () => (chosen() ? [Math.min(from, to), Math.max(from, to)] : [0, song.tune.length - 1]);
  const say = (text) => { $('#count').hidden = !text; $('#count').innerHTML = text; $('.title').hidden = Boolean(text); };

  function draw() {
    const music = $('#music');
    const under = $('#under');
    $$('[data-do^="plevel"]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `plevel ${level}`));
    $('#levelname').textContent = levels[level - 1].name;
    if (chart) {
      const rows = Math.ceil(song.harmony.length / 4);
      music.innerHTML = `<div class="chart">${song.harmony.map((bar, i) => `<button class="chordbar" data-do="bar ${i}" style="min-height:${Math.max(48, Math.min(250, Math.round((innerHeight - 478) / rows) - 12))}px;font-size:min(${rows > 4 ? 26 : rows > 2 ? 40 : 68}px, 5.5vw)">${bar.map((c) => `<span>${esc(c)}</span>`).join('')}</button>`).join('')}</div>`;
      under.innerHTML = `<div style="max-width:1180px;margin:0 auto">${D.keyboard({ from: 36, to: 74, height: 170, tap: true, names: [60], label: 'The keys of the chord that sounds' })}</div>`;
      showChord(M.events(song, Math.min(3, level), 0, 0));
    } else {
      hands();
      music.innerHTML = '<div id="paper"></div>';
      const paper = $('#paper');
      const letters = level > 2; // the chord names belong to the chords of the left hand
      drawn = drawNotes(paper, (perLine) => M.toAbc(song, level, { words, perLine, chords: letters }), { height: music.clientHeight - 12, lines: 2, max: 1.95, min: innerWidth > 1000 ? 1.3 : 1.15, label: `${song.title}, written notes` });
      const shift = song.lead.length ? -1 : 0; // the first box is the pickup
      paper.insertAdjacentHTML('beforeend', drawn.bars().map((at, i) => (i + shift < 0 ? '' : `<button class="barhit" data-do="bar ${i + shift}" aria-label="Bar ${i + shift + 1}" style="${at}"></button>`)).join(''));
      music.scrollTop = 0;
      roomBelow(music);
      const tell = (yes) => { const el = $('.more'); if (el) el.style.visibility = yes ? '' : 'hidden'; };
      more ??= wholeLines(music, tell);
      music.dispatchEvent(new Event('scroll'));
    }
    marks();
  }

  /** Shows where the hands start: at the first bar, or at the first of the chosen bars. It fades while the music plays. */
  function hands() {
    const [a, b] = range();
    const where = !chosen() ? 'Your hands start here' : a === b ? `Bar ${a + 1} starts here` : `Bars ${a + 1}–${b + 1} start here`;
    const first = M.events(song, level, a, b).filter((n, _, all) => n.at === all.find((x) => x.hand === n.hand).at);
    const lit = Object.fromEntries(first.map((n) => [n.midi, { hand: n.hand, finger: n.on }]));
    const low = Math.min(...first.map((n) => n.midi));
    const high = Math.max(...first.map((n) => n.midi));
    const [left, right] = [low < 60 ? 45 : 57, high > 76 ? 84 : 79];
    // The keys are always equally large, whether one hand plays or two.
    const whites = Array.from({ length: right - left + 1 }, (_, i) => left + i).filter((m) => !D.isBlack(m)).length;
    $('#under').innerHTML = `<div class="hands"><p class="soft">${where}</p><div style="max-width:${whites * 40}px">${D.keyboard({ from: left, to: right, height: 96, names: [60], lit, label: 'Where the hands start' })}</div><button class="more pill" data-do="more">More below ↓</button></div>`;
    $('#music').dispatchEvent(new Event('scroll')); // tells whether there is more below
  }

  const showChord = (list) => lightKeys($('#under svg'), list.filter((n) => n.at < 1e-9 || n.first));

  function marks() {
    const [a, b] = range();
    $$('[data-do^="bar "]').forEach((el) => { const i = Number(el.dataset.do.slice(4)); el.setAttribute('aria-pressed', chosen() && i >= a && i <= b); el.classList.toggle('pick', picking); });
    $('#tempo').innerHTML = `${tempo}<br>${song.unit === 8 ? 'eighths' : 'beats'} a minute`;
    $('#sung').hidden = tempo === song.tempo;
    $$('.who button').forEach((el) => { const h = el.classList[0]; el.setAttribute('aria-pressed', who[h] === 'me'); $('span', el).textContent = who[h] === 'me' ? 'I play' : 'iPad plays'; });
    $('.who .l').hidden = !chart && level === 1; // the left hand rests
    $('#whole').hidden = !chosen();
    $('#playbutton').textContent = playing ? 'Stop' : chosen() ? `Play ${a === b ? `bar ${a + 1}` : `bars ${a + 1}–${b + 1}`}` : 'Play';
    const fix = $('#fixbutton');
    fix.hidden = chart;
    fix.textContent = picking ? 'Tap the bar' : chosen() ? `Fix bar ${a + 1}` : 'Fix a bar';
    fix.setAttribute('aria-pressed', picking);
  }

  async function start() {
    // The button answers at once, also while the sound still loads. A second tap then takes it back.
    const mine = ++run;
    const gone = () => left() || mine !== run || !$('#playbutton');
    playing = true;
    picking = false;
    marks();
    const ok = await soundReady();
    if (gone()) return;
    if (!ok || !playing) { playing = false; marks(); return; }
    if (!chart) {
      // The keyboard goes out of sight and leaves its room, so that the notes do not move when the music starts.
      $('#under').style.visibility = 'hidden';
      $('#music').dispatchEvent(new Event('scroll'));
      keepInView(drawnFrom(range()[0]).r[0]);
    }
    const cells = $$('.chordbar');
    let [at] = range();
    let count = true;
    let after = false; // another round of the chosen bars, in time with the last one
    let finished = false;
    while (playing && !gone()) {
      const [a, b] = range();
      const lead = at === 0 ? song.leadBeats : 0;
      const notes = M.events(song, level, at, b);
      const light = chart ? null : follow(drawnFrom(at), notes);
      const me = notes.every((n) => who[n.hand] === 'me'); // nothing else would sound, so there are clicks
      here = at;
      moved = false;
      const round = chosen();
      const done = await piano.play(notes, {
        tempo, round, after, countIn: count ? countBeats(song, lead) : 0, beatsPerBar: song.beats, barAt: lead, length: M.lengthOf(song, at, b), mute: { r: who.r === 'me', l: who.l === 'me' }, clicks: me,
        onBeat: (beat, n) => { if (beat < 0) say(countUp(n, song.beats)); else if (beat < 1) say(''); },
        onNotes: (list) => {
          here = Math.max(0, list[0].bar);
          count = false; // a change during the count starts the count again
          if (!chart) {
            // The notes you play yourself are not shown to you, only the bar they are in.
            light.now(list, (n) => who[n.hand] !== 'me');
            $$('.barhit').forEach((b) => b.classList.toggle('here', b.dataset.do === `bar ${here}`));
            return;
          }
          cells.forEach((c, i) => c.classList.toggle('go', i === here));
          // The keys of the chord that starts now, whatever pattern the level plays them in.
          const inBar = list[0].at - (here - at) * song.beats;
          const step = song.beats / song.harmony[here].length;
          if (inBar % step < 1e-9) showChord(M.events(song, Math.min(3, level), here, here).filter((n) => Math.abs(n.at - inBar) < 1e-9).map((n) => ({ ...n, first: true })));
        },
      });
      after = done && round;
      if (!after) light?.clear();
      if (gone()) return;
      if (!done) { if (moved) { at = here; continue; } break; }
      if (after) { at = a; continue; } // the chosen bars go round and round
      finished = true;
      break;
    }
    playing = false;
    say('');
    cells.forEach((c) => c.classList.remove('go'));
    $$('.barhit').forEach((b) => b.classList.remove('here'));
    if (!chart) { $('#under').style.visibility = ''; $('#music').dispatchEvent(new Event('scroll')); }
    marks();
    if (finished && !chart && M.events(song, level).some((n) => who[n.hand] === 'me')) ask();
  }

  /** The drawn notes from bar a on, so that the lights start at the right place. */
  function drawnFrom(a) {
    const rest = (el) => el.classList.contains('abcjs-rest');
    const count = (hand) => (a ? new Set(M.events(song, level, 0, a - 1).filter((n) => n.hand === hand).map((n) => n.at)).size : 0);
    return { r: drawn.r.filter((el) => !rest(el)).slice(count('r')), l: drawn.l.filter((el) => !rest(el)).slice(count('l')) };
  }

  function halt() { playing = false; moved = false; piano.stop(); }

  function ask() {
    const box = $('#about');
    box.innerHTML = '<h2 id="about-title">Do you know this song now?</h2><p style="margin:12px 0 22px">Right after playing, most of us judge ourselves too kindly or too strictly. Listen to it again tomorrow and decide then.</p><div class="row"><button class="go" data-do="close">Decide tomorrow</button><button data-do="fixask">I want to fix a bar</button></div>';
    box.showModal();
  }

  actions.play = () => { if (playing) { halt(); marks(); } else start(); };
  const live = () => { marks(); if (playing) { moved = true; piano.stop(); } }; // goes on from the bar that sounds
  const setTempo = (t) => { tempo = Math.max(40, Math.min(200, t)); tempos[song.id] = tempo; live(); };
  actions.tempo = (d) => setTempo(tempo + Number(d));
  actions.sung = () => setTempo(song.tempo);
  actions.who = (h) => { who = { ...who, [h]: who[h] === 'me' ? 'ipad' : 'me' }; live(); };
  actions.words = () => { words = !words; halt(); draw(); $('[data-do="words"]').setAttribute('aria-pressed', words); };
  actions.plevel = (n) => { level = state.level = Number(n); save(); halt(); draw(); };
  actions.more = () => more?.();
  actions.bar = (i) => {
    const n = Number(i);
    if (picking) { fix(n); return; }
    if (!chosen()) { from = to = n; } else if (from === to && n !== from) { to = n; } else { from = to = null; }
    halt();
    marks();
    if (chart) showChord(M.events(song, Math.min(3, level), n, n)); else hands();
  };
  actions.whole = () => { from = to = null; halt(); marks(); if (chart) showChord(M.events(song, Math.min(3, level), 0, 0)); else hands(); };
  actions.fix = () => { if (chosen()) { fix(range()[0]); return; } halt(); picking = !picking; marks(); };
  actions.fixask = () => { $('#about').close(); picking = true; marks(); };
  async function fix(bar) {
    halt();
    await fixBar(song, bar, level, { left, tempo: Math.min(tempo, song.tempo) });
    if (!left()) playerScreen(main);
  }

  draw();
}

// ---- Fix one bar ----

let answer = null;
actions.fixstep = (arg) => answer?.(arg);
const choice = () => new Promise((done) => { answer = done; });
const button = (arg, label, kind = '') => `<button class="${kind}" data-do="fixstep ${arg}">${label}</button>`;

/**
 * Fixes one bar: hear it, play it, judge it yourself. Two misses make it easier, and two good ones make it a step
 * harder again. Only the whole bar, as written, counts: three good ones in a row are enough for today. Three is
 * a rule of thumb; the real test is the next session. After that the bar is joined to the one before it.
 */
export async function fixBar(song, bar, level, { left, tempo }) {
  const main = $('#main');
  const two = level > 1 && M.events(song, level, bar, bar, false).some((n) => n.hand === 'l');
  const starts = [...new Set(M.events(song, 1, bar, bar, false).filter((n) => n.hand === 'r').map((n) => n.at))];
  const halves = starts.length >= 3;
  const cut = starts[Math.ceil(starts.length / 2)]; // the first note of the second half
  const seam = starts[Math.ceil(starts.length / 2) - 1]; // the last note of the first half, where the second one starts
  let part = 'whole'; // 'first', 'second' or 'whole'
  let alone = false; // only the right hand
  let slow = false;
  let good = 0;
  let misses = 0;
  let tries = 0;
  const easy = () => part !== 'whole' || alone || slow;
  const how = () => {
    const text = [two ? (alone ? 'Only the right hand' : 'Both hands') : '', { first: 'the first half', second: 'the second half', whole: 'the whole bar' }[part], slow ? 'slowly' : 'in tempo'].filter(Boolean).join(', ');
    return `${text[0].toUpperCase()}${text.slice(1)}.`;
  };
  const wanted = (n) => part === 'whole' || (part === 'first' ? n.at < cut : n.at >= seam);
  const notesNow = (first) => {
    const all = M.events(song, alone ? 1 : level, first, bar, false);
    if (first !== bar || part === 'whole') return all;
    const from = part === 'second' ? seam : 0;
    return all.filter(wanted).map((n) => ({ ...n, at: n.at - from }));
  };
  const speed = () => (slow ? Math.round(tempo * 0.6) : tempo);
  const say = (ask, sub) => { $('#ask').innerHTML = ask; $('#sub').innerHTML = sub; };

  function show(ask, sub, row, first = bar) {
    const chip = (arg, on, name) => `<button data-do="fixstep ${arg}" aria-pressed="${on}">${name}</button>`;
    main.innerHTML = `<header class="top"><button class="pill" data-do="fixstep leave">Back to the song</button><span class="end soft">${esc(song.title)}, bar ${bar + 1}</span></header>
      <div class="stage"><section class="body"><div class="say" aria-live="polite"><h1 class="ask" id="ask">${ask}</h1><p class="sub" id="sub">${sub}</p></div><div class="work"><div id="paper" class="board fixing"></div>
      ${first === bar ? `<div class="dots" role="img" aria-label="${easy() ? how() : `${good} of 3 right in a row`}">${easy() ? `<p class="soft">Twice like this, and then a step harder.</p>` : [0, 1, 2].map((i) => `<i class="${i < good ? 'heard' : ''}">${i < good ? '✓' : ''}</i>`).join('')}</div>
      <div class="chips" style="justify-content:center">${halves ? chip('part whole', part === 'whole', 'The whole bar') + chip('part first', part === 'first', 'First half') + chip('part second', part === 'second', 'Second half') : ''}${two ? chip('alone', alone, 'Right hand only') : ''}${chip('slow', slow, 'Slower')}</div>` : ''}</div></section>
      <section class="foot"></section></div>`;
    buttons(row);
    const paper = drawNotes($('#paper'), M.toAbc(song, alone ? 1 : level, { first, last: bar, perLine: 2, chords: false, pickup: false, begins: first === bar && part === 'second' ? seam : 0 }), { height: Math.max(200, innerHeight - 520), max: 3.3, min: 1, label: `Bar ${bar + 1} of ${song.title}` });
    const rest = (el) => el.classList.contains('abcjs-rest');
    let r = paper.r.filter((el) => !rest(el));
    let l = paper.l.filter((el) => !rest(el));
    if (first === bar && part !== 'whole') {
      // The notes that wait turn pale, and stay in their place.
      const all = M.events(song, alone ? 1 : level, bar, bar, false);
      const keep = (list, hand) => { const times = [...new Set(all.filter((n) => n.hand === hand).map((n) => n.at))]; return list.filter((el, i) => { const on = wanted({ at: times[i] }); if (!on) el.style.opacity = 0.2; return on; }); };
      r = keep(r, 'r');
      l = keep(l, 'l');
    }
    return { r, l };
  }

  /** Plays it. Returns what was tapped meanwhile, or null when it reached the end. */
  async function play(paper, me, first = bar) {
    if (!(await soundReady())) return 'nosound';
    const notes = notesNow(first);
    const light = follow(paper, notes);
    const beats = song.beats === 2 ? 4 : song.beats;
    const length = first === bar && part !== 'whole' ? (part === 'first' ? cut : song.beats - seam) : M.lengthOf(song, first + 1, bar + 1);
    const tapped = await playOrTap(choice(), notes, {
      tempo: speed(), countIn: me ? beats : 0, beatsPerBar: song.beats, length, mute: { r: me, l: me }, clicks: me,
      onBeat: (b) => { if (me && b < 0) say(countUp(b + beats + 1, beats), how()); if (me && b === 0) say('You play', how()); },
      onNotes: (n) => { if (!me) light.now(n); },
    });
    light.clear();
    return tapped;
  }

  /** A short rest between tries: hands in the lap, nothing to tap. */
  function pause() {
    buttons({ main: '<svg class="ring" viewBox="0 0 118 118" aria-hidden="true"><circle cx="59" cy="59" r="50"/><circle class="run" cx="59" cy="59" r="50"/></svg><p class="soft">Hands in your lap. One breath.</p>', right: button('on', 'Go on') });
    const ring = $('.ring .run');
    ring.style.transition = 'stroke-dashoffset 5s linear';
    requestAnimationFrame(() => requestAnimationFrame(() => { ring.style.strokeDashoffset = 0; }));
    return Promise.race([wait(5000), choice()]);
  }

  let ask = `Only bar ${bar + 1}`;
  let sub = 'Hear it, then play it. You are the judge.';
  let tapped = null;
  while (good < 3) {
    const tired = tries >= 9;
    const paper = show(tired ? 'Leave it for today' : ask, tired ? 'It often goes better tomorrow.' : sub, tired
      ? { left: button('try', 'Once more'), main: button('leave', 'Leave it for today', 'go big') }
      : { left: button('hear', 'Hear it'), main: button('try', 'Count me in', 'go big') });
    const c = tapped ?? await choice();
    tapped = null;
    if (left() || c === 'leave') { piano.stop(); return; }
    if (/^(part|alone|slow)/.test(c ?? '')) {
      if (c === 'alone') alone = !alone; else if (c === 'slow') slow = !slow; else [, part] = c.split(' ');
      good = 0;
      misses = 0;
      ask = `Only bar ${bar + 1}`;
      sub = how();
      continue;
    }
    if (c === 'hear') { tapped = await play(paper, false); if (left()) return; if (tapped === 'nosound') tapped = null; ask = 'Now you'; sub = `${how()} The count comes first.`; continue; }
    if (c !== 'try') continue;
    buttons({ main: button('stop', 'Stop', 'big') });
    const stopped = await play(paper, true);
    if (left() || stopped === 'leave') return;
    if (stopped !== null) { tapped = /^(part|alone|slow)/.test(stopped) ? stopped : null; ask = `Only bar ${bar + 1}`; sub = how(); continue; }
    tries++;
    say('How was it?', 'Trust your ear.');
    buttons({ main: button('miss', 'Not yet', 'big') + button('right', 'Yes, that was it', 'big') });
    const own = await choice();
    if (left() || own === 'leave') return;
    if (own === 'right') {
      misses = 0;
      good++;
      if (easy() && good >= 2) {
        // One step harder again: first the speed, then the other half, then all of it, and last the other hand.
        good = 0;
        if (slow) slow = false; else if (part === 'first') part = 'second'; else if (part === 'second') part = 'whole'; else alone = false;
        ask = easy() ? 'Good. A step harder' : 'Now the whole bar again';
      } else if (easy()) ask = 'Good. Once more like this';
      else { if (good >= 3) break; ask = good === 1 ? 'Good. Twice more' : 'Good. Once more'; }
      sub = good && !easy() ? 'A few right ones in a row help. The real test is next time.' : how();
    } else if (own === 'miss') {
      good = 0;
      misses++;
      if (misses >= 2) {
        misses = 0;
        if (two && !alone) alone = true; else if (halves && part === 'whole') part = 'first'; else slow = true;
        ask = 'This happens to everyone. So we make it easier';
        sub = how();
      } else { ask = 'Once more'; sub = 'Listen for the note that goes wrong.'; }
    } else { tapped = own; continue; }
    if (tries >= 9) continue;
    show(ask, sub, {});
    const meanwhile = await pause();
    if (left() || meanwhile === 'leave') { piano.stop(); return; }
    if (/^(part|alone|slow)/.test(meanwhile ?? '')) tapped = meanwhile;
  }
  // Join it to the bar before, because it often goes wrong where two bars meet.
  const first = Math.max(0, bar - 1);
  part = 'whole';
  let joined = bar === 0;
  tapped = null;
  for (;;) {
    const paper = show(bar > 0 ? 'Now with the bar before' : 'That is it', bar > 0 ? 'It often goes wrong where two bars meet.' : 'Three in a row. The real test is your first try next time.',
      joined ? { left: bar > 0 ? button('hear', 'Hear it') + button('try', 'Count me in') : '', main: button('leave', 'Back to the song', 'go big') } : { left: button('hear', 'Hear it'), main: button('try', 'Count me in', 'go big'), right: button('leave', 'Back to the song') }, first);
    const c = tapped ?? await choice();
    tapped = null;
    if (left() || c === 'leave') { piano.stop(); return; }
    if (c !== 'hear' && c !== 'try') continue;
    if (c === 'try') buttons({ main: button('stop', 'Stop', 'big') });
    tapped = await play(paper, c === 'try', first);
    if (left()) return;
    if (c === 'try' && tapped === null) joined = true;
    if (tapped === 'nosound') tapped = null;
  }
}
