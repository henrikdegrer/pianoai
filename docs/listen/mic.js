// The microphone: opens it, measures how quiet the room is, and waits for the next sound.

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export class Mic {
  constructor() {
    this.audio = null;
    this.noise = 0.0005;
    this.loudest = 0;
  }

  get rate() { return this.audio.sampleRate; }

  async open() {
    this.audio = new (window.AudioContext || window.webkitAudioContext)();
    const resumed = this.audio.resume();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
    } catch (error) {
      this.audio.close().catch(() => {});
      throw error;
    }
    await resumed;
    this.analyser = this.audio.createAnalyser();
    this.analyser.fftSize = 32768;
    this.audio.createMediaStreamSource(this.stream).connect(this.analyser);
    this.buffer = new Float32Array(this.analyser.fftSize);
  }

  close() {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.audio?.close().catch(() => {});
    this.audio = null;
  }

  level() {
    this.analyser.getFloatTimeDomainData(this.buffer);
    let sum = 0;
    for (let i = this.buffer.length - 1024; i < this.buffer.length; i++) sum += this.buffer[i] * this.buffer[i];
    return Math.sqrt(sum / 1024);
  }

  async measureRoom() {
    await wait(800);
    const seen = [];
    for (let i = 0; i < 60; i++) { seen.push(this.level()); await wait(25); }
    seen.sort((a, b) => a - b);
    this.noise = Math.max(0.0002, seen[Math.floor(seen.length * 0.8)]);
  }

  /**
   * Waits for a new sound, lets it settle, and returns the sound just after the hammer hits.
   * cancelled() ends the wait and gives null. onLevel(0..100), onPaused() and onSilence() are for the screen.
   * settle: seconds to wait after the hammer. Chords need 0.43. A single note is clear after 0.2, and a
   * shorter wait hears more notes in a quick tune, because the ear is closed meanwhile.
   */
  async next({ cancelled, onLevel, onPaused, onSilence, settle = 0.43 }) {
    const recent = [];
    let quietSince = performance.now();
    for (;;) {
      if (cancelled() || !this.audio) return null;
      if (this.audio.state !== 'running') { onPaused?.(); await wait(200); continue; }
      const level = this.level();
      onLevel?.(Math.min(100, Math.max(0, (20 * Math.log10(level + 1e-6) + 70) * 1.6)));
      recent.push(level);
      if (recent.length > 16) recent.shift();
      if (level > Math.max(this.noise * 4, 0.0012) && level > 2 * Math.min(...recent)) {
        const at = this.audio.currentTime;
        while (this.audio.currentTime < at + settle) {
          await wait(10);
          if (cancelled() || !this.audio) return null;
        }
        this.analyser.getFloatTimeDomainData(this.buffer);
        for (const v of this.buffer) this.loudest = Math.max(this.loudest, Math.abs(v));
        return this.buffer.slice(this.buffer.length - 16384);
      }
      if (performance.now() - quietSince > 12000) { onSilence?.(); quietSince = Infinity; }
      await wait(15);
    }
  }
}
