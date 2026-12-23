// Small keyboards that belong to a song: where the hands start, and the keys of a chord.
import { Keyboard, type LitKey } from './Keyboard';
import { arrange } from './music/arrange';
import { whiteKeys } from './music/keys';
import type { Music } from './music/timing';
import { pressKey } from './sound';
import type { Level, PianoSong, Step } from './types';

const lightAll = (steps: Step[]) => new Map<number, LitKey>(steps.flatMap(({ hand, keys, fingers }) => keys.map((key, i) => [key, { hand, finger: fingers[i] }] as const)));

/** Where each hand starts, with its fingers. The keys are equally large for one hand and for two. */
export function StartKeys({ music: { notes } }: { music: Music }) {
  const lit = lightAll((['r', 'l'] as const).flatMap((hand) => notes.find(({ step }) => step.hand === hand)?.step ?? []));
  const keys = [...lit.keys()];
  const from = Math.min(...keys) < 60 ? 45 : 57;
  const to = Math.max(...keys) > 76 ? 84 : 79;
  return <div style={{ maxWidth: whiteKeys(from, to) * 40 }}><Keyboard from={from} to={to} tall={240} label="Where the hands start" lit={lit} /></div>;
}

/** The keys of one chord of a chart, all of them, whatever pattern the level plays it in. They sound when they are tapped. */
export function ChordKeys({ song, level, chord }: { song: PianoSong; level: Level; chord: { bar: number; at: number } }) {
  const { left, right } = arrange(song, Math.min(level, 3) as Level).bars[chord.bar];
  const lit = lightAll([...left, ...right].filter((step) => step.at === chord.at));
  return <Keyboard from={36} to={74} tall={340} label="The keys of the chord" lit={lit} onKey={(key) => void pressKey(key).catch(() => {})} />;
}
