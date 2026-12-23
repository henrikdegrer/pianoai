// The video test: can Claude see on pictures what the player sees? The player films a few notes and does
// some of them wrong on purpose, says what is true, and only then asks Claude the same question.
import { findNotes, openClip, pick, soundOf, strip } from './clip.js';

const $ = (id) => document.getElementById(id);
const NOTES = 10; // notes per round, with one picture each

const QUESTIONS = {
  wrist: {
    name: 'Wrist',
    ask: 'Is the wrist level here?',
    answers: [['level', 'Level'], ['sinks', 'It sinks'], ['cannot tell', 'I cannot tell']],
    film: [
      'Put the iPad at the right end of the keyboard, on a chair or a shelf, as high as your hands and straight from the side.',
      'Fingers, wrist and elbow must all be in the picture. The front camera lets you see yourself.',
      'Play about ten slow single notes with your right hand, two seconds each.',
      '<b>Let the wrist sink on purpose on some of them.</b> You choose which.',
    ],
    rules: `"level": the forearm, the wrist and the back of the hand make roughly one line, and the wrist is not clearly lower than the top of the white keys.
"sinks": the wrist is clearly lower than that line, so that the hand has to climb from the wrist up to the knuckles.
Judge the middle and the right moment of each picture. The left moment is the landing, where a small dip is normal.`,
  },
  shoulders: {
    name: 'Shoulders',
    ask: 'Are the shoulders down here?',
    answers: [['down', 'Down'], ['raised', 'Raised'], ['cannot tell', 'I cannot tell']],
    film: [
      'Put the iPad to your right and a little further away, straight from the side.',
      'Head, shoulders and hands must all be in the picture.',
      'Play about ten slow single notes with your right hand, two seconds each.',
      '<b>Raise your shoulders on purpose on some of them.</b> You choose which.',
    ],
    rules: `"down": the shoulders hang and there is a clear distance between ear and shoulder.
"raised": the shoulders are clearly pulled up towards the ears compared with a relaxed seat.
You may compare the pictures with each other, because it is the same person and the same camera.`,
  },
};

let question = 'wrist';
let shots = []; // [{ note, blob, url, mine, claude, because }]
let stop = null;
const total = { agree: 0, both: 0, asked: 0, unsure: 0 };

// Claude is reached through the page it is shown on. Elsewhere this stays null, and only that step is missing.
const claude = (async () => {
  const sample = await window.claude?.use?.('sample').catch(() => null);
  if (!sample) return null;
  const limits = await sample.limits().catch(() => null);
  return limits?.images ? { sample, most: limits.images.maxCount } : null;
})().catch(() => null);

function show(id) {
  for (const page of ['start', 'reading', 'judge', 'asking', 'done']) $(page).hidden = page !== id;
  scrollTo(0, 0);
}
const problem = (text) => { $('problem').textContent = text; $('problem').hidden = !text; };

function chooseQuestion(id) {
  question = id;
  for (const b of $('questions').children) b.setAttribute('aria-pressed', b.dataset.id === id);
  $('film').innerHTML = QUESTIONS[id].film.map((t) => `<li>${t}</li>`).join('');
}

// ---- 1. Read the clip ----

$('file').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  problem('');
  show('reading');
  $('step').textContent = 'Listening for your notes…';
  shots.forEach((s) => URL.revokeObjectURL(s.url));
  shots = [];
  try {
    const [sound] = await Promise.all([soundOf(file), openClip($('clip'), file)]);
    const notes = sound ? findNotes(sound) : [];
    const chosen = pick(notes, NOTES, $('clip').duration);
    for (const [i, note] of chosen.entries()) {
      $('step').textContent = notes.length >= 3 ? `Taking pictures of note ${i + 1} of ${chosen.length}…` : `Taking picture ${i + 1} of ${chosen.length}…`;
      shots.push({ note, ...(await strip($('clip'), note, notes.find((n) => n.at > note.at + 0.05))) });
    }
    $('found').textContent = notes.length >= 3 ? `${notes.length} notes found.` : 'No clear notes were heard, so the pictures are taken at even distances.';
    judge(0);
  } catch (error) {
    show('start');
    problem(error.message === 'blank'
      ? 'The video opened, but the browser gave no picture. Please try once more. If it happens again, tell me that it says “blank”.'
      : `This video could not be read (${error.message}). Try a new recording, 20 to 60 seconds long.`);
  }
});

