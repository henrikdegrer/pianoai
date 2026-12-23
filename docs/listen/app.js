import * as D from './detect.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// ---- What to play ----

const single = [60, 64, 67, 62, 65, 69, 72, 71, 74, 76, 66, 70, 59, 55, 57, 53, 50, 52, 48, 54]
  .map((m) => ({ right: m >= 60 ? [m] : [], left: m < 60 ? [m] : [], title: D.noteName(m), key: D.fullName(m) }));
const chord = (title, left) => ({ title, left, right: [], key: title });
const chords = [
  chord('C', [48, 52, 55]), chord('F', [53, 57, 60]), chord('G', [55, 59, 62]), chord('Am', [57, 60, 64]), chord('Dm', [50, 53, 57]),
  chord('Em', [52, 55, 59]), chord('F', [48, 53, 57]), chord('G', [50, 55, 59]), chord('Am', [48, 52, 57]), chord('C', [52, 55, 60]),
];
const both = [['C', [48, 52, 55], 64], ['C', [48, 52, 55], 67], ['F', [48, 53, 57], 69], ['F', [48, 53, 57], 65], ['G', [50, 55, 59], 67],
  ['G', [50, 55, 59], 74], ['C', [48, 52, 55], 72], ['Am', [48, 52, 57], 72], ['Am', [48, 52, 57], 71], ['C', [48, 52, 55], 62]]
  .map(([title, left, m]) => ({ title, left, right: [m], key: `${title} + ${D.fullName(m)}` }));
const pedal = [chords[0], chords[6], chords[7], chords[8], chords[4], chords[0]];

const ROUNDS = [
  { id: 'single', name: 'Single notes', tip: 'Play the marked key once and hold it for a second.', list: single,
    intro: 'Play one note at a time. The iPad also learns how your piano sounds, which helps with the chords later.' },
  { id: 'chords', name: 'Chords', tip: 'Press all three keys together and hold for a second.', list: chords,
    intro: 'Three keys at the same time. Use either hand.' },
  { id: 'both', name: 'Two hands', tip: 'Chord in the left hand, one note in the right, all together.', list: both,
    intro: 'A chord in the left hand (orange) and one note in the right (blue), pressed together. Play the right hand a little louder. This is the hard one for the iPad.' },
  { id: 'pedal', name: 'Chords with the pedal', tip: 'Keep the right pedal down the whole time.', list: pedal,
    intro: 'Press the right pedal and keep it down for the whole round, so the chords ring into each other.' },
];

// ---- Microphone ----

let audio;
let analyser;
let buffer;
let noise = 0.0005;
let loudest = 0;

async function openMic() {
  audio = new (window.AudioContext || window.webkitAudioContext)();
  const resumed = audio.resume();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
  await resumed;
  analyser = audio.createAnalyser();
  analyser.fftSize = 32768;
  audio.createMediaStreamSource(stream).connect(analyser);
  buffer = new Float32Array(analyser.fftSize);
  navigator.wakeLock?.request('screen').catch(() => {});
}

function rmsNow() {
  analyser.getFloatTimeDomainData(buffer);
  let sum = 0;
  for (let i = buffer.length - 1024; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / 1024);
}

async function measureRoom() {
  await wait(800);
  const seen = [];
  for (let i = 0; i < 60; i++) { seen.push(rmsNow()); await wait(25); }
  seen.sort((a, b) => a - b);
  noise = Math.max(0.0002, seen[Math.floor(seen.length * 0.8)]);
}

// Waits for a new sound, lets it settle, and returns the sound just after the hammer hits.
async function nextSound(cancelled) {
  const recent = [];
  let quietSince = performance.now();
  for (;;) {
    if (cancelled()) return null;
    if (audio.state !== 'running') { $('heard').textContent = 'The microphone is paused. Tap the screen.'; await wait(200); continue; }
    const level = rmsNow();
    $('level').style.width = `${Math.min(100, Math.max(0, (20 * Math.log10(level + 1e-6) + 70) * 1.6))}%`;
    recent.push(level);
    if (recent.length > 16) recent.shift();
    if (level > Math.max(noise * 4, 0.0012) && level > 2 * Math.min(...recent)) {
      const at = audio.currentTime;
      while (audio.currentTime < at + 0.43) {
        await wait(10);
        if (cancelled()) return null;
      }
      analyser.getFloatTimeDomainData(buffer);
      for (const v of buffer) loudest = Math.max(loudest, Math.abs(v));
      return buffer.slice(buffer.length - 16384);
    }
    if (performance.now() - quietSince > 12000) {
      $('heard').className = 'heard no';
      $('heard').textContent = 'I hear nothing. Play a little louder, or skip this one.';
      quietSince = Infinity;
    }
    await wait(15);
  }
}

