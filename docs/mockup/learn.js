// Learn: the technique guides, the weekly video, and adding a song with the camera.
import { $, $$, actions, begin, drawNotes, follow, piano, save, soundReady, state, toast, wait } from './ui.js';
import * as D from './draw.js';
import * as M from './music.js';
import { GUIDES, HARDEST, MISTAKES } from './content.js';

const LISTEN = /(github\.io|localhost)$/.test(location.hostname) ? '../listen/' : 'https://claude.ai/artifact/3oR8NFQZSHFKH9zBbz25sG';
// Claude can only look at pictures on the private Claude page of the test.
const VIDEO = 'https://claude.ai/artifact/Mw5d2DrJuSpviPsGkNEgZa';
let answer = null;
actions.pick = (arg) => answer?.(arg);
const choice = () => new Promise((done) => { answer = done; });
const button = (arg, label, kind = '') => `<button class="${kind}" data-do="pick ${arg}">${label}</button>`;

// ---- Pictures ----

const picture = (kind, option, label) => (kind === 'player' ? D.player({ ...option, label }) : kind === 'hand' ? D.sideHand(option, { label }) : D.fingerMap());

/** Pedal and notes on one line of time, drawn the way the foot moves: down just after each note. */
const pedalPicture = (words = true) => {
  const notes = ['C', 'F', 'G', 'C'];
  const step = 250;
  return `<svg class="scene" viewBox="0 0 1056 250" role="img" aria-label="The pedal is pressed just after each note and lifted when the next note sounds">
    ${notes.map((n, i) => `<rect x="${40 + i * step}" y="24" width="${step - 16}" height="54" rx="10" fill="var(--l)"/><text x="${66 + i * step}" y="60" style="fill:var(--paper);text-anchor:start;font-size:28px">${n}</text>`).join('')}
    <path d="M40 132 ${notes.map((_, i) => `H${54 + i * step} L${82 + i * step} 190 H${40 + (i + 1) * step} L${48 + (i + 1) * step} 132`).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
    ${words ? '<text x="40" y="114" style="text-anchor:start;font-weight:500;fill:var(--ink)">Foot up</text><text x="100" y="230" style="text-anchor:start;font-weight:500;fill:var(--ink)">Pedal down: the notes ring</text>' : ''}</svg>`;
};
/** The four steps of ghosting: how much each hand sounds. */
const ghostPicture = () => `<div class="pics">${[['Move only', 0, null], ['With the tune', 0, 1], ['Barely speak', 0.35, 1], ['Play', 0.55, 1]].map(([name, l, r], i) => `<figure><svg class="scene" viewBox="0 0 300 200" aria-hidden="true">${[['l', l, 60], ['r', r, 170]].map(([h, v, x]) => v === null ? `<text x="${x + 35}" y="112" style="fill:var(--soft);font-weight:500;font-size:24px">rests</text>` : `<rect x="${x}" y="30" width="70" height="150" rx="12" fill="none" stroke="var(--${h})" stroke-width="4" stroke-dasharray="${v ? '0' : '8 8'}"/><rect x="${x}" y="${180 - 150 * v}" width="70" height="${150 * v}" rx="12" fill="var(--${h})"/>`).join('')}</svg><figcaption><b>${i + 1}. ${name}</b>${['The left hand moves without a sound.', 'The right hand plays the tune over it.', 'A little weight, so that the keys just sound.', 'The right hand clearly louder than the left.'][i]}</figcaption></figure>`).join('')}</div>`;

const cover = { sit: () => D.player({}), arm: () => D.sideHand('float'), hand: () => D.sideHand('good'), soft: () => D.sideHand('good', { hand: 'l' }), pedal: () => pedalPicture(false), fingers: D.fingerMap };

// ---- Learn ----

