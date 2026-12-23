# Compares answers in the form PianoSheet with the notes of the sound files: python check.py <folder> <answers.json>
import json, pathlib, re, struct, sys

def tracks_of(path):
    """The notes of a MIDI file by the name of their track, as (beat, key, length) in quarter notes."""
    data = path.read_bytes(); count, division = struct.unpack('>HH', data[10:14]); at = 14; tracks = {}
    for _ in range(count):
        size = struct.unpack('>I', data[at + 4:at + 8])[0]; track = data[at + 8:at + 8 + size]; at += 8 + size
        i = now = status = 0; name = ''; on = {}; notes = []
        def number():
            nonlocal i
            value = 0
            while True:
                byte = track[i]; i += 1; value = value << 7 | byte & 127
                if byte < 128: return value
        while i < len(track):
            now += number()
            if track[i] & 128: event = track[i]; i += 1; status = event if event < 0xf0 else status
            else: event = status
            if event == 0xff:
                kind = track[i]; i += 1; long = number()
                if kind == 3: name = track[i:i + long].decode('utf8', 'replace')
                i += long
            elif event in (0xf0, 0xf7): i += number()
            elif event >> 4 in (12, 13): i += 1
            else:
                key, force = track[i], track[i + 1]; i += 2
                if event >> 4 == 9 and force: on.setdefault(key, []).append(now)
                elif event >> 4 in (8, 9) and on.get(key): start = on[key].pop(0); notes.append((start / division, key, (now - start) / division))
        tracks[name] = notes
    return tracks

LETTER = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def number_of(name):
    letter, sign, octave = re.match(r'^([A-G])(#|b)?(-?\d)$', name).groups()
    return 12 * (int(octave) + 1) + LETTER[letter] + {'#': 1, 'b': -1, None: 0}[sign]
NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
name_of = lambda key: NAMES[key % 12] + str(key // 12 - 1)
PAGES = {'carol': 'midnight', 'voice': 'vinter', 'dance': 'dance', 'cut': 'rain'}

for answer in json.load(open(sys.argv[2])):
    page = next((page for page, word in PAGES.items() if word in answer['title'].lower()), None)
    print(f"{answer['title']}: {len(answer['bars'])} bars, {answer['key']}, unsure about {[i + 1 for i, bar in enumerate(answer['bars']) if bar['unsure']]}")
    if not page: continue
    unit = .5 if answer['beat_unit'] == 'eighth' else 1; beats = answer['beats_per_bar']
    lead = max(sum(e['beats'] for e in answer[side]) for side in ('pickup_right', 'pickup_left'))
    tracks = tracks_of(pathlib.Path(sys.argv[1]) / f'{page}.midi')
    for side, staff in (('right', 'up'), ('left', 'down')):
        read = {}; sounding = {}
        def play(entries, at):
            for entry in entries:
                keys = [number_of(key) for key in entry['keys'].split()]; held = [number_of(key) for key in entry['held'].split()]
                for key in keys:
                    if key in held and key in sounding: read[sounding[key]] += entry['beats'] * unit
                    else: sounding[key] = (round(at * unit, 2), key); read[sounding[key]] = entry['beats'] * unit
                for key in [key for key in sounding if key not in keys]: del sounding[key]
                at += entry['beats']
        play(answer[f'pickup_{side}'], lead - sum(e['beats'] for e in answer[f'pickup_{side}']))
        for i, bar in enumerate(answer['bars']): play(bar[side], lead + i * beats)
        # A grace note is so short that it is not asked for.
        printed = {(round(at, 2), key): long for name, notes in tracks.items() if name.startswith(staff) for at, key, long in notes if long >= .13}
        where = lambda at: f'bar {int((at / unit - lead) // beats) + 1}, beat {round((at / unit - lead) % beats + 1, 2)}'
        missing = sorted(printed.keys() - read.keys()); extra = sorted(read.keys() - printed.keys())
        other = [note for note in printed.keys() & read.keys() if abs(printed[note] - read[note]) > .3]
        print(f'  {side}: {len(printed) - len(missing)} of {len(printed)} right, {len(extra)} made up, {len(other)} of another length')
        for what, notes in (('missing', missing), ('made up', extra), ('another length', other)):
            for at, key in notes[:12]: print(f'    {what}: {name_of(key)} in {where(at)}')