// ---- 2. You first ----

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const label = (shot) => `${clock(shot.note.at)}${shot.note.name ? `, on ${shot.note.name}` : ''}`;

function judge(i) {
  const q = QUESTIONS[question];
  show('judge');
  $('ask').textContent = q.ask;
  $('count').textContent = `${i + 1} of ${shots.length}, at ${label(shots[i])}`;
  $('picture').src = shots[i].url;
  $('picture').alt = `Three moments of the note at ${label(shots[i])}`;
  $('answers').innerHTML = q.answers.map(([id, name]) => `<button data-answer="${id}">${name}</button>`).join('');
  $('answers').onclick = (event) => {
    const answer = event.target.closest('button')?.dataset.answer;
    if (!answer) return;
    shots[i].mine = answer;
    if (i + 1 < shots.length) judge(i + 1); else ready();
  };
  $('before').hidden = i === 0;
  $('before').onclick = () => judge(i - 1);
}

async function ready() {
  const q = QUESTIONS[question];
  const kinds = new Set(shots.map((s) => s.mine).filter((a) => a !== 'cannot tell'));
  show('asking');
  $('askTitle').textContent = 'Now Claude';
  $('askText').textContent = `Claude gets these ${shots.length} pictures and the same question, but not your answers.${kinds.size < 2 ? ` All your answers are the same, so this round says little. A better test has both kinds: ${q.answers[0][1].toLowerCase()} and ${q.answers[1][1].toLowerCase()}.` : ''}`;
  $('thumbs').innerHTML = shots.map((s) => `<img src="${s.url}" alt="">`).join('');
  $('send').hidden = false;
  $('cancel').hidden = true;
  if (!(await claude)) {
    $('send').hidden = true;
    $('askText').textContent = 'Asking Claude only works on the private Claude page of this test. Your answers so far are fine.';
  }
}

// ---- 3. Claude ----

function prompt(group) {
  const q = QUESTIONS[question];
  return `An adult beginner films their own piano playing from the side to check one thing. You get ${group.length} pictures. Each picture shows one note as three moments side by side, from left to right: about 0.1, 0.3 and 0.6 seconds after the key was struck.

The question for each picture: ${q.ask}

${q.rules}
"cannot tell": the place is hidden, cut off or blurred, or the difference is too small to be sure.

Judge every picture on its own merits. Do not expect a certain share of them to be wrong: it can be all of them or none. Do not guess, use "cannot tell" instead. Say nothing about fingers, tension or anything else.

The notes, in the order of the pictures: ${group.map((s, i) => `${i + 1}) ${label(s)}`).join('; ')}.

Reply with only a JSON array with one object per picture, in the same order, like this:
[{"picture": 1, "answer": "${q.answers[0][0]}", "because": "at most twelve plain words about what you see"}]
The answer is one of: ${q.answers.map(([id]) => `"${id}"`).join(', ')}.`;
}

const TROUBLE = {
  not_granted: 'Claude was not allowed to look. Reload the page if you want to be asked again.',
  rate_limited: 'Claude is busy or you have reached a limit. Try again later.',
  image_rejected: 'Claude could not open the pictures. Try another video.',
  refused: 'Claude did not want to answer this one. Try another video.',
};

