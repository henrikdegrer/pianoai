# The piano parts

The piano for the shared app, as patches for the repository of that app. The app has all of them, so its own repository is the newer copy of everything they changed.

| Patch | What it brings | In MusicAI since |
| --- | --- | --- |
| `shared-app.patch`, `two-songs.patch` | The whole piano, and two Swedish Christmas songs for both instruments | 0.5.0 |
| `staffan.patch` | Staffan var en stalledräng | 0.5.1 |
| `easy-tunes.patch` | Eleven easy tunes for the first steps | 0.10.0 |
| `song-order.patch` | A better order of songs in steps 2, 4 and 5 | 0.11.1, its last commit 0.12.0 |
| `quick-questions.patch` | Two or three quick questions at the start of a session | 0.12.0 |
| `classical-and-folk.patch` | Classical tunes, hymns and folk songs in place of the carols from step 8 on | 0.14.0 |

`src/piano/` and `src/demo/` are the older copy of the parts with a small page to try them.

## Take it into the shared app

The change list was made on `guardian` at `23a15ad` (MusicAI 0.4.1). From the root of that repository:

```
git am …/pianoai/app/shared-app.patch      # or: git apply --3way …
git am …/pianoai/app/two-songs.patch       # after it, now or later
cd app && npm install                      # abcjs is new: it draws the notes
```

| Commit | What it does |
| --- | --- |
| The piano on the stand, and piano sheets | `src/piano/` replaces the music of the old mockup. 67 songs with notes for both hands, five levels, fingers, and recordings of a piano. "Fix bar 5" on pause. The size buttons work with staves and chords. The page for adding a song asks "Guitar" or "Piano" and reads both hands of a sheet |
| Piano lessons, and the switch between the instruments | A road of 21 steps, 155 sessions of 15 minutes, on the engine of the guitar lessons. The switch, and a road, progress, kept session, songs and settings for each instrument |
| Two Swedish Christmas songs, for guitar and piano (`two-songs.patch`) | Nu tändas tusen juleljus and Hej tomtegubbar, in the song files of both instruments |

After the patches three small things went over by hand, because `part4.ts` was being changed at the same time:

- In the step `christmas-set` Nu tändas takes the place of I Saw Three Ships, on the evening whose card is "When others sing along".
- In its first card, "Choose your four", Nu tändas is named instead of O Christmas Tree.
- `factsOf` in `stand.ts` shows the Swedish name of a song only when it is another one. Before, "About" said it twice.

MusicAI 0.5.0 (`46edb43`) has all of this. `staffan.patch` is made on top of it: Staffan var en stalledräng, for guitar and piano, and a calmer tempo for Nu tändas. **MusicAI 0.5.1 (`28b0749`) has that too, so the app's own repository is the newer copy from here on.**

If a patch stops at `library.json`, because a guitar song has changed in the meantime:

```
git am --abort
git am --exclude=app/src/data/library.json --exclude='docs/mockup/*.html' …/pianoai/app/two-songs.patch      # or staffan.patch
python3 tools/melodies/build.py            # makes library.json and the song blocks in docs/mockup
git commit -a --amend --no-edit
```

### What must not change

The teaching depends on it: colour always means a hand, and amber only "start" and "now". At least two whole rows of notes, and never part of one. The notes do not move when the music starts. Only the hand that the iPad plays lights up. The app never says that it heard anything.

### What a guitar player notices

The teaching is the same: 810 made-up players walked 129,600 sessions in 0.4.1 and in this version, block by block, without one difference. On the screen, compared picture by picture:

- The switch "Guitar | Piano" in the bar on top, and the same choice for a photographed sheet.
- The numbers of the count-in no longer lie on a single row of music. On a low page (892 and 844) such a row stands a little higher.
- At 844 the yes and no buttons are 74 px high instead of 84. Before, the lowest of four questions touched "Done".
- "Today so far" in place of "Last time" for a number that was counted a few minutes ago.
- The settings say "for the guitar and the piano". The number is still 0.4.1, in `app/package.json`: please raise it when you publish.
- For both instruments the music waits until the clock of the speaker moves, and gets a new one when it stands still, as it can after a phone call. That takes about 20 ms after a tap on Play.

