// Works out which piano notes are sounding in a short piece of sound.
//
// The sound's spectrum is explained as a mix of single piano notes, each with its
// overtones (non-negative matrix factorisation with a fixed dictionary). The detector
// is never told which note was asked for, so its answers are blind.

export const LOW = 43;   // G2
export const HIGH = 86;  // D6
const SIZE = 16384;      // samples analysed, about a third of a second
const TOP_HZ = 4500;
const STRETCH = 0.0004;  // piano overtones lie slightly sharp of whole multiples
const POWER = 1;          // below 1 would make quiet overtones count for more

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const noteName = (midi) => NAMES[((midi % 12) + 12) % 12];
export const fullName = (midi) => noteName(midi) + (Math.floor(midi / 12) - 1);
export const toHz = (midi, cents = 0) => 440 * 2 ** ((midi - 69 + cents / 100) / 12);

// ---- Spectrum ----

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const cos = new Float64Array(half);
    const sin = new Float64Array(half);
    for (let k = 0; k < half; k++) {
      cos[k] = Math.cos((-2 * Math.PI * k) / len);
      sin[k] = Math.sin((-2 * Math.PI * k) / len);
    }
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const tr = re[b] * cos[k] - im[b] * sin[k];
        const ti = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

function spectrum(samples, rate) {
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  const from = Math.max(0, samples.length - SIZE);
  for (let i = 0; i < SIZE && from + i < samples.length; i++) {
    re[i] = samples[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  }
  fft(re, im);
  const bins = Math.floor((TOP_HZ * SIZE) / rate);
  const mag = new Float64Array(bins);
  for (let i = 0; i < bins; i++) mag[i] = Math.hypot(re[i], im[i]);
  return mag;
}

// ---- Dictionary of single notes ----

// Shape of a steady tone seen through the window, at a distance of x bins from its centre.
function lobe(x) {
  const a = Math.abs(x);
  if (a >= 2) return 0;
  if (a < 1e-6) return 1;
  if (Math.abs(a - 1) < 1e-6) return 0.5;
  return Math.abs(Math.sin(Math.PI * a) / (Math.PI * a * (1 - a * a)));
}

// How loud each overtone of one played note is, compared with the loudest.
// Measured on the player's own piano, this makes the dictionary fit that piano.
export function overtones(samples, rate, midi, cents = 0) {
  const mag = spectrum(samples, rate);
  const f0 = toHz(midi, cents);
  const gains = [];
  for (let h = 1; h <= 20; h++) {
    const centre = (h * f0 * Math.sqrt(1 + STRETCH * h * h) * SIZE) / rate;
    const reach = 3 + 0.5 * h;
    if (centre + reach >= mag.length) break;
    let best = 0;
    for (let b = Math.floor(centre - reach); b <= centre + reach; b++) best = Math.max(best, mag[b]);
    gains.push(best);
  }
  const max = Math.max(...gains);
  return { midi, gains: gains.map((g) => g / max) };
}

// Overtones for any note, from the measured notes nearest to it.
function gainsFor(midi, profiles) {
  if (!profiles.length) return null;
  const near = [...profiles].sort((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi)).slice(0, 3);
  const weights = near.map((p) => 1 / (0.5 + Math.abs(p.midi - midi)));
  return Array.from({ length: 20 }, (_, i) => {
    let sum = 0;
    let of = 0;
    near.forEach((p, k) => { if (p.gains[i] !== undefined) { sum += weights[k] * p.gains[i]; of += weights[k]; } });
    return of ? sum / of : 0.72 ** i;
  });
}

const cache = new Map();
let profilesInUse = null;
function dictionary(rate, cents, profiles) {
  if (profiles !== profilesInUse) { cache.clear(); profilesInUse = profiles; }
  const step = Math.round(cents / 5) * 5;
  const key = rate + ':' + step;
  if (cache.has(key)) return cache.get(key);
  const bins = Math.floor((TOP_HZ * SIZE) / rate);
  const rows = [];
  for (let midi = LOW; midi <= HIGH; midi++) {
    const row = new Float64Array(bins);
    const f0 = toHz(midi, step);
    const learned = gainsFor(midi, profiles);
    for (let h = 1; h <= 20; h++) {
      const centre = (h * f0 * Math.sqrt(1 + STRETCH * h * h) * SIZE) / rate;
      if (centre > bins + 2) break;
      const gain = learned ? learned[h - 1] : 0.72 ** (h - 1);
      // Overtones may sit a little off, so each is widened as it goes up.
      const wide = 1 + 0.06 * h;
      for (let b = Math.max(0, Math.floor(centre - 2 * wide)); b <= centre + 2 * wide && b < bins; b++) {
        row[b] = Math.max(row[b], (gain * lobe((b - centre) / wide)) ** POWER);
      }
    }
    let sum = 0;
    for (const v of row) sum += v;
    for (let b = 0; b < bins; b++) row[b] /= sum;
    // Only the filled bins matter; keeping a list of them makes this much faster.
    const at = [];
    for (let b = 0; b < bins; b++) if (row[b] > 1e-7) at.push(b);
    rows.push({ at: Int32Array.from(at), w: Float64Array.from(at, (b) => row[b]) });
  }
  cache.set(key, rows);
  return rows;
}

const NONE = [];

// How strongly each note from LOW to HIGH sounds, scaled so the strongest is 1.
export function noteStrengths(samples, rate, cents = 0, profiles = NONE, rounds = 60) {
  const mag = spectrum(samples, rate);
  let peak = 0;
  for (const m of mag) peak = Math.max(peak, m);
  if (!peak) return new Float64Array(HIGH - LOW + 1);
  const v = mag.map((m) => Math.max(0, m / peak - 0.004) ** POWER);
  const rows = dictionary(rate, cents, profiles);
  const h = new Float64Array(rows.length).fill(1);
  const mix = new Float64Array(v.length);
  for (let r = 0; r < rounds; r++) {
    mix.fill(1e-6);
    rows.forEach(({ at, w }, k) => { for (let i = 0; i < at.length; i++) mix[at[i]] += h[k] * w[i]; });
    rows.forEach(({ at, w }, k) => {
      let sum = 0;
      for (let i = 0; i < at.length; i++) sum += (w[i] * v[at[i]]) / mix[at[i]];
      h[k] *= sum;
    });
  }
  const max = Math.max(...h);
  return h.map((x) => x / (max || 1));
}

// ---- One note at a time ----

// Pitch by the McLeod method: finds the period at which the sound repeats itself.
export function singleNote(samples, rate) {
  const n = Math.min(samples.length, 6144);
  const x = samples.subarray(samples.length - n);
  const maxLag = Math.min(Math.floor(rate / toHz(LOW - 2)), n >> 1);
  const nsdf = new Float64Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    let ac = 0;
    let en = 0;
    for (let i = 0; i + lag < n; i++) {
      ac += x[i] * x[i + lag];
      en += x[i] * x[i] + x[i + lag] * x[i + lag];
    }
    nsdf[lag] = en ? (2 * ac) / en : 0;
  }
  const peaks = [];
  let lag = 1;
  while (lag < maxLag && nsdf[lag] > 0) lag++;
  while (lag < maxLag) {
    while (lag < maxLag && nsdf[lag] <= 0) lag++;
    let best = lag;
    while (lag < maxLag && nsdf[lag] > 0) { if (nsdf[lag] > nsdf[best]) best = lag; lag++; }
    if (best > 1 && best < maxLag) peaks.push(best);
  }
  if (!peaks.length) return null;
  const top = Math.max(...peaks.map((p) => nsdf[p]));
  if (top < 0.6) return null;
  const p = peaks.find((q) => nsdf[q] >= 0.9 * top);
  const [a, b, c] = [nsdf[p - 1], nsdf[p], nsdf[p + 1]];
  const period = p + (a - c) / (2 * (a - 2 * b + c) || 1);
  const exact = 69 + 12 * Math.log2(rate / period / 440);
  const midi = Math.round(exact);
  return { midi, cents: Math.round((exact - midi) * 100) };
}