// ---- Judging ----

let cents = [];
let profiles = [];
let results = {};
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

function judge(round, item, sound) {
  const rate = audio.sampleRate;
  if (round.id === 'single') {
    const want = item.right[0] ?? item.left[0];
    const got = D.singleNote(sound, rate);
    const ok = got?.midi === want;
    return { ok, heard: got ? D.fullName(got.midi) : 'no clear note', learn: ok ? { cents: got.cents, profile: D.overtones(sound, rate, want, got.cents) } : null };
  }
  const strengths = D.noteStrengths(sound, rate, middle(cents), profiles);
  if (round.id === 'both') {
    const triad = D.bestTriad(strengths, 60);
    const top = D.topNote(strengths);
    const chordOk = triad?.name === item.title;
    const noteOk = top === item.right[0];
    return { ok: chordOk && noteOk, chordOk, noteOk, heard: `${triad?.name ?? '?'} + ${top ? D.fullName(top) : '?'}` };
  }
  const triad = D.bestTriad(strengths);
  return { ok: triad?.name === item.title, heard: triad?.name ?? 'no clear chord' };
}

// ---- Screens ----

function show(id) {
  for (const page of ['start', 'play', 'between', 'done']) $(page).hidden = page !== id;
}

const BLACK = new Set([1, 3, 6, 8, 10]);
function drawKeys(item) {
  const from = 48;
  const to = 79;
  let x = 0;
  let white = '';
  let black = '';
  const kind = (m) => (item.left.includes(m) ? ' l' : item.right.includes(m) ? ' r' : '');
  for (let m = from; m <= to; m++) {
    if (BLACK.has(m % 12)) {
      black += `<rect class="b${kind(m)}" x="${x - 15}" y="0" width="30" height="145" rx="3"/>`;
    } else {
      white += `<rect class="w${kind(m)}" x="${x + 1}" y="0" width="48" height="236" rx="5"/>`;
      if (kind(m)) white += `<text x="${x + 25}" y="215" fill="#fff">${D.noteName(m)}</text>`;
      else if (m === 60) white += `<text class="mid" x="${x + 25}" y="215">C</text>`;
      x += 50;
    }
  }
  $('keys').innerHTML = white + black;
}

function showItem(round, item, i) {
  $('round').textContent = round.name;
  $('tip').textContent = round.tip;
  $('count').textContent = `${i + 1} of ${round.list.length}`;
  $('fill').style.width = `${(100 * i) / round.list.length}%`;
  const hand = item.right.length ? 'r' : 'l';
  if (round.id === 'both') $('ask').innerHTML = `<span class="l">${item.title}</span> <small>chord and</small> <span class="r">${D.noteName(item.right[0])}</span>`;
  else if (round.id === 'single') $('ask').innerHTML = `<span class="${hand}">${item.title}</span>`;
  else $('ask').innerHTML = `<span class="l">${item.title}</span> <small>chord</small>`;
  $('heard').className = 'heard';
  $('heard').textContent = '';
  drawKeys(item);
  $('play').dataset.item = `${round.id}:${i}`;
}

let run = 0;
let action = null; // 'redo', 'skip' or 'stop', set by the buttons
for (const id of ['redo', 'skip', 'stop']) $(id).addEventListener('click', () => { action = id; });
document.addEventListener('click', () => audio?.state !== 'running' && audio?.resume());

function tap(button) {
  return new Promise((done) => button.addEventListener('click', done, { once: true }));
}