$('send').addEventListener('click', async () => {
  const { sample, most } = await claude;
  stop = new AbortController();
  $('send').hidden = true;
  $('cancel').hidden = false;
  $('askTitle').textContent = 'Claude is looking…';
  $('askText').textContent = 'This can take a minute or two.';
  try {
    // Only a few pictures may go at a time, so the round is asked in portions. After an error, only
    // the portions without an answer are asked again.
    const allowed = new Set(QUESTIONS[question].answers.map(([id]) => id));
    const groups = Array.from({ length: Math.ceil(shots.length / most) }, (_, i) => shots.slice(i * most, (i + 1) * most));
    await Promise.all(groups.filter((group) => !group[0].claude).map(async (group) => {
      const list = await sample.json(prompt(group), { images: group.map((s) => s.blob), modelTier: 'complex', cache: false, signal: stop.signal });
      group.forEach((shot, i) => {
        const a = Array.isArray(list) ? list.find((x) => Number(x?.picture) === i + 1) ?? list[i] : null;
        shot.claude = allowed.has(a?.answer) ? a.answer : 'cannot tell';
        shot.because = String(a?.because ?? '').slice(0, 140);
      });
    }));
    result();
  } catch (error) {
    await ready();
    if (error?.code !== 'cancelled') $('askText').textContent = TROUBLE[error?.code] ?? `That did not work (${error?.code ?? 'unknown'}). You can try once more.`;
  }
});
$('cancel').addEventListener('click', () => stop?.abort());

// ---- 4. The result ----

function result() {
  const q = QUESTIONS[question];
  const name = Object.fromEntries(q.answers);
  const both = shots.filter((s) => s.mine !== 'cannot tell' && s.claude !== 'cannot tell');
  const agree = both.filter((s) => s.mine === s.claude);
  const unsure = shots.filter((s) => s.claude === 'cannot tell' && s.mine !== 'cannot tell').length;
  total.agree += agree.length;
  total.both += both.length;
  total.asked += shots.length;
  total.unsure += unsure;
  show('done');
  $('score').textContent = both.length ? `Claude agreed with you on ${agree.length} of ${both.length}` : 'Nothing to compare';
  $('scoreText').textContent = `${unsure ? `On ${unsure} more it could not tell. ` : ''}${total.both > both.length ? `All rounds together: ${total.agree} of ${total.both}. ` : ''}For the app, Claude should be right at least 95 times in 100, so a few rounds are needed.`;
  const table = document.createElement('table');
  table.innerHTML = '<thead><tr><th>Note</th><th>You</th><th>Claude</th><th>What Claude saw</th></tr></thead>';
  const body = table.createTBody();
  for (const s of shots) {
    const row = body.insertRow();
    row.className = s.mine === s.claude ? '' : 'differs';
    const picture = document.createElement('img');
    picture.src = s.url;
    picture.alt = '';
    const cell = row.insertCell();
    cell.append(picture, label(s));
    // Claude's words are text, never markup.
    for (const text of [name[s.mine], name[s.claude], s.because]) row.insertCell().textContent = text;
  }
  $('table').replaceChildren(table);
  $('report').value = [
    `PianoAI video test, ${q.name.toLowerCase()}: agreed on ${agree.length} of ${both.length}, Claude could not tell on ${unsure}.`,
    ...shots.map((s, i) => `${i + 1}. ${label(s)}: me ${s.mine}, Claude ${s.claude} (${s.because})`),
    `All rounds: ${total.agree} of ${total.both}, ${total.asked} pictures.`,
  ].join('\n');
  $('copied').textContent = '';
}
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('report').value); } catch { $('report').select(); document.execCommand('copy'); }
  $('copied').textContent = 'Copied. Paste it in the chat with Claude.';
});
$('again').addEventListener('click', () => show('start'));

$('questions').innerHTML = Object.entries(QUESTIONS).map(([id, q]) => `<button data-id="${id}">${q.name}</button>`).join('');
$('questions').addEventListener('click', (event) => { const b = event.target.closest('button'); if (b) chooseQuestion(b.dataset.id); });
chooseQuestion('wrist');
show('start');
