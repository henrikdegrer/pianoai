// A small page to try the piano parts without the app around them: a list of the songs, and the player.
import { useEffect, useState } from 'react';
import { isChart, pianoSong, pianoSongs, type PianoSong, type PlayerSettings } from '../piano';
import { PianoPlayer } from '../piano/player';
import { toPianoSong } from '../piano/sheet';

type Look = 'light' | 'dark';
interface Kept {
  look: Look;
  /** The size of the notes, for all songs. */
  smaller: number;
  /** What was chosen last, for every song. */
  songs: Record<string, PlayerSettings>;
}

const KEY = 'pianoai.parts';
function load(): Kept {
  try {
    return { look: 'light', smaller: 0, songs: {}, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Kept>) };
  } catch {
    return { look: 'light', smaller: 0, songs: {} };
  }
}

/** Songs that were read from a sheet. This page cannot read one itself; the checks put one here to see how it is shown. */
function own(): PianoSong[] {
  try {
    return (JSON.parse(localStorage.getItem(`${KEY}.own`) ?? '[]') as unknown[]).flatMap((one) => toPianoSong(one) ?? []);
  } catch {
    return [];
  }
}

function open(): PianoSong | null {
  const id = decodeURIComponent(location.hash.slice(1));
  return pianoSong(id) ?? own().find((one) => one.id === id) ?? null;
}

export function Demo() {
  const [kept, setKept] = useState(load);
  const [song, setSong] = useState<PianoSong | null>(open);

  useEffect(() => {
    const change = () => setSong(open());
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.look = kept.look;
    try {
      localStorage.setItem(KEY, JSON.stringify(kept));
    } catch {
      // a private window: nothing is kept
    }
  }, [kept]);

  if (song) {
    return (
      <PianoPlayer
        song={song}
        settings={{ ...kept.songs[song.id], smaller: kept.smaller }}
        onSettings={(settings) => setKept((old) => ({ ...old, smaller: settings.smaller, songs: { ...old.songs, [song.id]: settings } }))}
        onPlayed={(settings) => { document.documentElement.dataset.played = JSON.stringify(settings); }}
        back={<button type="button" className="piano-round" onClick={() => { location.hash = ''; }}>Songs</button>}
      />
    );
  }

  const list = (title: string, songs: PianoSong[]) => (
    <section>
      <h2>{title}</h2>
      <ul>
        {songs.map((one) => <li key={one.id}><a href={`#${one.id}`}>{one.title}<small>{one.swedish && one.swedish !== one.title ? `${one.swedish} · ` : ''}{one.by}</small></a></li>)}
      </ul>
    </section>
  );
  return (
    <main className="demo">
      <header>
        <h1>PianoAI player</h1>
        <button type="button" onClick={() => setKept({ ...kept, look: kept.look === 'light' ? 'dark' : 'light' })}>{kept.look === 'light' ? 'Dark' : 'Light'}</button>
      </header>
      {own().length > 0 && list('My songs', own())}
      {[1, 2, 3, 4, 5].map((stage) => {
        const songs = pianoSongs.filter((one) => one.stage === stage && !isChart(one));
        return songs.length > 0 && <div key={stage}>{list(`Stage ${stage}`, songs)}</div>;
      })}
      {list('Chords only', pianoSongs.filter(isChart))}
      <footer>
        Piano sound: <a href="https://archive.org/details/SalamanderGrandPianoV3">Salamander Grand Piano</a> by Alexander Holm, <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>, shortened. Notes drawn with <a href="https://abcjs.net">abcjs</a> (MIT).
      </footer>
    </main>
  );
}