### What was tested, and what was not

All tests of the app pass, and five are new: `piano`, `piano-shell`, `piano-tools` and `piano-days` in `tools/tests/app/`, and `tools/tests/piano-road.mjs` for the words and numbers of the road. `tools/tests/lessons.mjs` lets made-up players walk both roads from the first evening to the last. Ten reviewers went through the lessons in two rounds, and what they found is repaired.

**On the real iPad:** the player has opened the piano lessons there and played the first evening at a real piano. It worked and fitted into 15 minutes.

**Not tested:** everything after the first evening on a real iPad. I used only Chromium, in the size of the 13-inch iPad in landscape (1376 × 1032, 892 and 844). Sheets were read from clean pages and photos made by a program, not from handwriting or bad photos. Whether 15 minutes are enough for the later sessions is a guess: only playing will tell.

### Ideas for the guitar

These are at the piano only, because the guitar has its own tests for the other way:

- The first try of the day is the exercise of the last session, not the next one that was never played.
- The large button keeps its meaning while a page stands. On the guitar it changes to "Next" in the moment the time runs out, maybe under the finger.
- A few bars that have grown to more bars go on there the next evening. On the guitar they begin with two bars every time.
- In the minute of changes the way on is the large button as soon as the time is up.

## Eleven easy tunes, on top of 0.9.0

The player wanted other songs, and more that they can play: "easy known tunes, for the very first steps, with one hand that stays in one place, for example Gubben Noak". `easy-tunes.patch` was made on `e585323` (0.9.0) and has four commits:

```
git am …/pianoai/app/easy-tunes.patch
```

| Commit | What it does |
| --- | --- |
| Eleven easy known tunes, for guitar and piano | Gubben Noak, Largo from the New World, Mary Had a Little Lamb, Imse vimse spindel, Big Ben, Vi äro musikanter, Små grodorna, Can-can, Morning Mood, Old MacDonald Had a Farm, Spring. Notes by script from compared sources, named at the top of `tools/melodies/songs.txt` |
| The easy known tunes in the piano lessons, and two cards | Seven of them have evenings in steps 1 to 7. New cards: "Signs for silence" and "Sharp, flat and natural" |
| Repairs to the easy tunes and their lessons, after two reviews | Among them: five minutes repeat the song of last time, and after a "Not yet" the song of the questions comes again (piano only) |
| Chord songs write their black keys as the chord has them | A♭ in Fm and E♭ in F7, not G♯ and D♯, in four chord songs of the piano |

**What the player gets.** 6 tunes can be played after step 1 (before: 2), 19 after step 5 (before: 8). The first evening is Gubben Noak and Ode to Joy. Jingle Bells is played on 14 of the first 30 evenings and no longer on 21.

**The guitar** has the eleven tunes in its song list. Its lessons are the same: 60 made-up players walked 9,600 evenings in 0.9.0 and in this version without one difference.

**Good to know when you change something.** Cards, common mistakes and exercises are stored by their place in the step. `tools/tests/places.json` holds the places, and `lessons.mjs` fails when an old one moves: new ones go to the end of a list. A song that needs a card waits for it with `after`. In `tools/songs/piano.mjs`, `under` names the bars in which the left hand has its low note until its thumb takes over the tune.

**For a player who comes from 0.9.0** nothing is lost or comes twice (480 updates tried). Whoever is past step 3 or step 11 finds the new card there behind "Read" on the Road.

**MusicAI 0.10.0 (`bc383a3`) has all of this**, with repairs of its own: after a "Not yet" the songs take turns, five minutes repeat the song that really came last, Morning Mood has Grieg's minor chord in bar 3, and Vi äro musikanter and Små grodorna have a second source each. `tools/songs/piano.mjs` here writes the same song file as that version.

**Not tested:** nobody has heard the tunes or played them. Whether one evening is enough for a tune with both hands is a guess.

## A better order of songs in steps 2, 4 and 5, on top of 0.10.0

