\version "2.24.0"
\header { title = "Vintervisa" composer = "Musik: L. Provare" poet = "Text: L. Provare" tagline = ##f }
\paper { indent = 0 }
harm = \chordmode { \germanChords s4 f2. bes2. c2.:7 f2. d2.:m g2.:m c2.:7 f2 }
tune = \relative c' { \key f \major \time 3/4 \partial 4 c4 | f4. g8 a4 | bes2 a8 g | e4 g c | a2 a4 | d4. c8 bes a | bes2 g4 | c4 a8( g) e4 | f2 \bar "|." }
one = \lyricmode { \set stanza = "1. " När snön har lagt sig ö -- ver tak och träd i vå -- ran by, då ly -- ser fönst -- ren stil -- la. }
two = \lyricmode { \set stanza = "2. " Och stjär -- nan står så hög och klar och ser på oss i natt, och al -- la bar -- nen so -- ver. }
right = \relative c' { \key f \major \time 3/4 \partial 4 c4 | <a f'>4. <c g'>8 <c a'>4 | <d bes'>2 a'8 g | <bes, e>4 g' <e c'> | <c a'>2 a'4 | <f d'>4. c'8 bes a | <d, bes'>2 g4 | <e c'>4 a8( g) e4 | <a, f'>2 }
left = \relative c { \clef bass \key f \major \time 3/4 \partial 4 r4 | f,4 c' f | bes,2. | c4 bes' g | f4 c a | d4 f a | g,4 d' g | c,2 bes'4 | f2 \bar "|." }
\score { << \new ChordNames { \set chordChanges = ##t \harm } \new Staff = "v" \with { midiInstrument = "flute" } { \new Voice = "tune" \tune } \new Lyrics \lyricsto "tune" \one \new Lyrics \lyricsto "tune" \two
 \new PianoStaff << \new Staff = "up" \right \new Staff = "down" \left >> >> \layout { } \midi { } }
