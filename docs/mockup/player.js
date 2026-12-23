// The song player, and the exercise that fixes one bar.
import { $, $$, actions, begin, drawNotes, follow, lightKeys, piano, playOrTap, save, soundReady, state, wait } from './ui.js';
import * as D from './draw.js';
import * as M from './music.js';

const esc = D.esc;
const tempos = {};
let who = { r: 'ipad', l: 'ipad' };
let words = true;

export function playerScreen(main) {
  const left = begin();
  navigator.wakeLock?.request('screen').catch(() => {});
  const song = M.songById(state.song);
  const levels = song.chart ? M.CHART_LEVELS : M.LEVELS;
  let level = state.level;
  let tempo = tempos[song.id] ?? song.tempo;
  let from = null; // the chosen bars, or null for the whole song
  let to = null;
  let playing = false;
  let drawn = null;

  main.classList.add('fixed');
  main.innerHTML = `<header class="top"><button class="pill" data-do="go songs">Songs</button>
      <div style="line-height:1.15;margin-left:10px"><b style="font-size:23px">${esc(song.title)}</b><div class="small soft">${song.chart ? `Chords, in ${song.key}` : esc(song.by)}</div></div>
      <div class="end"><div class="group" role="group" aria-label="Level">${levels.map((l) => `<button data-do="plevel ${l.n}" aria-label="Level ${l.n}, ${l.name}" aria-pressed="${l.n === level}" style="min-width:54px;padding:4px 10px">${l.n}</button>`).join('')}</div>
      ${song.chart ? '' : `<button class="pill" data-do="words" aria-pressed="${words}">Words</button>`}</div></header>
    <div class="player"><section class="music" id="music"></section><section id="under" style="padding:0 30px 10px"></section>
      <section class="deck">
        <button class="go big" id="playbutton" data-do="play">Play</button>
        <div class="group" role="group" aria-label="Tempo"><button data-do="tempo -4" aria-label="Slower">−</button><span class="num" id="tempo"></span><button data-do="tempo 4" aria-label="Faster">+</button></div>
        <div class="who" role="group" aria-label="Who plays which hand">${[['l', 'Left hand'], ['r', 'Right hand']].map(([h, name]) => `<button class="${h}" data-do="who ${h}">${name}<span></span></button>`).join('')}</div>
        <button data-do="fix" id="fixbutton">Fix a bar</button>
      </section></div>`;

  const chosen = () => from !== null;
  const range = () => (chosen() ? [Math.min(from, to), Math.max(from, to)] : [0, song.tune.length - 1]);

  function draw() {
    const music = $('#music');
    const under = $('#under');
    if (song.chart) {
      music.innerHTML = `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;max-width:1180px;margin:0 auto;width:100%">${song.harmony.map((bar, i) => `<button class="chordbar" data-do="bar ${i}" style="min-height:${Math.max(58, Math.min(150, Math.round(560 / Math.ceil(song.harmony.length / 4)) - 12))}px;font-size:min(${song.harmony.length > 16 ? 26 : 40}px, 5.5vw);padding:6px;justify-content:space-around">${bar.map((c) => `<span>${esc(c)}</span>`).join('')}</button>`).join('')}</div>`;
      under.innerHTML = `<div style="max-width:1180px;margin:0 auto">${D.keyboard({ from: 36, to: 74, height: 170, tap: true, names: [60], label: 'The keys of the chord that sounds' })}</div>`;
      showChord(0);
    } else {
      // The keyboard only shows where the hands start, and goes away while the music runs.
      const first = M.events(song, level, range()[0], range()[1]).filter((n, _, all) => n.at === all.find((x) => x.hand === n.hand).at);
      const lit = Object.fromEntries(first.map((n) => [n.midi, { hand: n.hand, finger: n.finger }]));
      const low = Math.min(...first.map((n) => n.midi));
      under.innerHTML = `<div class="row" style="flex-wrap:nowrap;max-width:1000px;margin:0 auto;gap:22px"><p class="small soft" style="flex:none;width:7.5em">Your hands start here</p>${D.keyboard({ from: low < 60 ? 45 : 57, to: 79, height: 96, names: [60], lit, label: 'Where the hands start' })}</div>`;
      const space = innerHeight - $('.top').offsetHeight - $('.deck').offsetHeight - under.offsetHeight - 24;
      music.innerHTML = '<div id="paper"></div>';
      const paper = $('#paper');
      drawn = drawNotes(paper, (perLine) => M.toAbc(song, level, { words, perLine }), { height: Math.max(space, 300), max: 2.2, min: innerWidth > 1000 ? 1.25 : 1 });
      const boxes = drawn.bars();
      const shift = song.lead.length ? -1 : 0; // the first box is the pickup
      paper.insertAdjacentHTML('beforeend', boxes.map((b, i) => (i + shift < 0 ? '' : `<button class="barhit" data-do="bar ${i + shift}" aria-label="Bar ${i + shift + 1}" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px"></button>`)).join(''));
    }
    marks();
  }

  function showChord(bar, notes) {
    const board = $('#under svg');
    const list = notes ?? M.events(song, Math.max(3, level), bar, bar).filter((n) => n.at < song.beats / song.harmony[bar].length);
    lightKeys(board, list);
  }

  function marks() {
    const [a, b] = range();
    $$('[data-do^="bar "]').forEach((el) => { const i = Number(el.dataset.do.slice(4)); el.setAttribute('aria-pressed', chosen() && i >= a && i <= b); });
    $('#tempo').innerHTML = `${tempo}<br>${song.unit === 8 ? 'eighths' : 'beats'}`;
    $$('.who button').forEach((el) => { const h = el.classList[0]; el.setAttribute('aria-pressed', who[h] === 'me'); $('span', el).textContent = who[h] === 'me' ? 'I play' : 'iPad plays'; });
    $('#playbutton').textContent = playing ? 'Stop' : chosen() ? `Play ${a === b ? `bar ${a + 1}` : `bars ${a + 1}–${b + 1}`}` : 'Play';
    $('#fixbutton').textContent = chosen() ? `Fix bar ${a + 1}` : 'Fix a bar';
    $('#fixbutton').hidden = Boolean(song.chart);
  }

  async function run() {
    if (!(await soundReady()) || left()) return;
    playing = true;
    marks();
    const stage = $('#music');
    const tall = stage.scrollHeight > stage.clientHeight + 4;
    // The picture of the hands goes away while the music runs. A long song gets its room as well.
    if (!song.chart) $('#under').style[tall ? 'display' : 'visibility'] = tall ? 'none' : 'hidden';
    const cells = $$('.chordbar');
    let again = true;
    let count = song.beats === 2 ? 4 : song.beats;
    while (again && playing && !left()) {
      const [a, b] = range();
      const notes = M.events(song, level, a, b);
      const light = song.chart ? null : follow(drawnFrom(a), notes);
      // A pickup eats the end of the count, as a conductor would do it.
      const done = await piano.play(notes, {
        tempo, countIn: count, beatsPerBar: song.beats, length: M.lengthOf(song, a, b), mute: { r: who.r === 'me', l: who.l === 'me' },
        onNotes: (list) => {
          if (song.chart) { cells.forEach((c, i) => c.classList.toggle('go', i === list[0].bar)); const step = song.beats / song.harmony[list[0].bar].length; const inBar = (list[0].at - (list[0].bar - a) * song.beats); if (inBar % step === 0) showChord(0, M.events(song, Math.max(3, level === 5 ? 3 : level), list[0].bar, list[0].bar).filter((n) => Math.floor(n.at / step) === Math.floor(inBar / step))); } else light.now(list);
        },
      });
      light?.clear();
      count = 0;
      again = done && chosen();
    }
    if (left()) return;
    const finished = playing;
    playing = false;
    cells.forEach((c) => c.classList.remove('go'));
    $('#under').removeAttribute('style');
    $('#under').style.padding = '0 30px 10px';
    marks();
    if (finished && !chosen() && !song.chart && (who.r === 'me' || who.l === 'me')) ask();
  }

  /** The drawn notes from bar a on, so that the lights start at the right place. */
  function drawnFrom(a) {
    const count = (hand, x, y) => new Set(M.events(song, level, x, y, x === 0).filter((n) => n.hand === hand).map((n) => n.at)).size;
    const skip = { r: a ? count('r', 0, a - 1) : 0, l: a ? count('l', 0, a - 1) : 0 };
    return { r: drawn.r.filter((el) => !rest(el)).slice(skip.r), l: drawn.l.filter((el) => !rest(el)).slice(skip.l) };
  }
  const rest = (el) => el.classList.contains('abcjs-rest');

  function ask() {
    const box = $('#about');
    box.innerHTML = '<h2 id="about-title">Is this song passed?</h2><p style="margin:12px 0 22px">Right after playing, most of us judge ourselves too kindly or too strictly. Listen to it again tomorrow and decide then.</p><div class="row"><button class="go" data-do="close">Decide tomorrow</button><button data-do="close">I want to fix a bar</button></div>';
    box.showModal();
  }

  actions.play = () => { if (playing) { playing = false; piano.stop(); marks(); } else run(); };
  actions.tempo = (d) => { tempo = Math.max(40, Math.min(200, tempo + Number(d))); tempos[song.id] = tempo; marks(); };
  actions.who = (h) => { who = { ...who, [h]: who[h] === 'me' ? 'ipad' : 'me' }; marks(); };
  actions.words = () => { words = !words; stopAnd(draw); $('[data-do="words"]').setAttribute('aria-pressed', words); };
  actions.plevel = (n) => { level = state.level = Number(n); save(); $$('[data-do^="plevel"]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `plevel ${n}`)); stopAnd(draw); };
  actions.bar = (i) => {
    const n = Number(i);
    if (!chosen()) { from = to = n; } else if (from === to && n !== from) { to = n; } else { from = to = null; }
    stopAnd(marks);
    if (song.chart && chosen()) showChord(n);
  };
  actions.fix = async () => {
    if (!chosen()) { $('#fixbutton').textContent = 'Tap the bar first'; return; }
    const bar = range()[0];
    stopAnd(() => {});
    await fixBar(song, bar, level, { left, tempo: Math.min(tempo, song.tempo) });
    if (!left()) playerScreen(main);
  };
  function stopAnd(next) { playing = false; piano.stop(); next(); }

  draw();
}

// ---- Fix one bar ----

let answer = null;
actions.fixstep = (arg) => answer?.(arg);

/**
 * Fixes one bar: hear it, try it, judge it yourself. Two misses in a row make it easier, and three
 * good ones in a row are enough for today. Three is a rule of thumb; the real test is the next session.
 */
export async function fixBar(song, bar, level, { left, tempo }) {
  const main = $('#main');
  const choice = () => new Promise((done) => { answer = done; });
  const button = (arg, label, kind = '') => `<button class="${kind}" data-do="fixstep ${arg}">${label}</button>`;
  const EASIER = [['whole', 'The whole bar'], ['half', 'Fewer notes'], ...(level > 1 ? [['hand', 'Right hand only']] : []), ['slow', 'Slower']];
  let way = 'whole';
  let good = 0;
  let misses = 0;
  let tries = 0;

  const notesNow = (first = bar) => {
    const all = M.events(song, way === 'hand' ? 1 : level, first, bar, false);
    return way === 'half' && first === bar ? all.filter((n) => n.at < Math.max(1, song.beats / 2)) : all;
  };
  const speed = () => (way === 'slow' ? Math.round(tempo * 0.6) : tempo);

  const show = (ask, sub, foot, first = bar) => {
    main.innerHTML = `<header class="top"><button class="pill" data-do="fixstep leave">Back to the song</button><span class="end soft">${esc(song.title)}, bar ${bar + 1}</span></header>
      <div class="stage"><section class="body"><div><p class="ask">${ask}</p><p class="sub">${sub}</p></div><div id="paper" class="board" style="max-width:760px"></div>
      <div class="dots" role="img" aria-label="${good} of 3 right in a row">${[0, 1, 2].map((i) => `<i class="${i < good ? 'heard' : ''}">${i < good ? '✓' : ''}</i>`).join('')}</div>
      <div class="chips" style="justify-content:center">${EASIER.map(([id, name]) => `<button data-do="fixstep way ${id}" aria-pressed="${way === id}">${name}</button>`).join('')}</div></section>
      <section class="foot">${foot}</section></div>`;
    const paper = drawNotes($('#paper'), M.toAbc(song, way === 'hand' ? 1 : level, { first, last: bar, perLine: 2, chords: false }), { height: 300, max: 2.6 });
    if (way === 'half' && first === bar) { const n = new Set(notesNow().filter((x) => x.hand === 'r').map((x) => x.at)).size; paper.r.slice(n).forEach((el) => { el.style.opacity = 0.18; }); }
    return paper;
  };
  /** Plays it. Returns what was tapped meanwhile, or null when it reached the end. */
  const play = async (paper, me, first = bar) => {
    if (!(await soundReady())) return 'stopped';
    const notes = notesNow(first);
    const light = follow(paper, notes);
    const tapped = await playOrTap(choice(), notes, { tempo: speed(), countIn: me ? song.beats : 0, beatsPerBar: song.beats, length: M.lengthOf(song, first + 1, bar + 1), mute: { r: me, l: me }, clicks: me, onNotes: (n) => { if (!me) light.now(n); } });
    light.clear();
    return tapped;
  };
  const pause = async () => {
    // A short rest between tries: hands in the lap, nothing to tap.
    $('.stage .foot').innerHTML = `<div style="text-align:center"><svg class="ring" viewBox="0 0 118 118" aria-hidden="true"><circle cx="59" cy="59" r="50"/><circle class="run" cx="59" cy="59" r="50"/></svg></div><p class="soft">Hands in your lap. One breath.</p>${button('go', 'Go on')}`;
    const run = $('.ring .run');
    run.style.transition = 'stroke-dashoffset 6s linear';
    requestAnimationFrame(() => requestAnimationFrame(() => { run.style.strokeDashoffset = 0; }));
    await Promise.race([wait(6000), choice()]);
  };

  let ask = `Only bar ${bar + 1}`;
  let sub = 'Hear it, then play it. You are the judge.';
  let tapped = null;
  for (;;) {
    let paper = show(ask, sub, `${button('hear', 'Hear it')}${button('try', 'Count me in', 'go big')}`);
    const c = tapped ?? await choice();
    tapped = null;
    if (left() || c === 'leave') { piano.stop(); return; }
    if (c?.startsWith('way')) { [, way] = c.split(' '); good = 0; misses = 0; ask = `Only bar ${bar + 1}`; sub = { whole: 'The whole bar, in tempo.', half: 'Only the first notes. The rest comes later.', hand: 'The left hand rests.', slow: 'Slowly this time. Then once in tempo again.' }[way]; continue; }
    if (c === 'hear') { tapped = await play(paper, false); if (left()) return; ask = 'Now you'; sub = 'One bar of counting, then you play.'; continue; }
    if (c !== 'try') continue;
    $('.stage .foot').innerHTML = button('stop', 'Stop');
    const cut = await play(paper, true);
    if (left()) return;
    if (cut === 'leave') return;
    if (cut !== null) { ask = `Only bar ${bar + 1}`; sub = 'Hear it, then play it. You are the judge.'; continue; }
    tries++;
    paper = show('How was it?', 'Trust your ear.', `${button('miss', 'Not quite')}${button('right', 'Right', 'go big')}`);
    const own = await choice();
    if (left() || own === 'leave') return;
    if (own === 'right') {
      good++;
      misses = 0;
      if (good >= 3) break;
      ask = good === 1 ? 'Good. Twice more' : 'Good. Once more';
      sub = 'A few right ones in a row make it stay.';
    } else if (own === 'miss') {
      good = 0;
      misses++;
      if (misses >= 2) {
        misses = 0;
        const order = level > 1 ? ['whole', 'hand', 'half', 'slow'] : ['whole', 'half', 'slow'];
        way = order[Math.min(order.length - 1, order.indexOf(way) + 1)];
        ask = 'This spot is hard for most beginners';
        sub = { hand: 'So we make it easier: only the right hand.', half: 'So we make it easier: only the first notes.', slow: 'So we slow it down.' }[way];
      } else { ask = 'Once more'; sub = 'Listen for the note that slips.'; }
    } else continue;
    show(ask, sub, '');
    await pause();
    if (left()) return;
    if (tries >= 9 && good === 0) { ask = 'Leave it for today'; sub = 'It often sits better tomorrow. You can also go on.'; }
  }
  // Join it to the bar before, because that is where it usually breaks.
  const first = Math.max(0, bar - 1);
  way = 'whole';
  tapped = null;
  for (;;) {
    const paper = show(bar > 0 ? 'Now with the bar before' : 'That is it', bar > 0 ? 'The joint is where it usually breaks.' : 'Three in a row. The real test is your first try next time.', `${bar > 0 ? button('hear', 'Hear it') + button('try', 'Count me in') : ''}${button('leave', 'Back to the song', 'go big')}`, first);
    const c = tapped ?? await choice();
    tapped = null;
    if (left() || c === 'leave') { piano.stop(); return; }
    if (c?.startsWith('way')) { [, way] = c.split(' '); if (way === 'half') way = 'whole'; continue; }
    tapped = await play(paper, c === 'try', first);
    if (left()) return;
  }
}