async function test() {
  const mine = ++run;
  cents = [];
  profiles = [];
  results = {};
  loudest = 0;
  rounds: for (const [r, round] of ROUNDS.entries()) {
    $('btSmall').textContent = `Part ${r + 1} of ${ROUNDS.length}`;
    $('btTitle').textContent = round.name;
    $('btText').textContent = round.intro;
    show('between');
    await tap($('btGo'));
    show('play');
    const answers = (results[round.id] = []);
    $('redo').disabled = true;
    action = null;
    for (let i = 0; i < round.list.length; ) {
      const item = round.list[i];
      showItem(round, item, i);
      const sound = await nextSound(() => action !== null || mine !== run);
      if (sound) {
        const answer = { key: item.key, ...judge(round, item, sound) };
        answers[i] = answer;
        $('heard').className = `heard ${answer.ok ? 'ok' : 'no'}`;
        $('heard').textContent = answer.ok ? `Heard ${answer.heard}` : `Heard ${answer.heard}, expected ${item.key}`;
        $('redo').disabled = false;
        for (let t = 0; t < 14 && !action; t++) await wait(100);
        if (!action) { i++; continue; }
        if (action === 'skip') { action = null; i++; continue; }
        if (action === 'redo') { action = null; answers.length = i; continue; }
      }
      if (action === 'stop') break rounds;
      if (action === 'redo') { i = Math.max(0, i - 1); answers.length = i; }
      if (action === 'skip') { answers[i] = { key: item.key, ok: false, skipped: true, heard: 'skipped' }; i++; }
      $('redo').disabled = i === 0;
      action = null;
    }
    if (round.id === 'single') {
      const learned = answers.filter((a) => a?.learn).map((a) => a.learn);
      cents = learned.map((l) => l.cents);
      profiles = learned.map((l) => l.profile);
    }
  }
  finish();
}

function finish() {
  const rows = [];
  const line = (name, list, test_) => {
    const played = list.filter((a) => a && !a.skipped);
    if (!played.length) return;
    const good = played.filter(test_).length;
    const wrong = played.filter((a) => !test_(a)).map((a) => `${a.key} heard as ${a.heard}`);
    rows.push({ name, score: `${good} of ${played.length}`, wrong: wrong.join('; ') || 'None' });
  };
  const ok = (a) => a.ok;
  line('Single notes', results.single ?? [], ok);
  line('Chords', results.chords ?? [], ok);
  line('Two hands: the chord', results.both ?? [], (a) => a.chordOk);
  line('Two hands: the melody note', results.both ?? [], (a) => a.noteOk);
  line('Chords with the pedal', results.pedal ?? [], ok);

  const table = document.createElement('table');
  table.innerHTML = '<thead><tr><th>Part</th><th>Right</th><th>Mistakes</th></tr></thead>';
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const text of [row.name, row.score, row.wrong]) tr.insertCell().textContent = text;
  }
  $('table').replaceChildren(rows.length ? table : 'Nothing was played.');

  const skipped = Object.values(results).flat().filter((a) => a?.skipped).length;
  const tuning = cents.length ? middle(cents) : null;
  const notes = [];
  if (loudest > 0.98) notes.push('Some sounds were too loud for the microphone and were cut off. Try again a little softer.');
  if (tuning !== null) notes.push(Math.abs(tuning) <= 10 ? 'Your piano is close to standard pitch.' : `Your piano is about ${Math.abs(tuning)} hundredths of a semitone ${tuning < 0 ? 'below' : 'above'} standard pitch. The app can adapt to that.`);
  $('extra').textContent = notes.join(' ');
  $('report').value = [
    'PianoAI listening test',
    ...rows.map((r) => `${r.name}: ${r.score}. Mistakes: ${r.wrong}`),
    `Skipped: ${skipped}`,
    `Pitch: ${tuning === null ? 'not measured' : `${tuning} cents`}. Loudest: ${loudest.toFixed(2)}. Room noise: ${noise.toFixed(5)}. Sample rate: ${audio.sampleRate}.`,
  ].join('\n');
  $('copied').textContent = '';
  show('done');
}

$('go').addEventListener('click', async () => {
  $('go').disabled = true;
  $('problem').hidden = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
    await openMic();
    $('go').textContent = 'Listening to the room…';
    await measureRoom();
    test();
  } catch (error) {
    $('problem').textContent = error.name === 'NotAllowedError'
      ? 'The microphone is not on yet. If you have just allowed it, press the button again. If you are in the Claude app, open this page in Safari instead, because the app does not lend pages the microphone. If Safari has blocked it, tap the page menu in the address bar, choose Website Settings and set Microphone to Allow.'
      : 'The microphone could not be opened. Close other apps that use it, reload the page and try again.';
    $('problem').hidden = false;
  }
  $('go').disabled = false;
  $('go').textContent = 'Turn on the microphone';
});
$('again').addEventListener('click', test);
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('report').value);
    $('copied').textContent = 'Copied. Paste it into the chat with Claude.';
  } catch {
    $('report').select();
    $('copied').textContent = 'Could not copy. Select the text below and copy it by hand.';
  }
});
