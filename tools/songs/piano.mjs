// What the piano needs to know about a song besides its tune. The tunes and most words stand in the guitar app's
// tools/melodies/songs.txt, so that a mistake is corrected in one place. build.mjs puts the two together.
//
//   move     semitones from the guitar file to the piano. Without it build.mjs looks for the easiest key.
//   chords   one entry per bar, in the piano's key, when the piano takes simpler ones than the guitar
//   bars     { bar: chords } in the guitar's key, where another chord fits the tune better
//   swap     { chord: chord } in the piano's key, for a chord the player has not learned
//   words    the same words with commas and full stops. They also tell where the tune breathes.
//   fingers  one sign for every note. A list with dots prints exactly these numbers. A list without dots gives
//            the finger of every note, and a number is printed where the hand moves.
//   left     which notes of the tune the left hand takes, counted from 1
//   quiet    bars where the left hand rests on every level
//   early    in three-time the second chord of a bar comes on the third beat, and in these bars on the second
//   tempo    the tempo it is sung at, if not the guitar's. learn: the tempo it opens with.
//   stage    how far along the lessons it belongs, from 1 to 5
//   swedish  its name in Swedish
//
// A song that is not here, or without fingers here, gets its fingers from the rules in app/src/piano/music/fingering.ts.

const A = '5 4 5 2 4 3 1 1 2 4 5';
const RR = '4 3 2 1 2 3 5 4';
const RR2 = '2 2 5 2 2 2 5 5 5 4 3 4 2 2 1';
const NJ = '5 5 5 5 2 1 2';
const HT = 'Hej tom- te- gub- bar, | slå i gla- sen och | låt oss lus- ti- ga | va- ra!';
const HT1 = '5 3 4 3 2 | 1 2 3 4 4 | 3 4 5 4 3 | 4 4';

