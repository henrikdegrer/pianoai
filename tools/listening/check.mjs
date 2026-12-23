// Measures the note detector (docs/listen/detect.js) on real piano recordings.
//
//   node tools/listening/check.mjs
//
// Needs npm and ffmpeg. The recordings come from two npm packages and are kept in a
// temporary folder, never in this repository. Chords are mixed from single recorded
// notes, with small differences in loudness and timing plus some noise.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as D from '../../docs/listen/detect.js';

const RATE = 48000;
const DIR = path.join(os.tmpdir(), 'pianoai-samples');
const SETS = [
  { name: 'Piano A', pkg: 'tonejs-instrument-piano-mp3@1.1.2', ext: '.mp3' },
  { name: 'Piano B', pkg: '@audio-samples/piano-velocity8@1.0.5', ext: '.ogg' },
];
const STEP = { C: 0, Cs: 1, D: 2, Ds: 3, E: 4, F: 5, Fs: 6, G: 7, Gs: 8, A: 9, As: 10, B: 11 };

let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function load({ pkg, ext }) {
  const dir = path.join(DIR, pkg.replace(/\W+/g, '_'));
  if (!fs.existsSync(path.join(dir, 'ready'))) {
    fs.mkdirSync(dir, { recursive: true });
    const file = execFileSync('npm', ['pack', pkg, '--silent'], { cwd: dir }).toString().trim().split('\n').pop();
    execFileSync('tar', ['xzf', file], { cwd: dir });
    for (const f of fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(ext))) {
      const [, note, octave] = path.basename(f).replace('#', 's').match(/^([A-G]s?)(\d)/);
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(dir, f), '-t', '4', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', path.join(dir, `${STEP[note] + 12 * (Number(octave) + 1)}.f32`)]);
    }
    fs.writeFileSync(path.join(dir, 'ready'), '');
  }
  const notes = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.f32'))) {
    const raw = fs.readFileSync(path.join(dir, f));
    const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
    const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const start = x.findIndex((v) => Math.abs(v) > 0.05 * peak);
    notes[parseInt(f, 10)] = x.subarray(Math.max(0, start - 200));
  }
  return notes;
}

// A note from the set, or its nearest neighbour shifted in pitch.
function sound(set, midi) {
  if (set[midi]) return set[midi];
  const from = [1, -1, 2, -2].find((d) => set[midi + d]);
  const src = set[midi + from];
  const ratio = 2 ** (-from / 12);
  const out = new Float32Array(Math.floor(src.length / ratio) - 2);
  for (let i = 0; i < out.length; i++) {
    const at = i * ratio;
    const j = Math.floor(at);
    out[i] = src[j] + (src[j + 1] - src[j]) * (at - j);
  }
  return (set[midi] = out);
}

function mix(set, notes, { ringing = [], louder = null } = {}) {
  const length = Math.floor(RATE * 0.45);
  const out = new Float32Array(length);
  const add = (midi, gain, delay, skip) => {
    const x = sound(set, midi);
    let energy = 0;
    for (let i = 0; i < 9600; i++) energy += x[i] ** 2;
    const g = (0.1 * gain) / Math.sqrt(energy / 9600);
    for (let i = delay; i < length; i++) out[i] += g * (x[i - delay + skip] || 0);
  };
  for (const m of notes) add(m, (m === louder ? 1.3 : 1) * (0.65 + 0.35 * random()), Math.floor(random() * 0.03 * RATE), 0);
  for (const m of ringing) add(m, 0.7, 0, RATE);
  for (let i = 0; i < length; i++) out[i] += 0.005 * (random() * 2 - 1);
  return out;
}

const CHORDS = [
  ['C', [48, 52, 55]], ['C', [60, 64, 67]], ['F', [48, 53, 57]], ['F', [53, 57, 60]], ['G', [50, 55, 59]], ['G', [55, 59, 62]], ['G', [47, 50, 55]],
  ['Am', [48, 52, 57]], ['Am', [57, 60, 64]], ['Dm', [50, 53, 57]], ['Em', [52, 55, 59]], ['D', [50, 54, 57]], ['Bb', [50, 53, 58]],
];
const LEARN = [48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 79];

for (const which of SETS) {
  const set = load(which);
  const row = (name, good, all) => console.log(`${which.name}  ${name.padEnd(34)} ${good} of ${all}`);

  let good = 0;
  let all = 0;
  for (let m = 48; m <= 84; m++) for (let r = 0; r < 3; r++) { all++; if (D.singleNote(mix(set, [m]), RATE)?.midi === m) good++; }
  row('Single notes', good, all);

  const profiles = LEARN.map((m) => D.overtones(mix(set, [m]), RATE, m));
  for (const pedal of [false, true]) {
    const tail = pedal ? ', pedal down' : '';
    good = all = 0;
    CHORDS.forEach(([name, notes], i) => {
      for (let r = 0; r < 4; r++) {
        all++;
        const ringing = pedal ? CHORDS[(i + 3 + r) % CHORDS.length][1] : [];
        if (D.bestTriad(D.noteStrengths(mix(set, notes, { ringing }), RATE, 0, profiles)).name === name) good++;
      }
    });
    row(`Chords${tail}`, good, all);

    let chord = 0;
    let melody = 0;
    all = 0;
    for (const [name, notes] of CHORDS.filter(([, n]) => n[2] < 60)) {
      for (const m of [60, 62, 64, 65, 67, 69, 71, 72, 74, 76]) {
        const ringing = pedal ? CHORDS[all % CHORDS.length][1] : [];
        const s = D.noteStrengths(mix(set, [...notes, m], { ringing, louder: m }), RATE, 0, profiles);
        all++;
        if (D.bestTriad(s, 60)?.name === name) chord++;
        if (D.topNote(s) === m) melody++;
      }
    }
    row(`Two hands, the chord${tail}`, chord, all);
    row(`Two hands, the melody note${tail}`, melody, all);
  }
}