export function learnScreen(main) {
  main.innerHTML = `<div class="page"><div class="row between"><h1>Learn</h1><div class="row"><a class="button" href="${LISTEN}" target="_blank" rel="noopener">Listening test</a><a class="button" href="${VIDEO}" target="_blank" rel="noopener">Video test</a></div></div>
    <button class="card" data-do="go video" style="flex-direction:row;border-color:var(--ink);border-width:2.5px"><div class="art" style="width:36%;height:auto;min-height:210px">${D.sideHand('good')}</div><div style="align-self:center;padding:24px 32px;font-size:21px"><b style="font-size:32px">This week’s video</b>Film your hands for 20 seconds. You look first, then Claude answers one question about what it sees.</div></button>
    <h2>Technique, one small thing at a time</h2>
    <div class="cards">${GUIDES.map((g) => `<button class="card" data-do="go guide-${g.id}"><div class="art">${cover[g.id]()}</div><div><b>${g.title}</b>${g.text}</div></button>`).join('')}</div>
    <div class="two" style="align-items:start"><section><h2 style="margin-bottom:10px">Common mistakes, and what helps</h2><table><tbody>${MISTAKES.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></section>
    <section><h2 style="margin-bottom:10px">What adults find hardest</h2><table><tbody>${HARDEST.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>
      <h2 style="margin:28px 0 10px">A real teacher, now and then</h2><p>The app hears notes, but it cannot feel whether your arm is tense. One lesson in the first month and one or two more during the year are worth it.</p></section></div></div>`;
}

export function guideScreen(main, id) {
  const g = GUIDES.find((x) => x.id === id) ?? GUIDES[0];
  const figures = (list, wrongFrom) => `<div class="pics${list.length === 1 ? ' one' : list.length < 4 ? ' few' : ''}" style="--n:${list.length}">${list.map(([kind, option, name, text], i) => `<figure>${picture(kind, option, name)}<figcaption>${wrongFrom === undefined ? '' : `<span class="tag${i >= wrongFrom ? ' no' : ''}">${i >= wrongFrom ? 'Not like this' : 'Like this'}</span>`}<b>${name}</b>${text}</figcaption></figure>`).join('')}</div>`;
  const pics = g.pedal ? pedalPicture() : g.ghost ? ghostPicture() : figures(g.pics, ['sit', 'hand'].includes(g.id) ? 1 : undefined);
  main.innerHTML = `<div class="page"><div><button class="pill" data-do="go learn" style="margin-bottom:18px">All guides</button><h1>${g.title}</h1><p class="soft" style="font-size:23px;margin-top:8px;max-width:40em">${g.lede}</p></div>
    ${pics}
    <div class="${g.wrong ? 'two' : ''}" style="align-items:start"><section><h2 style="margin-bottom:14px">Two minutes, now</h2><ol class="answer">${g.steps.map((s, i) => `<li><b>${i + 1}</b><span>${s}</span></li>`).join('')}</ol>${g.song ? `<button data-do="practise ${g.song}" style="margin-top:22px">Open Jingle Bells on level 2</button>` : ''}</section>
      ${g.wrong ? `<section><h2 style="margin-bottom:14px">Watch out for</h2>${figures(g.wrong, 0)}</section>` : ''}</div></div>`;
}

actions.practise = (arg) => { const [id, level] = arg.split(' '); state.song = id; state.level = Number(level); save(); soundReady({ ahead: true }); location.hash = 'play'; };

// ---- The weekly video (made-up results) ----

const STILLS = [['good', '0:03', 'E'], ['good', '0:05', 'E'], ['sunk', '0:08', 'C'], ['good', '0:09', 'D'], ['good', '0:14', 'F'], ['good', '0:17', 'G']];