Two things were too much for this player: five new pieces for both hands on five evenings in step 4, and Jingle Bells on 14 of the first 30 evenings, also in the second half of January. `song-order.patch` was made on `bc383a3` (0.10.0) and has three commits. **MusicAI 0.11.1 (`cda1df0`) has the first two**, with changes of its own: a song that was passed over is remembered in a new field `passed`, so it does not come again the next evening after a "Not yet". The third one came later, after the check of this order together with the quick questions. It is now the first commit of `quick-questions.patch`, so this file is only needed on 0.10.0:

```
git am …/pianoai/app/song-order.patch
```

| Commit | What it does |
| --- | --- |
| Gubben Noak opens step 2 of the piano, and every new piece for both hands gets two evenings | Other songs, cards and exercises in `part1.ts`; `order` on a step; tests for the evenings; the new test `piano-words.mjs` |
| A song that was passed over is not the song of last time | The two points you asked for: "Skip" on a song, and the order of the songs in a backup |
| Every song of the first five piano steps has its turn before the step is over | A correction of the first commit: whoever reached the goal of the exercise early was asked "Good enough to go on?" before the last evening of step 5, and never got Let It Be |

**What the player gets.** Step 2 begins with the whole of Gubben Noak and ends with it, then with a left hand from the app. Step 4: Mary Had a Little Lamb, When the Saints up to bar 12, Gubben Noak, the first line of Ode to Joy. Step 5: the whole of When the Saints, Ode to Joy, Gubben Noak, Vi äro musikanter, and the left hand of Let It Be. In both steps a new piece for both hands has two evenings in a row, so step 5 has nine evenings and not eight. Jingle Bells is left on 5 of the first 30 evenings, none after the seventh.

**The guitar** is the same: 40 made-up players walked 6,400 evenings without one difference.

**Good to know when you change something**

- In steps 1 to 5 of the piano "Good enough to go on?" waits until every song of the step had its turn (`allPlayed` in `plan.ts`), or until the step has taken as long as usual. A new song there needs an evening of its own.
- `order` on a step gives its exercises another order than the list has. Their results stay with their place.
- `places.json` now also holds the song, its level and the bars of an exercise. An exercise can keep its name and get another tune, and then the speeds of the old tune would count for the new one.
- `tools/tests/piano-words.mjs` quotes every sentence about notes, bars and fingers in steps 1 to 5 and holds it against the notes. When you change such a sentence, change the quote as well.
- Songs that have reached their last speed go on taking turns. One in which the app plays a hand comes last there, also after a "Not yet".

**It should be out before the player reaches step 4**, about the middle of January. If it comes later, delete once what is stored under `drill both-hands 1`, `drill both-hands 1 bars`, `drill two-whole-songs 0` and `drill two-whole-songs 0 bars`: these numbers are from Jingle Bells and would count for When the Saints.

**A session that is left in the middle while the update comes** goes on with another song in steps 2, 4 and 5, because it keeps the song by its place in the list. It does no harm before the fourth evening of a player.

**Tested** on 0.10.0 with this patch: types, the node tests and all 15 browser parts, among them the update from 0.10.0. Each repair was undone once in a copy, and a test failed every time.

**Not tested:** nobody has played these evenings. That two evenings are right for a new piece with both hands is what a reviewing teacher says, and a guess.

## Quick questions, on top of the new order

The player asked for "simple questions to make sure lessons are at right level" and chose small quizzes: the app shows a note, a rhythm or a chord, and the player taps the answer. They did not want "How was it today?" and not "What stopped you?". `quick-questions.patch` was made on `cda1df0` (0.11.1) and has two commits. **MusicAI 0.12.0 (`bbff0db`) has both**, with 17 small repairs after a review of its own, so this file is only needed on 0.11.1. The repairs that change a rule or a sentence stand in the list "Good to know" below:

```
git am …/pianoai/app/quick-questions.patch
```

| Commit | What it does |
| --- | --- |
| Every song of the first five piano steps has its turn before the step is over | The correction of the song order, described in the chapter above. 0.11.1 does not have it |
| Two or three quick questions at the start of a session, and what their answers change | This chapter |

