# The piano parts

Everything for the piano that the shared app needs, without a frame around it. `src/piano/` is the part to copy. `src/demo/` is a small page to try it.

```
npm install
npm run dev        # the test page
npm test           # songs, clock, rules
npm run build      # the test page in dist/, for the browser checks in ../tools/tests
npm run page       # the same in dist-page/, ready for a private Claude page
```

## Take them in

1. Copy `src/piano/` to `app/src/piano/`.
2. Add `abcjs` (^6.7.3) to the dependencies. It draws the notes.
3. Change `src/piano/host.ts`, and only that file: let it hand on `audio()` and `useScreenOn()` from the app, so that both instruments share one way to the speaker.
4. Load it when it is needed, because abcjs is large: `const Piano = lazy(() => import('./piano/...'))`.
5. Show the credit for the piano sound: *Salamander Grand Piano by Alexander Holm, CC BY 3.0, shortened*. The licence of the typeface for the words is in `src/piano/fonts/OFL.txt`.

The content policy of the guitar app is enough. The test page is built with the same one.

## Use them

The quick way is the whole player in a plain layout:

```tsx
import { PianoPlayer, pianoSongs } from './piano';

<PianoPlayer
  song={song}
  settings={kept}              // level, tempo, words, and which hands the player plays
  onSettings={keep}            // called after every change
  onPlayed={(settings) => …}   // the whole song, with at least one hand by the player
  back={<button className="piano-round" …>Songs</button>}
  actions={…}                  // one more button at the end of the top line
/>
```

It fills the height of what is around it, so give that a height. It is made for the full width of the iPad in landscape (1376 pixels) and works from about 1150.

For a layout of your own, take the logic and the pieces. `PianoPlayer.tsx` is an example of 100 lines:

```tsx
const player = usePianoPlayer(song, { settings, onSettings, onPlayed });   // a new song needs a new key

<section className="piano">                                                {/* the colours and sizes hang on this */}
  <Score ref={player.score} arrangement={player.arrangement} label={song.title} words={player.words}
    onBar={player.pickBar} chosen={player.chosen} here={player.here} picking={player.picking} opensAt={player.opensAt} />
  <button className="piano-go" onClick={player.press}>{player.state === 'still' ? 'Play' : 'Stop'}</button>
</section>
```

| | |
| --- | --- |
| `usePianoPlayer` | What is chosen, what sounds, and what every button does. Tempo and hands can change while it plays; the pedal presses `press` |
| `Score` | The notes, as large as their frame allows. With more room they grow, so a layout may hide its buttons while the music plays, if the notes are then drawn before the count and not after it |
| `ChordChart`, `ChordKeys` | The chords of a song without a tune, and their keys |
| `StartKeys` | Where the hands start |
| `Count` | The count, with a mark where the music begins |
| `FixBar` | Fixes one bar. Show it while `player.fixing` is not null |
| `Keyboard` | The drawn keyboard, with lit keys and fingers |
| `pianoSongs`, `pianoSong(id)` | 67 songs. The ids are the same as in the guitar's `library.json`, so a song can have both. `isChart(song)` tells the ones with chords only, `song.stage` where it belongs on the path (1 to 5), `song.swedish` its Swedish name |
| `loadPiano()` | Fetches the sound early, so that the first Play starts at once |

## Look

The parts take their colours from the app, under the names of the guitar app (`--bg --text --muted --line-strong --blue --orange`) or of the layout drafts (`--bg --ink --muted --line2 --right --left`), and `color-scheme` and the typeface. Everything else is in `piano.css`, with class names that begin with `piano-` or `p-`. An app that leaves room for the home indicator itself sets `--piano-bottom: 0px`. The styles are plain on purpose until a look is chosen.

What must not change, because the teaching depends on it: colour always means a hand; at least two whole lines of notes and never part of one; the notes do not move when the music starts; only the hand that the iPad plays lights up; the main button stands in the middle at the bottom.

## Songs

`node ../tools/songs/build.mjs <songs.txt>` makes `src/piano/data/songs.json` from the guitar app's `tools/melodies/songs.txt` and `../tools/songs/piano.mjs`. Run it after a change to either. A new tune gets a key and fingers by itself.
