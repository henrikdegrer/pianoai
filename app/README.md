# The piano parts

Everything for the piano that the shared app needs, without a frame around it. `src/piano/` is the part to copy. `src/demo/` is a small page to try it.

```
npm install
npm run dev        # the test page
npm test           # songs, clock, rules, the stand
npm run build      # the test page in dist/, for the browser checks in ../tools/tests
npm run page       # the same in dist-page/, ready for a private Claude page
```

Needs iPadOS 18.4 or later. Before that the screen can go dark in an app on the Home Screen, and the lights run ahead of wireless headphones.

## Take them into the shared app

The shared app has a music stand of its own (layout A), which already shows and plays piano pieces. These steps put the right music under it. They were tried on `guardian` at `dd83e1d`.

1. Copy `src/piano/` to `app/src/piano/`, and `../tools/songs/` to `tools/songs/`. The paths between them fit.
2. Replace `app/src/piano/host.ts` with these two lines, so that both instruments share one way to the speaker:

   ```ts
   export { wake as audio } from '../music/band';
   export { useScreenOn } from '../lib/awake';
   ```

3. `git apply …/pianoai/app/layout-a.patch`, from the root of the repository. The table below says what it changes. With `--3way` it also goes into files that have changed since.
4. `cd app && npm install abcjs@6.7.3`. It draws the notes, and is now part of the app. The page needs no `<script>` for it, and no `sound/` folder.
5. Delete `app/src/music/piano/`, the music of the old mockup.
6. Name the sound where the app names its sources: *Piano sound: [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), shortened*. The patch puts the full text (`NOTICE.txt`) into `third-party-licenses.txt`.

| The patch changes | |
| --- | --- |
| `music/piece.ts` | `pianoPieces` come from `piano/stand.ts`: 67 songs with the ids of the guitar's `library.json` (only `rf`, the riff in E, has no piano version), in keys that are easy at the piano, with fingers for every note |
| `music/Staves.tsx`, `stand/rows.tsx`, `stand/BigPage.tsx` | A row is drawn by `piano/staff.ts`. The words have a narrow typeface and the finger numbers stand closer, so the notes can be larger: the smallest page has a staff of 48 pixels in Safari instead of 31 |
| `music/band.ts` | The piano is played by `piano/voice.ts`: all recordings equally loud, repeated keys let go in time. For both instruments the music waits until the clock of the speaker moves, which it may not do after a phone call. The hand that the player plays does not light up. What the guitar plays is the same as before, sound by sound |
| `stand/SongStand.tsx` | A piano song opens on level 1 and in its learning tempo |
| `stand/Stage.tsx` | On pause "Fix bar 5" stands beside "Full screen", for a tune at the piano. It opens `FixStand` |
| `stand/fit.ts`, `stand/BigPage.tsx`, `stand/Stage.tsx`, `stand/size.ts`, `music/icons.tsx` | A wish of the user, for both instruments: two buttons, a small and a large note, beside "Full screen". Every tap on the small one shows more bars, with more rows or eight bars in a row, until the whole piece is in sight (all 68 guitar songs and all 67 piano songs). The large size stays the start. The choice is kept for each instrument |
| `package.json`, `vite.config.ts` | abcjs, the licences, and room for a larger file |

Still open in the app: `Band.play()` answers `false` when the piano could not be loaded, and nobody tells the player.

What must not change, because the teaching depends on it: colour always means a hand; at least two whole rows of notes and never part of one; the notes do not move when the music starts; only the hand that the iPad plays lights up.

| From `./piano/stand` and beside it | |
| --- | --- |
| `standPiece(song)` | A song as a piece: bars, chords, levels with a name and a line of text, sounds |
| `song.stage`, `song.swedish`, `song.learn` | Where it belongs on the path (1 to 5), its Swedish name, and the tempo to begin with |
| `rowOf`, `drawStaff` | The text of a row for abcjs, and the drawn row |
| `chordKeys(piece, bar, i)` | The keys of a chord for either hand |
| `canFix`, `FixStand` | "Fix a bar" in the look of the stand (`stand.css`) |
| `Keyboard`, `pressKey` | The drawn keyboard with lit keys and fingers, and the sound of one key |

## The player on the test page

The same music in a plain layout that needs no stand. An app without one can use it as it is, from `./piano/player`:

```tsx
<PianoPlayer
  song={song}                                         // read once, when it opens: a changed song needs another id
  settings={{ ...kept[song.id], smaller }}            // level, tempo, words, hands: for every song by itself
  onSettings={(settings) => keep(song.id, settings)}  // settings.smaller, the size of the notes, is for all songs
  onPlayed={(settings) => …}                          // the whole song, with at least one hand by the player
  back={<button className="piano-round" …>Songs</button>}
/>
```

It fills the height of what is around it, for the full width of the iPad in landscape (1376 pixels), and works from about 1150. `usePianoPlayer` is the same without a layout. The colours come from the app, under the names of the guitar app (`--bg --text --muted --line-strong --blue --orange`) or of the drafts (`--bg --ink --muted --line2 --right --left`). All class names begin with `piano-` or `p-`.

## Songs

`node tools/songs/build.mjs` makes `src/piano/data/songs.json` from the guitar app's `tools/melodies/songs.txt` and from `tools/songs/piano.mjs`. Run it after a change to either; here it needs the path to `songs.txt`. A new tune gets a key and fingers by itself.
