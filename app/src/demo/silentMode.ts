// Only for a page inside another page, such as a private Claude page: there the iPad does not listen when the page says
// that it plays music, and Silent Mode would mute the piano. While an ordinary sound plays, even a silent one, the iPad
// treats everything as music.

/** One second of silence, over and over. */
function silence(): HTMLAudioElement {
  const rate = 8000;
  const wav = new Uint8Array(44 + rate).fill(128);
  const head = new DataView(wav.buffer);
  const text = (at: number, letters: string) => [...letters].forEach((letter, i) => { wav[at + i] = letter.charCodeAt(0); });
  text(0, 'RIFF');
  head.setUint32(4, 36 + rate, true);
  text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); // plain sound
  head.setUint16(22, 1, true); // one channel
  head.setUint32(24, rate, true);
  head.setUint32(28, rate, true);
  head.setUint16(32, 1, true);
  head.setUint16(34, 8, true);
  text(36, 'data');
  head.setUint32(40, rate, true);
  const audio = new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })));
  audio.loop = true;
  return audio;
}

if (window !== window.top) {
  let audio: HTMLAudioElement | null = null;
  document.addEventListener('click', () => {
    audio ??= silence();
    if (audio.paused) void audio.play().catch(() => {});
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') audio?.pause();
  });
}
