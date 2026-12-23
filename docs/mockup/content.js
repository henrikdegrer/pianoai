// The texts and the plan that the screens show.

// A piano has 52 white keys and 36 black ones. The year 2027 has 52 weeks, and the path has 36 steps:
// every step you pass puts one black key in its place.
export const STAGES = [
  { name: 'First tunes', from: 1, to: 8, months: 'January and February', steps: ['Sit well, with a free arm', 'Separate notes with one finger', 'Echo a rhythm', '♪Jingle Bells, the tune', '♪Ode to Joy, the tune', 'A first try with both hands'] },
  { name: 'Two hands', from: 9, to: 17, months: 'March and April', steps: ['Connected notes', 'A soft left hand', '♪Jingle Bells, both hands', '♪Ode to Joy, both hands', '♪Twinkle, Twinkle, both hands', 'C and G7 with two notes'] },
  { name: 'First carols', from: 18, to: 30, months: 'May to July', steps: ['Three beats in a bar', 'The F chord with two notes', 'Moving the hand', '♪Happy Birthday', '♪Away in a Manger', '♪Nu tändas tusen juleljus', 'The thumb passes under', '♪Silent Night', 'Keep going after a slip'] },
  { name: 'Fuller sound', from: 31, to: 43, months: 'August to October', steps: ['The whole C chord, softly', 'The whole G7 chord', 'The whole F chord', '♪Ode to Joy with chords', '♪O Christmas Tree', 'The pedal with each chord', '♪Joy to the World', '♪A song of your own', 'A carol with chords', 'Broken chords, if you like'] },
  { name: 'Christmas set', from: 44, to: 52, months: 'November and December', steps: ['Choose your ten', 'Play through without stopping', 'Three songs by heart', 'Record your set', 'Play for someone, if you like'] },
];
export const STEPS = STAGES.flatMap((stage, s) => stage.steps.map((text) => ({ text: text.replace('♪', ''), song: text.startsWith('♪'), stage: s })));
export const CHRISTMAS_WEEK = 51;

// The mockup can jump in time, to show how the year fills up.
export const MOMENTS = {
  start: { label: 'First day', week: 1, date: 'Monday 4 January', passed: 0, title: 'Jingle Bells, the first line', lede: 'Your first session. You learn the tune by ear, three notes at a time.', sessions: 0, live: true },
  march: { label: 'March', week: 10, date: 'Tuesday 9 March', passed: 8, title: 'Jingle Bells, both hands', lede: 'The left hand joins with one low note per bar.', sessions: 1 },
  september: { label: 'September', week: 36, date: 'Thursday 9 September', passed: 25, title: 'O Christmas Tree, second half', lede: 'Three beats in a bar, and the left hand stays soft.', sessions: 3 },
  december: { label: 'December', week: 50, date: 'Wednesday 15 December', passed: 35, title: 'Your Christmas set', lede: 'Ten songs, six of them carols. Today you play them in order.', sessions: 2 },
};

export const PARTS = [
  { name: 'Get ready', minutes: 2, text: 'Sit, let one note ring, echo a rhythm' },
  { name: 'Copy', minutes: 5, text: 'The new bit of your song, by ear' },
  { name: 'Read', minutes: 2, text: 'One new line from the notes' },
  { name: 'Your song', minutes: 4, text: 'Play it through, then fix one spot' },
  { name: 'Play', minutes: 2, text: 'Something for fun, then the new bit once more' },
];