**What the player gets.** In about every second session "Get ready" has two or three questions with one tap each, up to five for somebody who is ahead. No session gets longer, and its music stays. The answers do five things and nothing else:

1. A card about reading that the player knows already is left out, and the next one comes in its place.
2. A card whose questions were missed on two evenings in a row comes once more ("Worth a look").
3. The new line to read begins on a note that was missed, and gets jumps early after three clean lines.
4. The echo goes slower when its rhythm was not recognised.
5. "Place me again" and "I already play a little" ask about the ticks before they believe them.

They never finish, skip or open a step, lock a song or change a speed: a tap shows what somebody knows, not what the hands can do. No points, no count of mistakes.

**The guitar** has 22 questions of its own and gets 2 and 5. Its lessons are the same.

**Where it is**

| File | What |
| --- | --- |
| `lessons/things.ts` | The list of what can be asked, each with its card. A card is named by its title |
| `lessons/thingPages.ts` | What a page shows. The right answer comes from the app's own notes, songs and shapes |
| `lessons/quiz.ts` | When something is asked and what the answers say. It only reads; all numbers stand at its top |
| `lessons/views/Quiz.tsx`, `quiz.css`, `shell/Ticks.tsx` | The pages |
| `plan.ts`, `day.ts` | `cardsBehind`, `cardOwed`, `lineNth`, `answeredAll`, `followsFrom`; `asks` on `planSession` |

**What is stored:** one new field `quiz` in the progress, `Record<string, Score[]>`: 1 right, 0 missed, -1 a look ahead that was not known. No other field changes because of an answer, so an older version can read the file. (It writes it back without this field, and then the questions begin anew.)

**Good to know when you change something**

- When a card gets another title, change `card` in `things.ts` as well. A test says so.
- `tools/tests/questions.json` holds all questions with their right answers and words, compared by hand once. A new or changed question goes there too.
- `after` works on exercises and on lines to read now, as on songs: they wait until so many cards of their step were shown.
- At the piano a card that comes once more takes the minute of the mistake, never the place of the new card, because the card, the exercise and the song of an evening are written for each other. In this patch that held only for steps with an `after` (2 to 5, 11 and 12). Since 0.12.0 it holds for every piano step.
- Since 0.12.0 a card that was left out and is needed after all is announced ("“Signs for silence” is needed after all."), and the ticks that a question has taken away are named.
- `evening` on a card: it speaks of the song of that evening, and does not come before it when a card in front of it is left out. Only "Tap it before you play it" in step 4 has one.
- No question uses the word "staff": the card that explains it is one of those that can be left out. A test looks for it.
- `quiz.css` stands in the list `OWN` of `look.mjs`.

**Tested** on 0.11.1 with this patch: types, all node tests with the new `quiz.mjs`, and all 17 browser parts, among them the new part `quiz` and the update from 0.11.1. Six reviewers who had not built it (all of them Claude) looked for faults, the last two at the questions and the song order together. The guitar has the same evenings as in 0.10.0 when its questions are passed over (10,325 evenings of 84 made-up players).

**Not tested:** no real iPad, no Safari, no beginner. The numbers of questions, days and right answers are guesses that nobody has tried.

**Known and left:** after "Skip" on an exercise, five minutes on the next day can bring that exercise. It was so before, and it needs a new stored field.

## Classical tunes, hymns and folk songs from step 8 on, on top of 0.12.0

The player said yes to swapping the Christmas songs outside of winter, and chose "famous classical tunes and hymns and famous folk songs" for their place, not pop or rock. `classical-and-folk.patch` was made on `bbff0db` (0.12.0) and has five commits. **MusicAI 0.14.0 (`438f018`) has all five**, on top of 0.13.0 and with repairs after a review of its own, so this file is only needed on 0.12.0. The repairs stand at the end of this chapter:

```
git am …/pianoai/app/classical-and-folk.patch
```

