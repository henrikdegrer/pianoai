// The year as a keyboard: 52 white keys for the weeks and 36 black keys for the steps.
import { isBlack } from './draw.js';
import { CHRISTMAS_WEEK, STAGES } from './content.js';

const WEEK_KEYS = [];
for (let m = 21; m <= 108; m++) WEEK_KEYS.push({ midi: m, black: isBlack(m) });

/** 52 white keys for the weeks and 36 black keys for the steps. */
export function year({ week, passed }, { height = 92, labels = true, current = null } = {}) {
  const W = 20;
  let white = '';
  let black = '';
  let w = 0;
  let b = 0;
  for (const key of WEEK_KEYS) {
    if (!key.black) {
      w++;
      white += `<rect class="y-w${w < week ? ' past' : ''}" x="${(w - 1) * W + 0.4}" y="0" width="${W - 0.8}" height="${height}" rx="2"/>`;
      if (w === week) white += `<circle cx="${(w - 0.5) * W}" cy="${height - 13}" r="6.4" fill="#17171a"/>`;
      if (w === CHRISTMAS_WEEK) white += `<path d="M${(w - 0.5) * W} ${height - 31} l7 12 h-4 l4.5 8 h-15 l4.5 -8 h-4 Z" fill="#17171a"/>`;
    } else {
      b++;
      black += `<rect class="y-b${b <= passed ? ' on' : b === passed + 1 ? ' next' : ''}" x="${w * W - 5.6}" y="0" width="11.2" height="${height * 0.6}" rx="1.6"/>`;
    }
  }
  // The black keys that are still to come are drawn in grey, so that the strip looks like a piano from day one.
  const tags = STAGES.map((s, i) => `<button data-do="stage ${i}" style="left:${((s.from - 1) / 52) * 100}%;width:${((s.to - s.from + 1) / 52) * 100}%"${i === (current ?? STAGES.findIndex((x) => week <= x.to)) ? ' aria-current="step"' : ''}>${s.name}<span>${s.months}</span></button>`).join('');
  return `${labels ? `<div class="labels">${tags}</div>` : ''}<div class="wrap"><svg viewBox="0 0 ${52 * W} ${height}" role="img" aria-label="The year as a keyboard. Week ${week} of 52, ${passed} of 36 steps passed. Christmas is in week ${CHRISTMAS_WEEK}.">${white}${black}</svg></div>`;
}
