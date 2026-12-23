# PianoAI, a piano app for adult beginners: plan

*Draft 3, for review. Logo ideas come with the mockup, with the letters AI in bold and in another colour, as in GuitAIr.*

**Player:** an adult near the start, who reads some notes.
**Piano:** acoustic upright, in tune.
**Practice:** 15 minutes, 4–5 times a week.
**Goal:** play Christmas and famous songs, with the melody in the right hand and chords in the left.
**Device:** iPad Pro 13" in landscape, installed to the Home Screen. It stands on the piano's music stand while playing.

## 1. The finish line

**Play ten songs, at least six of them carols, with both hands by Christmas 2027.**

That is about 50 hours of practice from January to November. It is a reasonable target for easy arrangements, but an estimate, not a promise. If a stage takes longer, the plan moves; there is no streak to lose.

## 2. Principles

1. **Songs first.** At least half of every session is a real song.
2. **Works without listening.** Every lesson makes sense with the microphone off.
3. **Hands separately, then together.** Joining the hands is usually the hardest part for adults, so every song has steps for it.
4. **Reading grows with the songs.** Each song adds a few notes. Letter names can be shown, but fade out so they don't become a crutch.
5. **One correction at a time.**

## 3. The path

| Stage | You learn | Songs | Rough time |
|---|---|---|---|
| 1. First tunes | Sitting, hand shape, finger numbers, five notes from middle C, single bass notes in the left hand | Ode to Joy, Jingle Bells (chorus), When the Saints | Jan–Feb |
| 2. Two hands | The chords C, F and G held in the left hand, moving the right hand, counting | Twinkle Twinkle, Oh! Susanna, Amazing Grace | Mar–Apr |
| 3. First carols | Thumb under, Am, Dm and G7, chord shapes that lie close together, 3/4 time | Silent Night, O Christmas Tree, Away in a Manger | May–Jul |
| 4. Fuller sound | Broken chords, the pedal, the keys of G and F | Joy to the World, Deck the Halls, Auld Lang Syne | Aug–Oct |
| 5. Christmas set | Keeping going after a mistake, playing by heart, playing for others | Your ten songs | Nov–Dec |

The progress bar has these five parts, with a "you are here" marker. It moves only when a skill or song is passed. You decide when a song is passed, with a short checklist to help.

## 4. Songs

Each song has five levels:

1. Right hand, main notes only
2. Right hand, the whole melody
3. Melody with single bass notes
4. Melody with held chords
5. Melody with broken chords and pedal

- **Built in:** traditional songs only, since the site is public. About 25 melodies with words and chords can be converted from the guitar app.
- **Still to be made for piano:** fingering, left-hand parts and suitable keys. This is the largest content job, and wrong fingering teaches bad habits. So we start with 6 songs done well.
- **The first 6 (my pick, easy to swap):** Ode to Joy, Jingle Bells (chorus), When the Saints, Twinkle Twinkle, Silent Night and Nu tändas tusen juleljus.
- **Swedish songs:** candidates are Nu tändas tusen juleljus, Nu är det jul igen, Hej tomtegubbar, Staffan var en stalledräng, Räven raskar över isen and Sankta Lucia, plus folk songs such as Vem kan segla förutan vind. They get Swedish words. Before one is built in, I check that both its melody and its words are free to publish, and which stage it suits. Any that are not free can be imported from your own sheet.
- **Songs under copyright:** import your own sheet with the camera, or from a PDF or photo. It stays on the iPad.

**Player:** as much music on screen as fits, with a small keyboard showing the next hand position. Count-in, slower tempo, loop, and hear or mute each hand separately, so the app can play the left hand while you play the right.

**On the music stand:** the iPad is close, so the music can be fairly dense, but both hands are busy. Play starts with a count-in and pages turn by themselves in time with the tempo. The few buttons used mid-song are large and at the bottom edge, within easy reach.

## 5. A 15-minute session

| Minutes | What |
|---|---|
| 2 | Warm-up, usually taken from today's song |
| 4 | One new thing, or the hard bars |
| 7 | Your song |
| 2 | Something you already play well |

There is also a 5-minute version, which counts.

## 6. Technique guides

Each guide has 3–5 drawn steps, right and wrong side by side, a self-check and a 2-minute exercise.

| Common mistake | Fix |
|---|---|
| Flat or collapsing fingers | Rounded hand, play on the fingertips, slow single notes |
| Tense shoulders and wrists | Bench height so the forearms are level; drop the arm and release |
| Always starting from bar 1 | Start at the hard bars and loop them |
| Too fast, then stopping | A tempo you can hold without a break, then a little faster |
| Looking down for every note | Find keys by the groups of black keys; feel for the next chord |
| New fingering every time | Fixed finger numbers from the first try |
| Left hand too loud | Play the chords quietly and lean into the melody |
| Pedal blur | Change the pedal just after each new chord |

## 7. Listening

The iPad only has its microphone. What each kind of feedback probably allows, before any test:

| Feedback | Expectation |
|---|---|
| Single notes, right hand | Realistic |
| Rhythm of single notes | Probably, to be measured |
| "Was that a C chord?" | Uncertain |
| Both hands together, with pedal | Unlikely to be reliable |

**Placement:** on the stand the microphone is very near the strings. That gives a strong signal, but loud playing may distort it and the wood may pass on vibration, so the test is done with the iPad there.

**The test:** a small page that asks you to play single notes, chords and a short two-hand passage, and shows how many it heard correctly. Proposed rule: only feedback that is right at least 95 times in 100 gets into the app, and you can always overrule it.

## 8. AI features, with your own Claude key

- **Import a song with the camera:** photograph the sheet music inside the app, one or several pages per song. A PDF or a saved photo works too. The app reads both staves (right and left hand) and any printed finger numbers.
  - You check the result before saving: the app plays it back and marks bars it is unsure of.
  - Expect more corrections than with guitar tab, because piano music has two staves and several notes at once. Simple, clearly printed sheets should work best; dense or handwritten ones may not. This is untested.
- **Photo check of the hands:** hand shape, wrist and bench height. The iPad has to come off the stand for this, or someone else takes the photo. A photo cannot show movement or tension, so it is a second opinion only.

The key is typed into Settings and stays on the iPad.

## 9. Screens

Today · Songs · Player · Path · Learn · Settings. The listening test and photo check open from Learn.

## 10. Build order

1. This plan
2. The listening test on your piano, and the clickable mockup with logos
3. First real version: 6 songs, the player, today's session, the path, 4 guides and song import with the camera or a PDF
4. More songs, the photo check, and any listening that passed the test

**Tech:** a web app (React, TypeScript) that works offline, hosted on GitHub Pages. It reuses the guitar app's import, storage and offline code, with storage names of its own because both apps share one web address. The piano sound is new.
