// The class names in the code and in the stylesheets are the same. A name that is wrong in one of them breaks no other
// test: the player still works, but its colours are gone.
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';

const folder = new URL('../src/piano/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, folder), 'utf8');

test('every class in the code has a style, and every style is used', () => {
  const css = (read('piano.css') + read('stand.css')).replace(/\/\*[\s\S]*?\*\/|url\([^)]*\)/g, '');
  const styled = new Set([...css.matchAll(/(?<!\d)\.([a-z][\w-]*)/gi)].map(([, name]) => name));
  const code = readdirSync(folder).filter((name: string) => /\.tsx?$/.test(name)).map(read).join('\n');
  const used = new Set([...code.matchAll(/\b(?:piano|p)-[a-z]+\b/g)].map(([name]) => name));
  for (const hand of ['p-r', 'p-l']) used.add(hand); // made from the name of the hand
  for (const name of ['p-fix', 'bp-more']) used.add(name); // the button on the stand of the shared app
  expect([...used].filter((name) => !styled.has(name))).toEqual([]);
  expect([...styled].filter((name) => !used.has(name) && !name.startsWith('abcjs-') && name !== 'piano')).toEqual([]);
});