| Commit | What it does |
| --- | --- |
| Classical tunes, hymns and folk songs take the place of the carols in piano steps 8 to 21 | The songs, the steps and everything that spoke of a carol: cards, exercises, checks, questions. Broken chords are one place of the hand on the keys below the notes |
| The winter step of the piano is ready for somebody who has not played its carols before | Slower first speeds, words that say where the hands go, fourteen evenings instead of ten, and a finished winter step rests until November |
| A session that was left in the middle keeps its song after an update | Both instruments: the name of the song is stored beside its place |
| The test of the way back waits until the page is drawn again | Only `tools/tests/app/shell.js`: one check looked 100 ms after the change and failed now and then on a busy computer |
| Room between the notes of a short song, and three small repairs on the pages of songs | Found when the new songs were opened from the song list. The strum of the guitar (see below) and the line at the end of a row of notes were wrong in older songs as well |

**What the player gets.** From step 8 on a carol came on 52 of 98 evenings, also in spring and summer. Now there is none, except in the winter step, "Four carols in a row". All 33 stay in the song list, and Jingle Bells stays in steps 1 and 2, which this player plays in winter. Fourteen tunes are new or longer:

| Tune | Steps |
| --- | --- |
| Blott en dag | 8, 9, 13, 19 (exercise) |
| My Bonnie | 10, 17 |
| Brahms' Lullaby | 10, 12, 13, 14, 17, 19 |
| Can-can, both halves | 7 (bars 9 to 16, as before), 11 |
| In the Hall of the Mountain King | 11, 18 |
| Pachelbel's Canon | 11, 14, 21 |
| Tryggare kan ingen vara, Morning Has Broken | 12 |
| Den blomstertid nu kommer | 15 |
| Vintern rasat | 16, 19 |
| La donna è mobile | 16 |
| O store Gud | 17, 19 |
| Greensleeves | 18, 21 |
| Vårvindar friska | 18 |

Drunken Sailor, Spring and Für Elise were in the app already and have a place on the road now.

**The guitar** gets the same fourteen in its song list, with tab, chords and a strum. Its lessons are the same. One thing in its song list was wrong before and is right now: at the strum "On 1 and 2" a bar in three with two chords showed the second chord and never strummed it, in 25 bars of eight songs, Happy Birthday among them. Such a bar has a strum on 3 as well.

**It had to be out before the player reaches step 9**, about the middle of March, and it was on 28 December. From there on most steps have an exercise with another tune in the old place, and a speed that was reached there before would count for the new tune.

**Good to know when you change something**

- A tune with `view: 'chords'` in a step is a page of chords, also when the app knows the tune.
- Some bars of a song are a page of their own (`excerpt` in `lessons/piano/songs.ts`). A part that begins later than bar 1 gets its last bar filled with a rest, and the page counts its bars from 1. So the last page of an evening says "8 bars of it" and not "Bars 9 to 16".
- The words beside a song never say "you know this" when somebody who goes on early has not had it. `lessons.mjs` plays such a player through all steps.
- When a step from 8 on changes, `node tools/tests/lessons.mjs --evenings` writes `tools/tests/evenings.json` anew: the card, the exercise, the song and the speed of every evening. Read what is different in it before you keep it.
- `tools/tests/tunes.mjs` holds the tab of the guitar and the notes of the piano against each other. A wrong note is named with its bar.
- `piano-road.mjs` has a table `WAITS`: which song waits for which card. No carol gets into steps 3 to 21 outside winter.
- `evening` on a card: "Tap it before you play it" in step 4 has one, and now "Leave a finger out too" in step 12.
- `tools/tests/piano-words-spring.mjs` quotes every sentence about notes, bars and fingers in steps 7 to 21 and holds it against the notes, as `piano-words.mjs` does for steps 1 to 5.
- `tools/tests/hands.mjs` holds the sentences about where a hand lies against the keys that the screen shows. A broken chord is one place, from its first key on (`lies` on a sound).
- `CROSSED` in `shell/pianoSongs.ts` has the tunes that need a finger over the thumb.
- A song or a part of five to eight bars gets two bars in a row and not four when its notes press each other (`fitNotes` and `fitWhole` in `stand/fit.ts`). Parts of three and four bars keep one row, also when it is tight, because two rows would make them a third smaller.
- No song of the road shows a tie, because no card explains that sign. In a short last bar a chord ends with the tune instead (`hasSign` in `piano/music/arrange.ts`). `piano-road.mjs` holds it.
- On the player's own sheets the left hand now plays its chord in a bar in which only the tune rests. Before, the easier levels had an empty bar there.
- The line under a title in `tools/melodies/songs.txt` can have another name in “ ”. The search finds it at both instruments, so "Day by Day" finds Blott en dag.
- The builder of `piano/data/songs.json` is in `tools/songs`, since MusicAI 0.15.0 in the shared repository. It reads a third of a beat (`1/3`), `~` for a space between two words on one note, and `flat` for a note that is written with a flat.

