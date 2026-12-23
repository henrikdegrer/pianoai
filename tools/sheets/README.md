# How well does Claude read a piano sheet?

Pages with known notes, to test the instructions in `app/src/piano/sheet.ts` again after a change, or with a newer model.

```
python3 -m venv venv && venv/bin/pip install lilypond pillow numpy
venv/bin/python make.py out            # engraves the pages and makes tilted, shaded photos of them
venv/bin/python check.py out answers.json
```

`make.py` puts a picture and a sound file of every page into `out`. Give each picture to Claude the way the app does: the instructions as the system prompt, the picture, and the form `PianoSheet` for the answer. Collect the answers as one JSON list. `check.py` compares every struck key, its moment and its length with the sound file.

| Page | What is hard about it |
| --- | --- |
| `carol` | A real hymn for four voices on two staves, with ties and words. Notes: public domain, from the Mutopia Project |
| `voice` | A staff for the voice above the two of the piano, two verses, Scandinavian chord names (B is B flat) |
| `dance` | D.C. al Fine, 8va, a grace note and a trill |
| `words` | Only words with chord names, H7 and a refrain that is not printed twice |
| `cut` | The right edge is missing in the photo: nothing may be made up |

All but the carol are invented, so nobody can know them by heart.

**The result of 23 December 2026:** twelve pages (these five, five simpler ones, and a minuet and a study from the Mutopia Project), about 1,650 notes. Every note that could be seen was right, with ties, finger numbers and words. The beats that were cut off were left out and marked. The twelve answers are in `app/tests/sheets/`. These were clean prints, some of them made to look like photos. Handwriting, bad light and curved pages were not tested.
