// Drawings, all made of SVG: the keyboard, hands and arms, the player at the piano, and the logo ideas.
// One rule runs through the whole app: colour always means a hand. Blue is right, orange is left.

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STEP_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const nameOf = (midi) => STEP_NAMES[midi % 12];
export const isBlack = (midi) => [1, 3, 6, 8, 10].includes(midi % 12);

// ---- Keyboard ----

/**
 * A keyboard from one white key to another.
 * lit: Map or object of midi -> { hand: 'r' | 'l', finger?, soft? }
 */
export function keyboard({ from = 48, to = 79, lit = {}, names = [60], label = 'Keyboard', height = 230, tap = false }) {
  const get = (m) => (lit instanceof Map ? lit.get(m) : lit[m]);
  const W = 100;
  const H = height * 2;
  const B = 58;
  let x = 0;
  let white = '';
  let black = '';
  for (let m = from; m <= to; m++) {
    const on = get(m);
    const cls = on ? ` on ${on.hand}${on.soft ? ' soft' : ''}` : '';
    const data = tap ? ` data-key="${m}"` : '';
    if (isBlack(m)) {
      const bx = x - B / 2 + ([1, 6].includes(m % 12) ? -6 : [3, 10].includes(m % 12) ? 6 : 0);
      black += `<g class="bk${cls}"${data}><rect x="${bx}" y="0" width="${B}" height="${H * 0.62}" rx="6"/><rect class="shine" x="${bx + 8}" y="0" width="${B - 16}" height="${H * 0.62 - 20}" rx="5"/>`;
      if (on?.finger) black += `<circle cx="${bx + B / 2}" cy="${H * 0.62 - 44}" r="23"/><text x="${bx + B / 2}" y="${H * 0.62 - 33}">${on.finger}</text>`;
      black += '</g>';
    } else {
      white += `<g class="wk${cls}"${data}><rect x="${x + 1.5}" y="0" width="${W - 3}" height="${H - 4}" rx="9"/>`;
      if (on?.finger) white += `<circle cx="${x + W / 2}" cy="${H - 58}" r="31"/><text x="${x + W / 2}" y="${H - 43}">${on.finger}</text>`;
      else if (names === 'all' || names.includes(m)) white += `<text class="nm" x="${x + W / 2}" y="${H - 34}">${nameOf(m)}</text>`;
      white += '</g>';
      x += W;
    }
  }
  return `<svg class="keys" viewBox="0 0 ${x} ${H}" style="aspect-ratio:${x}/${H}" role="img" aria-label="${esc(label)}">${white}${black}<rect class="under" x="0" y="0" width="${x}" height="12"/></svg>`;
}

// ---- Shapes with changing width, for arms and fingers ----