**Rights.** Every composer and every writer of printed words died before 1956, and every tune was printed before 1931. Morning Has Broken has no words, because those of 1931 are not free. The sources stand in the head of `tools/melodies/songs.txt`.

**Five more tunes are checked and not used:** Visa från Utanmyra, Swan Lake, Bridal Chorus, Abide with Me and Glory Hallelujah, in `tools/songs/spares.json` with their sources. Swan Lake is in MusicAI since 0.15.0. Visa från Utanmyra differs from source to source, so somebody who knows it has to choose between its two forms.

**Tested** on 0.12.0 with this patch: types and the nine tests without a browser on each of the five commits, and all 17 browser parts on the last one, among them the update from the live 0.12.0. The notes of all fourteen tunes were compared by program with two sources or more. Six reviewers who had not built it (all of them Claude) looked for faults, and two more tried to refute what the last two had found. They played 566 made-up roads with about 85,000 sessions, let the new version read about 23,000 sessions that 0.12.0 had stored, and opened the fourteen tunes from the song list at both instruments, in every view and on every level. The guitar has the same evenings as before (21,274 compared). What they found is repaired, except for the points at the end.

**Not tested:** nobody has played or heard these tunes with these fingers, not on a piano and not on a guitar. No real iPad, no Safari, no beginner. That most people in Sweden know all of them is a guess.

**Known and left**

- A winter step that was begun is finished also when its time is over, so its carols can go on into January. Whoever gets there in the last days before 6 January still begins it, and then nearly all of its evenings come after the winter. Both were so before. This player should get there at the beginning of November. If the step is to begin only while two weeks of its time are left, the rule belongs in `road()` in `plan.ts`, so that Today, the Road and the skips agree. It would hold for the guitar as well.
- With whole chords Brahms' Lullaby (steps 13 and 14) has finger numbers of 19 px before the music at 1376 by 844, and O store Gud (step 19) 19.8. While the music plays they have at least 20 px in landscape.
- A wrong finger number is noticed only where a sentence or the place of a hand speaks of it: of 24 that were planted in the new songs the tests found 13. The numbers stand in `tools/songs/piano.mjs` and nowhere else, so look at the keys when you change one.
- Upright, In the Hall of the Mountain King, Spring and Für Elise can still have notes that stand close together. A repeated part of four bars can have them in landscape as well, for example bars 1 to 4 of In the Hall of the Mountain King in step 18, at 1376 by 844.

**What MusicAI 0.14.0 does in another way than this patch**

- O store Gud goes to F on beat 3 of bars 9 and 13, as in the English hymnal that is one of its sources. The Swedish songbook the tune comes from stays on C there and has Am the second time. The three notes before bar 1 are joined as one and two, not as two and one.
- Step 11 plays the whole Can-can. The first half of the Ode to Joy (step 8) and Drunken Sailor (step 12) offer bars 5 to 8 first. The exercise "Chords in three" (step 10) has four bars.
- A sheet for two hands keeps its last chord when the right hand rests there.
- A winter step that was begun and then left out is asked for again only in winter. After the last step the short sessions take turns among its exercises.
- The words beside eight songs are clearer, and the strum "On 1 and 2" says that a second chord gets a strum too.

The song tools and `src/piano/` in this folder have the changes to the songs.

