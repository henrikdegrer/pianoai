\version "2.24.0"
\header { title = "Country Dance" composer = "P. Prover" tagline = ##f }
\paper { indent = 0 }
rightA = \relative c'' { d8-1\mf fis a fis | \grace b16 a8 g e4 | fis8-3 e d cis | e4\trill a, | d8 fis a fis | b8( a) g e | d8-2 fis e cis | d4 r }
leftA = \relative c { d8-5 a' fis a | e8 b' g b | d,8 a' fis a | a,8 e' cis e | d8 a' fis a | g,8 d' b d | a4 a' | d,4 d, }
rightB = \relative c'' { \ottava #1 a'8\p-1 b cis d | e4-5 cis | fis8 e d b | a4 r \ottava #0 | g,8-4 fis e d | cis4 e | fis8. g16 a8 b | a8 g fis e }
leftB = \relative c { <a a'>4 r | <a a'>4 r | <d a'>4 <d g> | <cis g'>4 r | <e b'>2 | <a, g'>2 | <d a'>2 | a8 b cis a }
\score { \new PianoStaff << \new Staff = "up" { \key d \major \time 2/4 \tempo "Allegretto" 4 = 100 \rightA \once \override Score.RehearsalMark.break-visibility = #end-of-line-visible \once \override Score.RehearsalMark.self-alignment-X = #RIGHT \mark \markup { \small \bold "Fine" } \bar "||" \rightB \bar "||" \once \override Score.RehearsalMark.self-alignment-X = #RIGHT \mark \markup { \small \bold "D.C. al Fine" } }
 \new Staff = "down" { \clef bass \key d \major \time 2/4 \leftA \leftB } >> \layout { } }
\score { \new PianoStaff << \new Staff = "up" { \key d \major \time 2/4 \tempo 4 = 100 \rightA \rightB \rightA } \new Staff = "down" { \clef bass \key d \major \time 2/4 \leftA \leftB \leftA } >> \midi { } }