// Technique guides. Pictures are named in learn.js.
export const GUIDES = [
  { id: 'sit', title: 'Sitting', text: 'Bench height and distance, set once and written down',
    lede: 'Most trouble with wrists and shoulders starts with the bench.',
    pics: [['player', {}, 'Good', 'Elbows level with the white keys, or a little higher. Shoulders hang.'], ['player', { seat: -46 }, 'Too low', 'The forearm climbs up to the keys and the wrist sinks.'], ['player', { seat: 44 }, 'Much too high', 'The arm slopes down and you lean on the keys.'], ['player', { shoulders: 22 }, 'Shoulders up', 'Breathe out and let them drop.']],
    steps: ['Sit on the front half of the bench, with both feet flat.', 'Rest your fingers on the keys and let your upper arms hang.', 'Raise the bench until your elbows are level with the white keys, never lower.', 'Move the bench until your elbows are just in front of your ribs.', 'Write down the height. After two weeks, ask yourself whether your lower back gets tired. If so, try a little higher.'] },
  { id: 'arm', title: 'The arm and the wrist', text: 'Lift, drop, rest, float',
    lede: 'The arm does the work and the finger only has to stay firm.',
    pics: [['hand', 'lifted', '1. Lift', 'The arm lifts from the elbow. The hand hangs.'], ['hand', 'good', '2. Drop', 'The arm drops. Fingertip 3 lands and stays firm.'], ['hand', 'good', '3. Rest', 'Stop pressing. The wrist stays level.'], ['hand', 'floating', '4. Float', 'The wrist floats up and takes the finger off the key.']],
    wrong: [['hand', 'sunk', 'Sunken wrist', 'It feels relaxed, but the hand has to bend up from it. Free is not the same as limp.'], ['hand', 'high', 'High wrist', 'The hand hangs down from it and the fingertip slips.']],
    steps: ['Try it on the closed lid first.', 'Then on D, the white key between two black ones.', 'Play five slow notes with a whole breath between them.', 'Do the same with the left hand, two octaves lower.'] },
  { id: 'hand', title: 'The shape of the hand', text: 'The shape it already has when your arm hangs',
    lede: 'Do not curve your fingers on purpose. That makes the hand tense.',
    pics: [['hand', 'good', 'Its own shape', 'Stand up, let your arm hang, and look at your hand. Bring that shape to the keys.'], ['hand', 'claw', 'Claw', 'The fingers are pulled in and the hand locks.'], ['hand', 'flat', 'Flat', 'The knuckles sink, so the finger cannot carry the arm.']],
    steps: ['Stand, shake out your arms and let them hang.', 'Lift the forearm and keep the shape.', 'Set the hand down on the keys as it is.', 'Only the finger that plays stands on its key. The others stay close, and the hand may close a little.'] },
  { id: 'soft', title: 'A soft left hand', text: 'Ghosting: move first, sound later',
    lede: 'The tune should sing over the chords. Teachers train this in four small steps.',
    pics: [], ghost: true,
    steps: ['Left hand alone, moving on top of the keys without a sound.', 'The same, while the right hand plays the tune.', 'Let the left hand barely speak.', 'Play normally, and make the right hand clearly louder.'] },
  { id: 'pedal', title: 'The pedal', text: 'Down just after the note, up with the next',
    lede: 'The right pedal lets the notes ring on. It makes simple music sound beautiful.',
    pics: [], pedal: true,
    steps: ['Heel on the floor, ball of the foot on the right pedal.', 'Play a note, then press the pedal.', 'Play the next note and lift the pedal at the same moment.', 'Press it again when the new note sounds.'] },
  { id: 'fingers', title: 'Finger numbers', text: 'Thumbs are 1, little fingers are 5',
    lede: 'The numbers in the notes tell you which finger to use where it matters: at the start, and where the hand moves.',
    pics: [['map', null, 'Both hands', 'Blue is always the right hand, orange always the left.']],
    steps: ['Say a number and lift that finger, right hand first.', 'Then with the left hand.', 'Then with both hands together. The fingers with the same number mirror each other.'] },
];

export const MISTAKES = [
  ['The wrist sinks below the keys', 'Bench a little higher. Think “arm free, wrist level, fingertip firm”.'],
  ['Always starting from bar 1', 'Start at the spot that goes wrong, with the note before it.'],
  ['Too fast, then stopping', 'Pick a tempo you can keep without stopping. Then one step faster.'],
  ['Repeating the mistake', 'After two misses, make it easier: fewer notes, one hand, or slower.'],
  ['The left hand drowns the tune', 'Ghost the left hand, then let it barely sound.'],
  ['Skipping the counting', 'Rock your heels to the beat and say the rhythm before you play.'],
  ['Looking down for every note', 'Feel for the groups of two and three black keys.'],
];

export const HARDEST = [
  ['Both hands together', 'It is a skill of its own, so it starts early and in very small bits.'],
  ['Steady rhythm', 'It often grows more slowly than the tune, so every session has an echo.'],
  ['Reading the notes', 'It takes months and lags behind your playing. It never stops a song.'],
  ['Your own inner critic', 'Slow progress is normal. The recordings show what your memory forgets.'],
];