## The lessons

How the piano is taught, and which teachers and studies that comes from: `../docs/TEACHING.md`.

| Where | What |
| --- | --- |
| `lessons/piano/road.ts`, `part1.ts` … `part4.ts` | The steps, in the form of `lessons/types.ts` |
| `lessons/piano/songs.ts` | The piano songs in the form the planner knows (`asSong`; the real song goes along as `song.piano`), and a song the way one step plays it (`pianoEntry`) |
| `lessons/piano/Pictures.tsx`, `art/piano-*.svg` | Keys with fingers, written notes, both hands, the pedal, the chords of a song, and 24 drawings (made by `tools/lessons/art.mjs`) |
| `lessons/piano/Copy.tsx`, `Read.tsx`, `Find.tsx`, `Echo.tsx` | The four exercises the guitar does not have: copy by ear, a new line to read, find a written note, echo a rhythm |
| `lib/instrument.ts` | Which instrument is on the stand. What the piano stores has the names of the guitar with `.piano` behind them |

What is new in the form of a step: `rhythms` (one is echoed at the start of every session), `reads` (a new line in every session), `turn` (after how many sessions the exercise changes), `hand` (the player's hand, the app plays the other one), and in `changes` the `hand` and the number of `notes`. The guitar uses none of them.

A session at the piano has no room for a second song, so all songs of a step take turns, in the order they are written. **Card, exercise and song of one evening are about the same bars.** Who changes the order of one of them has to look at the other two: `node tools/tests/piano-road.mjs` checks the words and numbers, but not that.

## Reading a sheet

`PIANO_INSTRUCTIONS`, `PianoSheet` and `pianoSheetToSong` are in `src/piano/sheet.ts`. A song from a sheet has its own left hand (`song.left`) and opens on level 5, "As printed"; levels 1 to 4 are easier versions of it. `toPianoSong` checks a song from storage. How well the reading works, and how to test it again: `../tools/sheets/README.md`.

## The parts on the stand

| From `src/piano/stand.ts` and beside it | |
| --- | --- |
| `standPiece(song)` | A song as a piece: bars, chords, levels with a name and a line of text, sounds |
| `opening(song)`, `factsOf(song)` | The level and the tempo it opens with, and what there is to know about it in one line |
| `song.stage`, `song.swedish`, `song.learn` | Where it belongs on the road (1 to 5), its Swedish name, and the tempo to begin with |
| `rowOf`, `drawStaff` | The text of a row for abcjs, and the drawn row |
| `chordKeys(piece, bar, i)`, `deepFinger(key)` | The keys of a chord for either hand, and the finger for the deep note |
| `canFix`, `FixStand` | "Fix a bar" in the look of the stand (`stand.css`) |
| `Keyboard` | The drawn keyboard with lit keys and fingers |

## Songs

**Change the piano's songs in the shared repository.** Since MusicAI 0.15.0 the song tool lives there, in `tools/songs/`. The copy here makes the 94 songs of 0.14.0 for the test page in this folder, and lacks the twelve that came after them.

`node tools/songs/build.mjs` makes `src/piano/data/songs.json` from the guitar app's `tools/melodies/songs.txt` and from `tools/songs/piano.mjs`. Run it after a change to either; here it needs the path to `songs.txt`. A new tune gets a key and fingers by itself. The file belongs into `src/piano/data/` of the shared app.

The song tools here write the same song file as MusicAI 0.14.0 has, and `src/piano/data/songs.json` is that file. `npm test` holds every song on every level against a few rules: the bars add up, the right hand stays above the left one, every note of the tune has a finger, and what is written is as long as what sounds.

## The test page in this folder

```
npm install
npm run dev        # the test page with the plain player
npm test           # songs, clock, rules, the stand
npm run build      # the test page in dist/, for the browser checks in ../tools/tests
npm run page       # the same in dist-page/, ready for a private Claude page
```

It needs iPadOS 18.4 or later. Before that the screen can go dark in an app on the Home Screen, and the lights run ahead of wireless headphones. The plain player (`./piano/player`) is only for this page and not in the shared app.