export async function videoScreen(main) {
  const left = begin();
  const page = (html) => { main.innerHTML = `<div class="page">${html}</div>`; };
  const example = '<span class="tag no">Example, nothing is filmed or sent</span>';

  page(`<div class="row between"><div><h1>This week’s video</h1><p class="soft" style="font-size:23px;margin-top:8px">One question this week: <b style="color:var(--ink)">is your wrist level when you play?</b></p></div>${example}</div>
    <div class="two"><div class="shot">${D.player({ label: 'Filmed from the side, level with the hands' })}<svg viewBox="0 0 640 580" style="position:absolute;inset:0;width:100%;height:100%" aria-hidden="true"><rect x="214" y="218" width="330" height="172" rx="16" fill="none" stroke="var(--ink)" stroke-width="5" stroke-dasharray="14 10"/></svg></div>
    <div><h2 style="margin-bottom:14px">Where the camera goes</h2><ol class="answer">${['Take the iPad off the stand and put it at the right end of the keyboard, on a chair or a shelf.', 'As high as your hands, and straight from the side. Elbow, wrist and keys must be in the frame.', 'Light from the front, not from behind you.', 'Play something you already know. Or film with a phone and choose the video here.'].map((t, i) => `<li><b>${i + 1}</b><span>${t}</span></li>`).join('')}</ol>
      <div class="row" style="margin-top:26px">${button('film', 'Film 20 seconds', 'go big')}${button('film', 'Choose a video')}</div>
      <p class="soft" style="margin-top:18px">Does Claude see it right? You can try that for real, with your own clip, in the <a href="${VIDEO}" target="_blank" rel="noopener">video test</a>.</p></div></div>`);
  await choice();
  if (left()) return;

  page(`<div class="shot" style="max-width:980px;margin:0 auto;width:100%">${D.sideHand('good')}<span class="tag rec" id="rec">Filming, 0:00</span></div><p class="sub">Play now. The iPad notes the time of every key you press.</p>`);
  for (let s = 1; s <= 20; s++) { await wait(130); if (left()) return; $('#rec').textContent = `Filming, 0:${String(s).padStart(2, '0')}`; }

  page(`<div class="row between"><div><h1>You first</h1><p class="soft" style="font-size:23px;margin-top:8px">Look at the clip. Is your wrist level when you play?</p></div>${example}</div>
    <div class="film">${STILLS.map(([kind, time, note]) => `<figure>${D.sideHand(kind)}<figcaption>${time}, on ${note}</figcaption></figure>`).join('')}</div>
    <div class="row">${button('yes', 'Yes, all the time', 'big')}${button('partly', 'Mostly, not always', 'big')}${button('no', 'No, it sinks', 'big')}${button('unsure', 'I cannot tell', 'big')}</div>
    <p class="soft" style="max-width:44em">Only stills would be sent to Claude, about 16 in all, together with the times and notes the iPad heard. Here you see six of them. The video stays on the iPad. One check costs roughly 10 cents with your own key.</p>`);
  const own = await choice();
  if (left()) return;
  page('<div style="margin:auto;text-align:center"><p class="ask">Claude is looking at six stills…</p><p class="sub">In the real app this takes a little while.</p></div>');
  await wait(1700);
  if (left()) return;

  page(`<div class="row between"><div><h1>Level in five of six</h1><p class="soft" style="font-size:23px;margin-top:8px">${own === 'partly' ? 'You saw it yourself: mostly, but not always.' : own === 'yes' ? 'Almost. One moment is different.' : own === 'no' ? 'It is better than you thought. Only one moment sinks.' : 'One moment is different from the others.'}</p></div>${example}</div>
    <div class="two"><div class="shot">${D.sideHand('sunk', { label: 'The still at 0:08, with the wrist below the keys' })}<b class="pin" style="left:80%;top:67%">1</b><b class="pin" style="left:45%;top:38%">2</b><span class="tag rec">0:08, on C</span></div>
    <ul class="answer"><li><b>1</b><span>At 0:08 the wrist sinks below the keys. That is the low C, played with the thumb.</span></li><li><b>2</b><span>In the other five, the back of the hand and the forearm make one line.</span></li><li><b>→</b><span><strong>Try this:</strong> play E, G, C slowly and let the arm carry the thumb to C, instead of reaching down with it.</span></li>
      <li style="color:var(--soft)"><b style="background:var(--line);color:var(--ink)">?</b><span>Claude cannot hear the video or feel tension, and it can be wrong. You decide.</span></li></ul></div>
    <div class="row">${button('wrong', 'I do not agree')}${button('ok', 'Save it with week 1', 'go big')}</div>`);
  const last = await choice();
  if (left()) return;
  toast(last === 'wrong' ? 'Noted. Next week the app asks the same question again.' : 'Saved. Next week you can put the two clips side by side.');
  location.hash = 'learn';
}

