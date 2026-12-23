\version "2.24.0"
\header { title = "Rain on the Roof" composer = "P. Prover" tagline = ##f }
\paper { indent = 0 }
right = \relative c'' { \key d \minor \time 4/4 a4\mp d8 e f4 e | d4 a bes g | a4 f e8 d cis e | d2 f4 g | a4 d8 e f4 g | e4 c d bes | c4 a g8 f e g | f2. r4 | a8 g f e d4 a' | bes8 a g f e4 bes' | a4 cis, d e | f8 g a b cis4 a | d4 f, e8 f g e | f4 d cis2 | d8 f a d cis a g e | d1 }
left = \relative c { \clef bass \key d \minor \time 4/4 d4 a' <d, a'> r | f4 c' g d | f4 d a' a, | d4 a d e | f4 c' <f, c'> r | c4 g' g, d' | f4 c c' c, | f4 c f, r | d'2 f | g2 g, | a4 a' b cis | d4 c bes a | bes2 c | d4 bes a2 | f4 d' a2 | <d, d'>1 }
\score { \new PianoStaff << \new Staff = "up" { \right \bar "|." } \new Staff = "down" \left >> \layout { } \midi { } }
