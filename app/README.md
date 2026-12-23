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

1. Copy `src/piano/` to `app/src/piano/`, and `../tools/songs/` to `tools/songs/`. The paths between them fit.
2. `npm install abcjs`. It draws the notes.
3. Replace `src/piano/host.ts` with these two lines, so that both instruments share one way to the speaker. `audio()` in `src/lib/audio.ts` needs an `export` for it.

   ```ts
   export { audio } from '../lib/audio';
   export { useScreenOn } from '../lib/awake';
   ```

4. Load the player when it is needed, because abcjs makes it large (540 kB). `./piano` has only the songs, for the list.

   ```tsx
   const PianoPlayer = lazy(() => import('./piano/player').then((m) => ({ default: m.PianoPlayer })));
   ```

   If this is the first part of the app that is fetched later, `main.tsx` needs a line as well. After an update the service worker drops the old files, and without this line the piano would stay broken until the app is closed:

   ```ts
   window.addEventListener('vite:preloadError', (event) => { event.preventDefault(); window.location.reload(); });
   ```

5. Licences: add `src/piano/NOTICE.txt` to the text that `notices()` in `vite.config.ts` writes, and name the sound where the app names its sources: *Piano sound: Salamander Grand Piano by Alexander Holm, CC BY 3.0, shortened*.
6. If the frame of the app already leaves room for the home indicator, set `--piano-bottom: 0px`.

The content policy of the guitar app is enough. The test page is built with the same one.

## Use them

The quick way is the whole player in a plain layout:

```tsx
import { pianoSongs, type PlayerSettings } from './piano';

<Suspense fallback={null}>
  <PianoPlayer
    song={song}
    settings={kept[song.id]}     // level, tempo, words, and which hands the player plays; kept for every song by itself
    onSettings={keep}            // called after every change
    onPlayed={(settings) => …}   // the whole song, with at least one hand by the player
    back={<button className="piano-round" …>Songs</button>}
    actions={…}                  // one more short button at the end of the top line
  />
</Suspense>
```

It fills the height of what is around it, so give that a height. It is made for the full width of the iPad in landscape (1376 pixels) and works from about 1150.

For a layout of your own, take the logic and the pieces from `./piano/player`. `PianoPlayer.tsx` is an example of 100 lines:

```tsx
const player = usePianoPlayer(song, { settings, onSettings, onPlayed });   // a new song needs a new key

<section className="piano">                                                {/* the colours and sizes hang on this */}
  <Score ref={player.score} arrangement={player.arrangement} label={song.title} words={player.words}
    onBar={player.pickBar} chosen={player.chosen} here={player.here} picking={player.picking} opensAt={player.opensAt} />
  <button className="piano-go" onClick={player.press}>{player.state === 'still' ? 'Play' : 'Stop'}</button>
</section>
```

| From `./piano/player` | |
| --- | --- |
| `usePianoPlayer` | What is chosen, what sounds, and what every button does. Tempo and hands can change while it plays; the pedal presses `press` |
| `Score` | The notes, as large as their frame allows. With more room they grow, so a layout may hide its buttons while the music plays, if the notes are then drawn before the count and not after it |
| `ChordChart`, `ChordKeys` | The chords of a song without a tune, and their keys |
| `StartKeys` | Where the hands start |
| `Count` | The count, with a mark where the music begins |
| `FixBar` | Fixes one bar. Show it while `player.fixing` is not null |
| `Keyboard`, `pressKey` | The drawn keyboard, with lit keys and fingers, and the sound of one key |
| `loadPiano()` | Fetches the sound early, so that the first Play starts at once |

| From `./piano` | |
| --- | --- |
| `pianoSongs`, `pianoSong(id)` | 67 songs. The ids are the same as in the guitar's `library.json`, so a song can have both. Only `rf`, the riff in E, has no piano version |
| `isChart(song)` | It has chords only |
| `levelsOf(song)` | The five levels with their names |
| `song.stage`, `song.swedish` | Where it belongs on the path (1 to 5), and its Swedish name |

## Look

The parts take their colours from the app, under the names of the guitar app (`--bg --text --muted --line-strong --blue --orange`) or of the layout drafts (`--bg --ink --muted --line2 --right --left`), and `color-scheme` and the typeface. Everything else is in `piano.css`, with class names that begin with `piano-` or `p-`. An app that leaves room for the home indicator itself sets `--piano-bottom: 0px`. The styles are plain on purpose until a look is chosen.

What must not change, because the teaching depends on it: colour always means a hand; at least two whole lines of notes and never part of one; the notes do not move when the music starts; only the hand that the iPad plays lights up; the main button stands in the middle at the bottom.

## Songs

`node tools/songs/build.mjs` makes `src/piano/data/songs.json` from the guitar app's `tools/melodies/songs.txt` and from `tools/songs/piano.mjs`. Run it after a change to either; here it needs the path to `songs.txt`. A new tune gets a key and fingers by itself.