// ---- Add a song with the camera (made-up result) ----

export async function addScreen(main) {
  const left = begin();
  const song = M.songById('al');
  const example = '<span class="tag no">Example, the camera is not used</span>';
  const paperPhoto = '<div class="sheetphoto"><p style="text-align:center;font:600 26px Georgia,serif;margin-bottom:10px">Aura Lea</p><div id="photo"></div></div>';
  const sheet = () => { drawNotes($('#photo'), (perLine) => M.toAbc(song, 4, { fingers: 'none', chords: false, perLine }), { max: 1.15, min: 0.75 }); };

  main.innerHTML = `<div class="page"><div class="row between"><div><h1>Add a song</h1><p class="soft" style="font-size:23px;margin-top:8px">Photograph the sheet music, one page at a time.</p></div>${example}</div>
    <div class="two wide"><div class="shot" style="padding:34px 40px;background:#5b5852">${paperPhoto}</div>
    <div><h2 style="margin-bottom:14px">For a good photo</h2><ol class="answer">${['The whole page, flat and straight.', 'Even light, without your shadow on it.', 'Printed notes work best. Handwritten ones may not.'].map((t, i) => `<li><b>${i + 1}</b><span>${t}</span></li>`).join('')}</ol><p id="pages" class="soft" style="margin:22px 0">No page yet</p><div class="row">${button('photo', 'Take photo', 'go big')}${button('photo', 'Choose a PDF or picture')}</div></div></div></div>`;
  sheet();
  await choice();
  if (left()) return;
  $('#pages').textContent = '1 page ready';
  $('.shot').animate?.([{ filter: 'brightness(2.4)' }, { filter: 'none' }], 350);
  $('#pages').nextElementSibling.innerHTML = `${button('more', 'Another page')}${button('read', 'Read it with Claude', 'go big')}`;
  for (;;) { const c = await choice(); if (left()) return; if (c === 'read') break; $('#pages').textContent = '2 pages ready'; }
  main.innerHTML = '<div class="page"><div style="margin:auto;text-align:center"><p class="ask">Claude is reading the notes…</p><p class="sub">Both staves, the words and the finger numbers. A page takes a minute or two.</p></div></div>';
  await wait(1800);
  if (left()) return;

  main.innerHTML = `<div class="page"><div class="row between"><div><h1>Is this right?</h1><p class="soft" style="font-size:23px;margin-top:8px">Claude is sure of 7 bars and asks about one.</p></div>${example}</div>
    <div id="paper"></div>
    <div class="two" style="align-items:start"><div><h2 style="margin-bottom:12px">Bar 6: is the second note a G or an A?</h2><div class="row">${button('note g', 'G', 'big')}${button('note a', 'A', 'big')}${button('hear', 'Hear the song')}</div></div>
    <div><h2 style="margin-bottom:12px">Can you play it now?</h2><p>The right hand, yes: five keys. The left hand has chords you have not learned, so start on level 2 with one low note.</p></div></div>
    <div class="row">${button('save', 'Save to my songs', 'go big')}</div></div>`;
  const drawn = drawNotes($('#paper'), (perLine) => M.toAbc(song, 2, { fingers: 'none', perLine }), { max: 1.6, min: 0.85, height: 380 });
  const box = drawn.bars()[5];
  if (box) $('#paper').insertAdjacentHTML('beforeend', `<span class="barhit" aria-hidden="true" style="box-shadow:inset 0 0 0 4px var(--ink);${box}"></span>`);
  const save = $('[data-do="pick save"]');
  save.disabled = true;
  for (;;) {
    const c = await choice();
    if (left()) return;
    if (c.startsWith('note')) { $$('[data-do^="pick note"]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.do === `pick ${c}`)); save.disabled = false; }
    if (c === 'hear' && (await soundReady())) { const notes = M.events(song, 2); const light = follow(drawn, notes); piano.play(notes, { tempo: song.tempo, length: M.lengthOf(song), onNotes: (n) => light.now(n) }).then(() => light.clear()); }
    if (c === 'save') { toast('In the real app the song is now among yours, on this iPad only.'); location.hash = 'songs'; return; }
  }
}