function curve(points, steps = 14) {
  if (points.length < 3) return points;
  const p = [points[0], ...points, points[points.length - 1]];
  const out = [];
  for (let i = 1; i < p.length - 2; i++) {
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([f(p[i - 1][0], p[i][0], p[i + 1][0], p[i + 2][0]), f(p[i - 1][1], p[i][1], p[i + 1][1], p[i + 2][1])]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/** The outline of a rounded limb that runs through the points, with a width at each of them. */
export function limb(points, widths) {
  const line = curve(points);
  const per = (line.length - 1) / (points.length - 1);
  const half = (i) => {
    const at = i / per;
    const k = Math.min(points.length - 2, Math.floor(at));
    return (widths[k] + (widths[k + 1] - widths[k]) * (at - k)) / 2;
  };
  const left = [];
  const right = [];
  line.forEach(([x, y], i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    const w = half(i);
    left.push([x + nx * w, y + ny * w]);
    right.push([x - nx * w, y - ny * w]);
  });
  const at = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const r0 = (widths[0] / 2).toFixed(1);
  const r1 = (widths[widths.length - 1] / 2).toFixed(1);
  return `M${left.map(at).join('L')}A${r1} ${r1} 0 0 0 ${at(right[right.length - 1])}L${right.reverse().map(at).join('L')}A${r0} ${r0} 0 0 0 ${at(left[0])}Z`;
}

let uid = 0;
/** Limbs that belong together, with a lighter upper side as if lit from above. The dark sides go first, so no joints show. */
function body(cls, ...limbs) {
  let low = '';
  let top = '';
  for (const [points, widths] of limbs) {
    const id = `s${++uid}`;
    const d = limb(points, widths);
    const lit = limb(points.map(([x, y]) => [x, y - Math.max(...widths) * 0.17]), widths.map((w) => w * 0.86));
    low += `<clipPath id="${id}"><path d="${d}"/></clipPath><path class="${cls} low" d="${d}"/>`;
    top += `<path class="${cls} top" d="${lit}" clip-path="url(#${id})"/>`;
  }
  return low + top;
}
const shaded = (points, widths, cls) => body(cls, [points, widths]);

// ---- A hand on the keys, seen from the side ----

// Wrist, elbow, and the joints of the finger that plays. The knuckle is the highest point of a good hand.
const HANDS = {
  good: { wrist: [402, 162], elbow: [560, 170], knuckle: [298, 148], pip: [246, 170], dip: [222, 204], tip: [212, 238] },
  sunk: { wrist: [402, 228], elbow: [560, 196], knuckle: [302, 176], pip: [248, 180], dip: [222, 210], tip: [212, 238] },
  high: { wrist: [396, 100], elbow: [560, 150], knuckle: [300, 134], pip: [250, 162], dip: [226, 200], tip: [214, 238] },
  claw: { wrist: [402, 158], elbow: [560, 168], knuckle: [302, 138], pip: [248, 142], dip: [238, 188], tip: [268, 236] },
  flat: { wrist: [402, 178], elbow: [560, 178], knuckle: [306, 206], pip: [248, 210], dip: [210, 224], tip: [178, 237] },
  lifted: { wrist: [396, 114], elbow: [560, 158], knuckle: [298, 124], pip: [252, 150], dip: [232, 182], tip: [226, 212] },
  floating: { wrist: [396, 126], elbow: [560, 162], knuckle: [298, 140], pip: [247, 168], dip: [222, 204], tip: [212, 238] },
};

/** The four movements of one good sound: the shape of the hand, and the arrow that shows where the arm goes. */
const MOVES = {
  lift: ['lifted', 'M404 92 V34 M384 55 L404 34 L424 55', false],
  drop: ['good', 'M404 40 V104 M384 83 L404 104 L424 83', true],
  rest: ['good', null, true],
  float: ['floating', 'M440 106 Q438 60 392 48 M412 32 L392 48 L408 70', true],
};

/** kind: one of HANDS or MOVES. hand: 'r' or 'l'. down: the key is pressed. guide: draw the level line. */
export function sideHand(kind, { hand = 'r', down = MOVES[kind]?.[2] ?? true, guide = kind === 'rest', label = '' } = {}) {
  const [shape, arrow] = MOVES[kind] ?? [kind];
  const p = HANDS[shape];
  const press = down ? 7 : 0;
  const move = (pt, dx, dy) => [pt[0] + dx, pt[1] + dy];
  const touching = shape !== 'lifted';
  const yTip = (pt) => (touching ? [pt[0], pt[1] - 8 + press] : pt);
  // The finger behind the playing one stays just above its key.
  const second = [[move(p.knuckle, 37, -2), move(p.knuckle, 25, -7), move(p.pip, 25, -7), move(p.dip, 25, -10), move(yTip(p.tip), 25, touching ? -15 : -4)], [40, 37, 27, 24, 20]];
  const thumb = [[move(p.wrist, -20, 14), [(p.wrist[0] + p.tip[0]) / 2 + 10, (p.wrist[1] + 224) / 2 + 4], [p.tip[0] + 46, touching ? 222 : p.tip[1] - 4]], [34, 26, 19]];
  const palm = [[move(p.wrist, 0, -2), move(p.knuckle, 36, -4)], [46, 50]];
  const main = [[p.elbow, move(p.wrist, 60, (p.elbow[1] - p.wrist[1]) * 0.28), p.wrist, p.knuckle, p.pip, p.dip, yTip(p.tip)], [84, 66, 48, 54, 32, 26, 21]];
  // From this side the right hand turns its thumb away, and the left hand turns it towards you.
  const far = hand === 'r' ? body(`arm ${hand} far`, thumb, palm, second) : body(`arm ${hand} far`, palm, second);
  const near = body(`arm ${hand}`, main) + (hand === 'l' ? body(`arm ${hand}`, thumb) : '');
  return `<svg class="scene" viewBox="0 0 480 320" role="img" aria-label="${esc(label)}">
    <rect class="bed" x="-10" y="262" width="330" height="70"/>
    <path class="wkey side" d="M-10 ${238 + press} H300 q10 0 10 10 V${262 + press} H-10 Z"/>
    <path class="wkey face" d="M-10 ${238 + press} H300 q10 0 10 8 H-10 Z"/>
    <path class="bkey" d="M-10 238 V206 H132 q12 0 16 12 L154 238 Z"/><path class="bkey hi" d="M-10 211 H130 q8 0 11 8 H-10 Z"/>
    ${far}
    ${near}
    ${guide ? `<path class="guide" d="M474 ${p.wrist[1] - 50} H${p.knuckle[0] - 52}"/>` : ''}
    ${arrow ? `<path class="arrow" d="${arrow}"/>` : ''}
  </svg>`;
}

// ---- The player at the piano, seen from the right ----

/** seat: how much too high (+) or too low (-) the bench is, in drawing units. At 0 the elbow is level with the keys. */
export function player({ seat = 0, shoulders = 0, label = '', notes = true } = {}) {
  const y = -seat - 20;
  const hip = [494, 402 + y];
  const shoulder = [476, 238 + y - shoulders];
  const hand = [296, 330];
  const wrist = [330, 322];
  // The elbow is where the upper arm and the forearm meet.
  const up = 104;
  const low = 124;
  const d = Math.min(up + low - 1, Math.hypot(wrist[0] - shoulder[0], wrist[1] - shoulder[1]));
  const a = Math.atan2(wrist[1] - shoulder[1], wrist[0] - shoulder[0]);
  const b = Math.acos((up * up + d * d - low * low) / (2 * up * d));
  const elbow = [shoulder[0] + up * Math.cos(a - b), shoulder[1] + up * Math.sin(a - b)];
  const knee = [364, 414 + y * 0.6];
  const foot = [346, 536];
  const arm = (dx, dy, cls) => body(cls,
    [[[shoulder[0] + dx, shoulder[1] + dy + 6], [elbow[0] + dx, elbow[1] + dy]], [48, 38]],
    [[[elbow[0] + dx, elbow[1] + dy], [wrist[0] + dx, wrist[1] + dy], [hand[0] + dx + 6, hand[1] + dy - 2]], [38, 24, 17]]);
  return `<svg class="scene" viewBox="0 0 640 580" role="img" aria-label="${esc(label)}">
    <rect class="floor" x="0" y="552" width="640" height="28"/>
    <path class="lac" d="M40 552 V96 q0 -10 10 -10 H196 q10 0 10 10 V300 H40 Z"/>
    <path class="lac lt" d="M52 108 H194 V292 H52 Z"/>
    <path class="lac" d="M40 300 H206 V552 H40 Z"/><path class="lac lt" d="M52 366 H192 V536 H52 Z"/>
    <path class="lac" d="M30 78 H214 q6 0 6 6 V96 H30 Z"/>
    <path class="lac" d="M200 338 H306 q6 0 6 6 V366 H200 Z"/><path class="lac" d="M282 366 h14 V552 h-14 Z"/>
    <path class="wkey face" d="M206 326 H302 q5 0 5 5 V339 H206 Z"/><path class="bkey" d="M206 326 V315 H262 q6 0 8 11 Z"/>
    <path class="pad" d="M212 312 L232 176 q1 -6 6 -5 l4 1 q5 1 4 6 L226 313 Z"/>
    <path class="lac" d="M206 520 h44 q8 0 8 7 h-52 Z"/>
    <path class="lac" d="M${436} ${440 + y} h132 q8 0 8 8 v12 h-148 v-12 q0 -8 8 -8 Z"/>
    <path class="lac" d="M448 ${460 + y} h12 V552 h-12 Z M548 ${460 + y} h12 V552 h-12 Z"/>
    ${arm(-10, 3, 'arm l far')}
    ${shaded([[hip[0] + 4, hip[1] + 6], knee], [66, 48], 'body')}
    ${shaded([knee, foot], [46, 28], 'body')}
    ${shaded([[foot[0] + 4, foot[1]], [foot[0] - 52, foot[1] + 2]], [24, 18], 'shoe')}
    ${shaded([[hip[0], hip[1] + 4], [486, 320 + y], [shoulder[0] + 4, shoulder[1] + 14]], [88, 84, 74], 'body')}
    ${shaded([[470, 206 + y], [474, 236 + y]], [30, 36], 'skin')}
    <circle class="skin low" cx="462" cy="${172 + y}" r="37"/><path class="hair" d="M${426} ${166 + y} q2 -38 40 -38 q38 0 36 42 q-1 22 -14 32 q2 -30 -10 -42 q-24 14 -52 6 Z"/>
    ${arm(0, 0, 'arm r')}
    ${notes ? `<path class="guide" d="M200 326 H${Math.max(560, elbow[0] + 90)}"/>` : ''}
  </svg>`;
}

// ---- Two hands from above, with finger numbers ----

export function fingerMap() {
  const one = (hand) => {
    const f = [
      [[96, 250], [48, 206], [30, 168]],
      [[92, 206], [82, 120], [78, 62]],
      [[122, 200], [120, 98], [120, 34]],
      [[152, 206], [158, 116], [162, 58]],
      [[178, 224], [196, 156], [206, 110]],
    ];
    const tips = f.map((p) => p[2]);
    const nums = tips.map(([x, y], i) => `<circle class="num" cx="${x}" cy="${y + 4}" r="17"/><text ${hand === 'l' ? `transform="translate(${2 * x} 0) scale(-1 1)"` : ''} x="${x}" y="${y + 11}">${i + 1}</text>`).join('');
    const limbs = f.map((p, i) => [p, i === 0 ? [50, 40, 34] : [42, 38, 34]]);
    return body(`arm ${hand}`, [[[130, 430], [131, 352], [133, 300], [135, 250], [136, 214]], [78, 80, 104, 126, 128]], ...limbs) + nums;
  };
  return `<svg class="scene" viewBox="0 0 560 400" role="img" aria-label="Finger numbers: thumbs are 1, little fingers are 5"><g transform="translate(250 10) scale(-1 1)">${one('l')}</g><g transform="translate(310 10)">${one('r')}</g></svg>`;
}

// ---- Logo ideas ----

const keyStrip = (lit) => `<rect x="0" y="0" width="120" height="120" class="k-w"/>${[1, 2].map((i) => `<rect x="${i * 40 - 1}" y="0" width="2" height="120" class="k-l"/>`).join('')}${lit ?? ''}<rect x="27" y="0" width="26" height="72" rx="3" class="k-b"/><rect x="67" y="0" width="26" height="72" rx="3" class="k-b"/>`;

export const LOGOS = {
  note: {
    name: 'The note that is a P',
    why: 'A half note with its stem down already looks like a P. It works very small, and in one colour.',
    svg: '<rect width="120" height="120" class="k-ink"/><rect x="33" y="46" width="10" height="56" rx="5" class="k-w"/><ellipse cx="60" cy="43" rx="29" ry="21.5" transform="rotate(-24 60 43)" class="k-w"/><ellipse cx="60" cy="43" rx="19" ry="10" transform="rotate(-38 60 43)" class="k-r"/>',
  },
  key: {
    name: 'One key lit',
    why: 'Three white keys, two black, and the one you play. The most direct: everyone sees a piano.',
    svg: keyStrip('<path d="M80 0 H120 V120 H81 Z" class="k-r"/>'),
  },
  hands: {
    name: 'Two hands make an A',
    why: 'The left hand in orange and the right hand in blue meet as an A, beside a black key that reads as an I.',
    svg: '<rect width="120" height="120" class="k-w"/><path d="M20 98 L47 26" class="k-sl"/><path d="M74 98 L47 26" class="k-sr"/><path d="M33 74 H61" class="k-si"/><rect x="88" y="19" width="16" height="86" rx="4" class="k-ink"/>',
  },
  family: {
    name: 'A sister to GuitAIr',
    why: 'The same dark tile and the same spark as your guitar app, with keys in place of the pick.',
    svg: '<rect width="120" height="120" class="k-ink"/><g transform="translate(16 46)"><rect width="88" height="58" rx="6" class="k-w"/><rect x="28.3" width="2" height="58" class="k-l"/><rect x="57.6" width="2" height="58" class="k-l"/><rect x="20" width="18" height="34" rx="2" class="k-ink"/><rect x="50" width="18" height="34" rx="2" class="k-ink"/></g><path d="M88 12 q3 13 16 16 q-13 3 -16 16 q-3 -13 -16 -16 q13 -3 16 -16 Z" class="k-r"/>',
  },
};

export const logoIcon = (id, size = 40) => `<svg class="icon" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true">${LOGOS[id].svg}</svg>`;
/** The name beside the logo. The logo with the two hands is itself the AI of the name. */
export const wordmark = () => '<span class="word">Piano<b><i>A</i><i>I</i></b></span>';
export const lockup = (id, size = 42) => (id === 'hands' ? `<span class="word">Piano</span>${logoIcon(id, size)}` : `${logoIcon(id, size)}${wordmark()}`);
