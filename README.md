# PianoAI

A web app that helps one adult beginner learn the acoustic piano. It is made for one device: the iPad Pro 13" with M4, in landscape on the music stand.

**Read**

- [The plan](docs/PLAN.md)
- [How the teaching works, and where it comes from](docs/TEACHING.md)

**Build**

- `app/`: the piano parts of the real app, in React and TypeScript: songs, sound, written notes, the player and "Fix a bar". The iPad app with the guitar takes them in. [How to take them in](app/README.md)

**Try**

- `docs/mockup/`: the clickable mockup. The whole first session works, and 67 songs. [Who made the sound, the notes and the typeface](docs/mockup/licences/README.md)
- `docs/listen/`: can the iPad hear the piano?
- `docs/video/`: can Claude see the technique in a short video? This one needs a private Claude page.

**Check**

| Command | What it checks |
| --- | --- |
| `cd app && npm test` | Every song on every level, the clock, and the rules for fixing a bar |
| `node tools/tests/piano.cjs` | The player in a browser, used the way a player does. Needs `npm run build` in `app` first |
| `node tools/tests/piano-fit.cjs` | The written notes of every tune on every level, at the sizes of the iPad |
| `node tools/mockup/click-through.cjs` | Every screen and the whole first session, in a browser |
| `node tools/mockup/check-songs.mjs` | Every song on every level: note lengths, hands, chords |
| `node tools/listening/check.mjs` | The note detector, on recordings of two pianos |
| `node tools/listening/browser.cjs` | The listening test page, with recordings in place of a microphone |
| `node tools/video/check.cjs` | The video test page, on a clip made for it |

`node tools/songs/build.mjs <guitar app>/tools/melodies/songs.txt` makes the songs of the app: the tunes come from the guitar app's file, and `tools/songs/piano.mjs` adds fingers, easier chords and Swedish names. `tools/publish/` packs the pages for private Claude pages.
