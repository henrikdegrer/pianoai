# PianoAI

A web app that helps one adult beginner learn the acoustic piano. It is made for one device: the iPad Pro 13" with M4, in landscape on the music stand.

**Read**

- [The plan](docs/PLAN.md)
- [How the teaching works, and where it comes from](docs/TEACHING.md)

**Try**

- `docs/mockup/`: the clickable mockup. The whole first session works, and 67 songs. [Who made the sound, the notes and the typeface](docs/mockup/licences/README.md)
- `docs/listen/`: can the iPad hear the piano?
- `docs/video/`: can Claude see the technique in a short video? This one needs a private Claude page.

**Check**

| Command | What it checks |
| --- | --- |
| `node tools/mockup/click-through.cjs` | Every screen and the whole first session, in a browser |
| `node tools/mockup/check-songs.mjs` | Every song on every level: note lengths, hands, chords |
| `node tools/listening/check.mjs` | The note detector, on recordings of two pianos |
| `node tools/listening/browser.cjs` | The listening test page, with recordings in place of a microphone |
| `node tools/video/check.cjs` | The video test page, on a clip made for it |

`tools/songs/new-songs.txt` holds the new songs in the guitar app's format, with their sources, ready for both apps. `tools/songs/from-guitar.mjs` turns them and the songs of the guitar app GuitAIr into piano songs. `tools/publish/` packs the three pages for private Claude pages.
