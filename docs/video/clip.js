// Reads a short video of someone playing the piano: finds the moment of every note in the sound, and
// takes three pictures just after each one. All of it happens on the device.
import { noteName, singleNote } from '../listen/detect.js';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const LOOK = [0.12, 0.32, 0.58]; // seconds after the key was struck

/** The sound of the clip as one channel, or null when this browser cannot read it from the video. */
export async function soundOf(file) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  try {
    const data = await file.arrayBuffer();
    const sound = await new Promise((done, fail) => { ctx.decodeAudioData(data, done, fail)?.catch?.(fail); });
    const samples = new Float32Array(sound.length);
    for (let c = 0; c < sound.numberOfChannels; c++) {
      const x = sound.getChannelData(c);
      for (let i = 0; i < x.length; i++) samples[i] += x[i] / sound.numberOfChannels;
    }
    return { samples, rate: sound.sampleRate };
  } catch {
    return null;
  } finally {
    ctx.close().catch(() => {});
  }
}

/** The start of every note, as [{ at, name }]. A note starts where the sound suddenly gets louder. */
export function findNotes({ samples, rate }) {
  const hop = Math.round(rate / 100);
  const loud = [];
  for (let from = 1; from + hop < samples.length; from += hop) {
    let sum = 0;
    // The difference between neighbours leaves out the rumble of the room and of the bench.
    for (let i = from; i < from + hop; i++) sum += (samples[i] - samples[i - 1]) ** 2;
    loud.push(10 * Math.log10(sum / hop + 1e-12));
  }
  const quiet = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.1)] ?? -100;
  const top = Math.max(...loud);
  const floor = Math.max(quiet + 10, top - 34);
  const notes = [];
  for (let i = 4; i < loud.length - 3; i++) {
    const before = Math.min(...loud.slice(Math.max(0, i - 8), i));
    const rise = Math.max(loud[i], loud[i + 1], loud[i + 2]) - before;
    if (loud[i] < floor || rise < 7) continue;
    const at = i / 100;
    if (notes.length && at - notes[notes.length - 1].at < 0.3) continue;
    const from = Math.round((at + 0.09) * rate);
    const pitch = from + 16384 < samples.length ? singleNote(samples.subarray(from, from + 16384), rate) : null;
    notes.push({ at, name: pitch ? noteName(pitch.midi) : null });
  }
  return notes;
}

function once(target, name, ms) {
  return new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error(`no ${name}`)), ms);
    target.addEventListener(name, () => { clearTimeout(late); done(); }, { once: true });
    target.addEventListener('error', () => { clearTimeout(late); fail(new Error('video')); }, { once: true });
  });
}

/** Opens the clip in a <video> that is on the page, because Safari only draws videos that can be seen. */
export async function openClip(video, file) {
  if (video.src) URL.revokeObjectURL(video.src);
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const ready = once(video, 'loadeddata', 20000);
  video.src = URL.createObjectURL(file);
  video.load();
  // Safari shows no picture until the video has run for a moment.
  video.play().then(() => video.pause()).catch(() => {});
  await ready;
  if (!Number.isFinite(video.duration)) {
    // Some recordings do not say how long they are until you have looked at the end.
    video.currentTime = 1e6;
    await once(video, 'seeked', 8000).catch(() => {});
  }
  video.pause();
}

async function goTo(video, at) {
  const shown = new Promise((done) => { if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(done); });
  const there = once(video, 'seeked', 8000);
  video.currentTime = Math.max(0, Math.min(at, (video.duration || 1e6) - 0.05));
  await there;
  await Promise.race([shown, wait(250)]);
}

/** Three moments of one note side by side, as { blob, url }. Throws 'blank' when the browser gives no picture. */
export async function strip(video, note, next) {
  const { videoWidth: w, videoHeight: h } = video;
  const scale = Math.min(1, 720 / Math.max(w, h));
  const fw = Math.round(w * scale);
  const fh = Math.round(h * scale);
  const canvas = document.createElement('canvas');
  const gap = 12;
  canvas.width = fw * LOOK.length + gap * (LOOK.length - 1);
  canvas.height = fh;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const [i, after] of LOOK.entries()) {
    // Never later than just before the next note.
    await goTo(video, Math.min(note.at + after, (next?.at ?? Infinity) - 0.05));
    ctx.drawImage(video, i * (fw + gap), 0, fw, fh);
  }
  if (blank(canvas)) throw new Error('blank');
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.86));
  return { blob, url: URL.createObjectURL(blob) };
}

function blank(canvas) {
  const small = document.createElement('canvas');
  small.width = small.height = 24;
  const ctx = small.getContext('2d');
  ctx.drawImage(canvas, 0, 0, canvas.width / 3.2, canvas.height, 0, 0, 24, 24);
  const { data } = ctx.getImageData(0, 0, 24, 24);
  let low = 255;
  let high = 0;
  for (let i = 0; i < data.length; i += 4) { low = Math.min(low, data[i + 1]); high = Math.max(high, data[i + 1]); }
  return high - low < 6;
}

/** Up to `most` notes, spread over the whole clip. Without notes, moments at even distances. */
export function pick(notes, most, duration) {
  if (notes.length < 3) {
    const step = duration / (most + 1);
    return Array.from({ length: most }, (_, i) => ({ at: (i + 1) * step, name: null }));
  }
  if (notes.length <= most) return notes;
  return Array.from({ length: most }, (_, i) => notes[Math.round((i * (notes.length - 1)) / (most - 1))]);
}