export const PIANO = {
  jb: {
    by: 'James Pierpont, 1857', part: 'chorus', swedish: 'Bjällerklang', tempo: 88, stage: 1,
    chords: 'C | C | C | C | F | C | G7 | G7 | C | C | C | C | F | C | G7 | C',
    words: 'Jin- gle bells, | jin- gle bells, | jin- gle all the | way! | Oh, what fun it | is to ride in a | one- horse o- pen | sleigh, hey! | Jin- gle bells, | jin- gle bells, | jin- gle all the | way! | Oh, what fun it | is to ride in a | one- horse o- pen | sleigh!',
    fingers: '3 . . | . . . | . 5 1 . | . | 4 . . . | . . . . . | 3 . . . | . 5 | 3 . . | . . . | . 5 1 . | . | 4 . . . | . . . . . | 5 . . 2 | 1',
  },
  // The first pieces are counted aloud instead of sung.
  oj: {
    by: 'Ludwig van Beethoven, 1824', swedish: 'Ode till glädjen', tempo: 84, stage: 1, move: 0, left: [47],
    chords: 'C | G7 | C | G7 | C | G7 | C | G7 C | G7 C | G7 C | G7 C | C G7 | C | G7 | C | G7 C',
    words: '1 2 3 4 | 1 2 3 4 | 1 2 3 4 | 1~(2) and 3 | 1 2 3 4 | 1 2 3 4 | 1 2 3 4 | 1~(2) and 3 | 1 2 3 4 | 1 2 and 3 4 | 1 2 and 3 4 | 1 2 3 | 1 2 3 4 | 1 2 3 4 | 1 2 3 4 | 1~(2) and 3',
    fingers: '3 . . . | . . . . | 1 . . . | . . . | 3 . . . | . . . . | 1 . . . | . . . | 2 . . . | . . . . . | . . . . . | 1 . 1 | 3 . . . | . . . . | 1 . . . | . . .',
  },
  tw: {
    by: 'Traditional French', swedish: 'Blinka lilla stjärna', tempo: 92, stage: 2,
    chords: 'C | F C | F C | G7 C | C F | C G7 | C F | C G7 | C | F C | F C | G7 C',
    words: 'Twin- kle, twin- kle, | lit- tle star, | how I won- der | what you are. | Up a- bove the | world so high, | like a dia- mond | in the sky. | Twin- kle, twin- kle, | lit- tle star, | how I won- der | what you are.',
    fingers: '1 . 4 . | 5 . . | 4 . . . | . . . | 5 . . . | . . . | 5 . . . | . . . | 1 . 4 . | 5 . . | 4 . . . | . . .',
  },
  os: {
    stage: 2,
    chords: 'C | C | C | G7 | C | C | C G7 | C | F | F | C | G7 | C | C | C G7 | C',
    words: "Oh, I | come from Al- a- | bam- a with my | ban- jo on my | knee, I'm go- | ing to Lou- i- | si- an- a my | true love for to | see. | Oh! Su- | san- na, oh | don't you cry for | me, for I | come from Al- a- | bam- a with my | ban- jo on my | knee.",
    fingers: '1 . | 3 4 . . | . . 1 . | . . . . | 2 1 . | 3 4 . . | . . 1 . | . . . . | 1 | 3 . | 5 . . | 4 . 2 1 | 2 1 . | 3 4 . . | . . 1 . | . . . . | 1',
  },
  sn: {
    by: 'Franz Gruber, 1818', swedish: 'Stilla natt', stage: 3,
    chords: 'C | C | C | C | G7 | G7 | C | C | F | F | C | C | F | F | C | C | G7 | G7 | C | C | C | G7 | C | C',
    words: 'Si- _ lent | night, | ho- _ ly | night, | all is | calm, | all is | bright. | Round yon | vir- _ gin | moth- er and | child, | ho- ly | in- fant so | ten- der and | mild, | sleep in | heav- en- ly | peace, | _ | sleep _ in | heav- en- ly | peace.',
    fingers: '3 . . | 1 | 3 . . | 1 | 5 . | 3 | 4 . | 1 | 3 . | 5 . . | 2 . . | 1 | 3 . | 5 . . | 2 . . | 1 | 3 . | 5 . 1 | 2 | 4 | 5 3 1 | 5 . 2 | 1',
  },
  jw: {
    by: 'Lowell Mason, 1839', tempo: 72, stage: 4,
    chords: 'C | C | C G7 | C | F | G7 | C | C | C | C | C | C | C | G7 | G7 | C | C | C G7 | C',
    words: 'Joy to the | world, the | Lord is | come; let | earth re- | ceive her | King. Let | ev- _ ery _ | heart _ _ pre- | pare _ Him _ | room, _ _ and | heaven and na- ture _ | sing, and _ | heaven and na- ture _ | sing, and _ | heav- en, and | heav- _ en, and | na- ture | sing.',
    fingers: '5 . . | 2 1 | 3 . | 1 2 | . . | . . | 5 . | . . . 2 | 3 . 1 5 | . . . 2 | 5 . . . | . . . . . | 5 . . | 2 . . . . | 4 . . | . 5 . | . . 3 . | . . | .',
  },
  sa: { words: 'Oh when the | saints | go march- ing | in, | oh when the | saints go | march- ing | in. | I want to | be | in that | num- ber | when the | saints go | march- ing | in.' },
  vk: { swedish: 'Vem kan segla förutan vind' },
  rr: {
    swedish: 'Räven raskar över isen',
    words: 'Rä- ven ras- kar ö- ver | i- sen, | rä- ven ras- kar ö- ver | i- sen. | Får jag lov, och | får jag lov att | sjun- ga flic- kor- nas | vi- sa? Så | här gör flic- kor- na, | var de går, och | var de sit- ter och | var de står. | Får jag lov, och | får jag lov att | sjun- ga flic- kor- nas | vi- sa?',
    early: [2, 4, 8, 16],
    fingers: `${RR} ${RR} ${RR2} 5 5 4 3 3 3 2 3 4 4 4 3 2 2 2 1 2 3 ${RR2}`,
  },
  nj: {
    swedish: 'Nu är det jul igen',
    words: 'Nu är det jul i- gen, och | nu är det jul i- gen och | ju- len va- rar än till | pås- ka. | Nu är det jul i- gen, och | nu är det jul i- gen och | ju- len va- rar än till | pås- ka. | Men det var in- te sant, och | det var in- te sant, för | där- e- mel- lan kom- mer | fas- ta.',
    early: [8],
    fingers: `${NJ} ${NJ} 5 4 1 2 3 4 5 5 ${NJ} ${NJ} 5 4 1 2 3 4 5 4 3 3 3 5 3 3 3 2 2 4 2 2 2 1 3 4 2 1 2 4 3`,
  },
  lu: {
    swedish: 'Sankta Lucia',
    words: 'Sank- ta Lu- | ci- _ a, | ljus- kla- ra | häg- _ ring, | sprid i vår | vin- ter- natt | glans av din | fäg- ring. | Dröm- mar med | ving- e- sus, | und- ret oss | si- _ a, | tänd _ di- _ na _ | vi- ta ljus, | Sank- ta Lu- | ci- a.',
    fingers: '2 2 5 5 4 4 1 1 3 3 2 2 1 4 3 3 2 1 3 2 1 5 4 5 4 3 2 1 4 5 4 2 1 2 5 5 4 4 2 2 1 1 5 5 4 5 4 4 3',
  },
  // Both lines begin with the same fingers: 5 5 4 4, 3 2 1 1.
  nt: {
    swedish: 'Nu tändas tusen juleljus',
    words: 'Nu | tän- das tu- sen | ju- le- ljus på | jor- dens mör- ka | rund, och | tu- sen, tu- sen | strå- la ock på | him- lens djup- blå | grund.',
    fingers: '1 | 5 5 4 4 | 3 2 1 1 | 2 2 5 3 | 1 1 | 5 5 4 4 | 3 2 1 1 | 2 2 4 4 | 3',
  },
  // In bar 2 the hand moves up while the long note sounds, so that the thumb does not have to pass under.
  ht: {
    swedish: 'Hej tomtegubbar',
    words: `${HT} | ${HT} En | li- ten tid vi | le- va här med | myck- en mö- da och | stort be- svär. | ${HT}`,
    early: [9, 10, 11],
    fingers: `${HT1} | ${HT1} 2 | 3 5 4 2 | 3 5 4 2 | 3 5 4 5 4 | 3 2 1 | ${HT1}`,
  },
  // The thumb stays on A through bars 1 to 8, and finger 2 goes over it to G sharp. So it stays off the black key, and
  // the hand does not have to jump into bar 5, where there is no time for it. The numbers are the ones to print: the last
  // note of bar 6 has its own, because the Fingers tool shows only the first finger of a key in a bar.
  st: {
    swedish: 'Staffan var en stalledräng',
    words: 'Staf- fan var en | stal- le- dräng, | håll dig väl, | få- lan min! Han | vatt- na- de de | få- lar fem, allt | vid den lju- sa | stjär- nan. | So- len ly- ser | in- te än, | in- te än, men | stjär- nor- na på | him- me- len de | blän- ka.',
    fingers: '1 . 4 . | . 2 1 | . . . | . . . . | . . 4 . | . 2 1 2 | . . . . | . . | 5 . 1 2 | . . . | 3 . . . | . . . . | 3 . . . | . .',
  },
  // Bars 1, 5, 13 and 17 have no left hand, as Beethoven wrote it.
  fe: {
    by: 'Ludwig van Beethoven, 1810', part: 'first part, shortened', learn: 84, quiet: [1, 5, 13, 17],
    fingers: `5 4 ${A} 1 2 4 5 1 5 4 ${A} 1 3 2 1 1 2 3 4 1 5 4 3 1 5 4 3 1 5 4 3 1 5 4 ${A} 1 2 4 5 1 5 4 ${A} 1 3 2 1`,
  },
  am: { by: 'James R. Murray, 1887' },
  ag: { swedish: 'Oändlig nåd' },
  an: { bars: { 13: 'G', 19: 'G' } },
  // The index finger passes over the thumb to F sharp, so that the thumb stays off the black key.
  dh: {
    bars: { 11: 'G' },
    fingers: '5 4 3 2 | 1 2 3 1 | 2 3 4 2 3 2 | 1 2 1 | 5 4 3 2 | 1 2 3 1 | 2 3 4 2 3 2 | 1 2 1 | 1 2 3 1 | 2 3 4 1 | 2 3 1 2 3 4 | 3 2 1 | 5 4 3 2 | 1 2 3 1 | 5 5 5 5 4 3 | 2 1 2',
  },
  fj: { swedish: 'Broder Jakob' },
  oc: { swedish: 'Dagen är kommen' },
  ot: { bars: { 5: 'G C' }, swap: { Dm: 'G7' }, early: [4, 5, 12] },
  sf: { early: [7] },
  ww: { early: [7] },
  bl: { title: '12-bar blues', by: 'Traditional' },
};

/** Songs with notes in the guitar file that are a guitar part and not a tune: the piano takes only their chords. */
export const CHORDS_ONLY = new Set(['bl', 'hr']);
/** Guitar parts that make no sense on a piano. */
export const LEFT_OUT = new Set(['rf']);
