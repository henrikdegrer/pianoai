// Checks every song in the mockup: bars add up, chords are known, the hands never meet,
// and the written notes hold as many beats as the music says.
//
//   node tools/mockup/check-songs.mjs [path to guardian/tools/melodies/songs.txt]
//
// With the guitar app's song file it also compares every tune with the melodies there and in tools/songs/new-songs.txt.
import fs from 'node:fs';
import * as M from '../../docs/mockup/music.js';

const problems = [];
const bad = (song, text) => problems.push(`${song.title}: ${text}`);

for (const song of M.songs) {
  if (song.harmony.length !== song.tune.length) bad(song, `${song.harmony.length} bars of chords for ${song.tune.length} bars`);
  if (!song.chart) {
    song.tune.forEach((bar, i) => {
      const sum = bar.reduce((n, x) => n + x.beats, 0);
      const lastIsShort = i === song.tune.length - 1 && sum + song.leadBeats === song.beats;
      if (Math.abs(sum - song.beats) > 1e-9 && !lastIsShort) bad(song, `bar ${i + 1} has ${sum} beats, not ${song.beats}`);
    });
  }
  for (let level = 1; level <= 5; level++) {
    const all = M.events(song, level);
    const right = all.filter((n) => n.hand === 'r');
    const left = all.filter((n) => n.hand === 'l');
    for (const r of right) {
      const under = left.find((l) => r.midi <= l.midi && r.at < l.at + l.beats - 1e-9 && l.at < r.at + r.beats - 1e-9);
      if (under) { bad(song, `level ${level}, bar ${r.bar + 1}: the hands meet (${r.midi} and ${under.midi})`); break; }
    }
    if (left.some((n) => n.midi < 33 || n.midi > 59)) bad(song, `level ${level}: a left-hand note is out of place`);
    if (all.some((n) => !Number.isFinite(n.midi) || !(n.beats > 0))) bad(song, `level ${level}: a broken note`);
    if (song.chart) continue;
    // Read the ABC back and add up its lengths.
    const abc = M.toAbc(song, level);
    for (const voice of ['R', 'L']) {
      const text = [...abc.matchAll(new RegExp(`^\\[V:${voice}\\] (.*)$`, 'gm'))].map((m) => m[1]).join(' ');
      if (!text) continue;
      const bars = text.replace(/"[^"]*"|![^!]*!/g, '').split(/\|\]?/).map((b) => b.trim()).filter(Boolean);
      const eighths = (b) => [...b.replace(/\[[^\]]*\]/g, 'c').matchAll(/[_^=]*[A-Ga-gz][,']*(\d+)?(?:\/(\d+))?/g)].reduce((sum, m) => sum + (m[1] ? Number(m[1]) : 1) / (m[2] ? Number(m[2]) : 1), 0);
      const full = song.beats * (song.unit === 8 ? 1 : 2);
      bars.forEach((b, i) => {
        const pickup = i === 0 && song.lead.length;
        const last = i === bars.length - 1;
        if (!pickup && !last && Math.abs(eighths(b) - full) > 1e-9) bad(song, `level ${level}, written ${voice} bar ${i + 1}: ${eighths(b)} eighths, not ${full}`);
      });
    }
  }
}

const [file] = process.argv.slice(2);
if (file) {
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const OPEN = { 6: 40, 5: 45, 4: 50, 3: 55, 2: 59, 1: 64 };
  const lib = {};
  let notes;
  const own = new URL('../songs/new-songs.txt', import.meta.url);
  for (const line of [file, own].flatMap((f) => fs.readFileSync(f, 'utf8').split('\n'))) {
    if (line.startsWith('song ')) lib[line.slice(5).split('|')[1].trim()] = notes = [];
    else if (/^(bar|pick) /.test(line)) for (const t of line.split(' ').slice(1).filter(Boolean)) {
      const [place, , beats] = t.split(':');
      if (place === 'r') continue;
      const m = place.match(/^([A-G])([#b]?)(\d)$/);
      notes.push([m ? 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : OPEN[place[0]] + Number(place.slice(2)), Number(beats)]);
    }
  }
  // Joy to the World was corrected here: bars 7 and 17 follow the hymn tune Antioch (Mutopia Project).
  const CORRECTED = new Set(['joy']);
  for (const song of M.songs.filter((s) => !s.chart && !CORRECTED.has(s.id))) {
    const theirs = lib[song.title];
    if (!theirs) { bad(song, 'not in the guitar file'); continue; }
    const mine = [...song.lead, ...song.tune.flat()].filter((n) => !n.rest);
    const move = mine[0].midi - theirs[0][0];
    const wrong = mine.findIndex((n, i) => !theirs[i] || n.midi - theirs[i][0] !== move || Math.abs(n.beats - theirs[i][1]) > 1e-9);
    if (wrong >= 0 || mine.length !== theirs.length) bad(song, `differs from the guitar app at note ${wrong + 1}`);
  }
}

const tunes = M.songs.filter((s) => !s.chart).length;
console.log(`${tunes} tunes and ${M.songs.length - tunes} chord charts checked on 5 levels.`);
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log('No problems.');