// ---- Chords ----

const PRESENT = 0.4; // share of the strongest note that counts as sounding

export function soundingNotes(strengths, limit = PRESENT) {
  const out = [];
  strengths.forEach((s, i) => { if (s >= limit) out.push(LOW + i); });
  return out;
}

// The major or minor chord that fits best, for example { root: 0, minor: false, name: 'C' }.
export function bestTriad(strengths, below = HIGH + 1) {
  const chroma = new Float64Array(12);
  strengths.forEach((s, i) => { if (LOW + i < below && s > 0.08) chroma[(LOW + i) % 12] += Math.sqrt(s); });
  const total = chroma.reduce((a, b) => a + b, 0);
  if (!total) return null;
  let best = null;
  for (let root = 0; root < 12; root++) {
    for (const minor of [false, true]) {
      const tones = [chroma[root], chroma[(root + (minor ? 3 : 4)) % 12], chroma[(root + 7) % 12]];
      const inside = tones[0] + tones[1] + tones[2];
      const score = (2 * inside - total + 1.5 * Math.min(...tones)) / total;
      if (!best || score > best.score) best = { root, minor, score, name: NAMES[root] + (minor ? 'm' : '') };
    }
  }
  return best;
}

// The highest note that clearly sounds: the melody when a chord is held underneath.
export function topNote(strengths, limit = PRESENT) {
  const notes = soundingNotes(strengths, limit);
  return notes.length ? notes[notes.length - 1] : null;
}
