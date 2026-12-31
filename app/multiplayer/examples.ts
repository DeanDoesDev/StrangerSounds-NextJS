import type { Note, Song } from "../store";

// Each row pairs a tip with a single bar. Steps 0..15 are written in hex.
// Drums: kick/snare/closed hat/open hat/rim/clap. Pitched parts: step,
// scale degree (uppercase = octave up), optional length in sixteenths.
type Line = [string, string];
type Style = [Line, Line, Line, Line];
const styles: Record<string, Style> = {
  "Lo-fi": [
    [
      "Leave the kick out of beat two. Add a quiet pocket before the last snare by skipping a hat.",
      "k069 s4c h02468ce",
    ],
    [
      "Let a low note ring, then answer it with two shorter notes just after beat three.",
      "0a6 9e2 cb3",
    ],
    [
      "Hold a soft minor seventh chord and move just the top voice down near the end.",
      "0a8 0c8 0e8 0g6 6f2 9c6 9e6 9g6",
    ],
    [
      "Pick three notes of a minor chord separately. Leave a gap before a higher reply.",
      "0c2 2e2 4g3 9A3 de2",
    ],
  ],
  Reggae: [
    [
      "Try a one-drop. Leave beat one empty on the kick and play kick and rim together on beat three.",
      "k8 r8 h26ae",
    ],
    [
      "Come in just after beat one and let the low note breathe. Walk down into the next bar.",
      "2a5 8e3 cb2 ea2",
    ],
    [
      "Play a short chord on each ‘and’ between beats. Keep the downbeats clear.",
      "2c 2e 2a 6c 6e 6a ac ae aa ec ee ea",
    ],
    [
      "Chop a high pair of notes on the offbeats. Cut each chord off after one grid square.",
      "2e 2A 6e 6A ag aB eg eB",
    ],
  ],
  "R&B": [
    [
      "Keep the snare steady on two and four. Let a pair of quick kicks lead into beat three.",
      "k067b s4c h024679ae",
    ],
    [
      "Hold the root, then use a quick pair of rising notes to lead into the next long tone.",
      "0a5 6b 7c 8e5 dg ea2",
    ],
    [
      "Spread a minor ninth chord across the keyboard and shift the top note before beat four.",
      "0a7 0e7 0g7 0B7 8c7 8g7 8A7 8E7",
    ],
    [
      "Wait for the snare on two, then answer with a quick climb and a long high note.",
      "5e 6g 7A4 cB dA2",
    ],
  ],
  "Boom bap": [
    [
      "Put a firm snare on two and four. Drop a second kick just before beat three.",
      "k078a s4c h02468ace",
    ],
    [
      "Follow the kick with a low root, then jump up an octave on beat three.",
      "0a4 7e 8A2 aa3",
    ],
    [
      "Try two clipped chords like a chopped sample. Repeat the first one a step early.",
      "0a2 0c2 0e2 7a2 7c2 7e2 bc2 be2 bg2",
    ],
    [
      "Play a short bluesy phrase, leave space, then repeat it with a higher ending.",
      "0a2 2c 3d2 8a2 ac be2 ea",
    ],
  ],
  Reggaeton: [
    [
      "Keep a kick on every beat. Put a snare just before beat two and halfway to beat three, then repeat.",
      "k048c s36be h28a",
    ],
    [
      "Anchor beats one and three with long low notes. Add a short pickup before each.",
      "0a5 6e2 8a5 eg2",
    ],
    [
      "Place bright chord stabs between the kicks to echo the snare rhythm.",
      "3c 3e 3g 6c 6e 6g ba bc be ea ec ee",
    ],
    [
      "Pick a high note twice, then drop to a longer low note. Repeat with a new high note.",
      "2A 3A 5e3 aB bB dc3",
    ],
  ],
  Afrobeats: [
    [
      "Let the rim and kick trade places. Keep a few offbeat hats moving between them.",
      "k07a r36c h0258abe",
    ],
    [
      "Use a short pickup into beat three and leave room after the downbeat.",
      "0a3 5e 7g 8A3 ce2 fb",
    ],
    [
      "Answer the drums with a pair of short chords, then delay the next pair by one step.",
      "2a 2c 2e 5a 5c 5e bc be bg ec ee eg",
    ],
    [
      "Interlock two high notes with a lower reply. Skip a few steps so the drums poke through.",
      "1e 3A 5e2 8g aB de2",
    ],
  ],
  Funk: [
    [
      "Land hard on beat one. Slip a kick into the last sixteenth before beat three and open the hat near the end.",
      "k0378b s4c h02468ac oe",
    ],
    [
      "Alternate short low notes with octave pops. Leave a square of silence after each pop.",
      "0a2 3A 5a 7e 8a2 bA de fa",
    ],
    [
      "Play tight two-note stabs just after the beat. Vary the last stab to answer the bass.",
      "1c 1g 4c 4g 7c 7g 9c 9g dd dA",
    ],
    [
      "Use one-square chord chops. Put two back to back, then let the groove breathe.",
      "2e 2g 3e 3g 6e 6g 9g 9B ae aA ee eA",
    ],
  ],
  "Indie pop": [
    [
      "Keep steady eighth-note hats. Open the last one to lift the next bar.",
      "k06a s4c h02468ac oe",
    ],
    [
      "Play two even pulses on the root, then change notes a little early.",
      "0a3 4a2 7c4 ce3",
    ],
    [
      "Break a chord into a low, middle and high note. Repeat with a different top note.",
      "0a2 2c2 4e2 6c2 8a2 ac2 cg2 ec2",
    ],
    [
      "Repeat a chiming high note over a changing lower note. Let each pair ring.",
      "0c4 0A4 4e4 4A4 8g4 8A4 ce4 cA4",
    ],
  ],
  Synthwave: [
    [
      "Keep the kick steady and stack a clap with the snare on beats two and four.",
      "k048c s4c c4c h26ae",
    ],
    [
      "Alternate low and high roots in even eighth notes. Change the root halfway through.",
      "0a2 2A2 4a2 6A2 8c2 aC2 cc2 eC2",
    ],
    [
      "Cycle through four chord tones in even sixteenths for a pulsing arpeggio.",
      "0a 1c 2e 3A 4a 5c 6e 7A 8c 9e ag bC cc de eg fC",
    ],
    [
      "Hold a high note across two beats, then descend in wider steps.",
      "0C8 8A4 cg4",
    ],
  ],
  Disco: [
    [
      "Put the kick on every beat and an open hat halfway between kicks. Close it on the next kick.",
      "k048c s4c h048c o26ae",
    ],
    [
      "Bounce between octaves on the eighth notes. Use a short walk up at the end.",
      "0a2 2A 4a2 6A 8c2 aC cc2 ed fe",
    ],
    [
      "Play a bright chord just before beat two and repeat the accent before beat four.",
      "3c2 3e2 3g2 6c 6e 6g bc2 be2 bg2 ec ee eg",
    ],
    [
      "Chop on the offbeats and add one extra high chord before the bar turns around.",
      "2g 2C 6g 6C ae aA ee eA fg fC",
    ],
  ],
  House: [
    [
      "Start with four evenly spaced kicks, then put an open hat exactly between each pair.",
      "k048c c4c o26ae",
    ],
    [
      "Leave each kick clear. Put a short bass pulse halfway to the next kick.",
      "2a2 6a2 ae2 eg2",
    ],
    [
      "Play short minor chords between the kicks and anticipate the last beat by one step.",
      "2a2 2c2 2e2 6a 6c 6e ba2 bc2 be2 ea ec ee",
    ],
    [
      "Echo the offbeat hats with high clipped notes. Change the last pitch for a turnaround.",
      "2A 6A aA eC",
    ],
  ],
  "UK garage": [
    [
      "Skip the kick on beat two. Use a late hat and a kick just before beat three for a two-step bounce.",
      "k07a s4c h0369be",
    ],
    [
      "Drop a low note after the first kick, then answer it with a quick octave jump.",
      "1a4 7e2 aA2 da3",
    ],
    [
      "Push the first chord late by one square. Alternate a short stab and a longer answer.",
      "1a 1c 1g 6a2 6c2 6g2 9c 9e 9A ec2 ee2 eA2",
    ],
    [
      "Use short high doubles on uneven steps. Let the last note spill into beat four.",
      "3A 4C 7g 9A bE3",
    ],
  ],
  Techno: [
    [
      "Keep a relentless kick on all four beats. Move a rim hit through groups of three steps.",
      "k048c h26ae r0369cf",
    ],
    [
      "Repeat a single low note just behind each kick. Trim each pulse to leave a gap.",
      "1a2 5a2 9a2 da2",
    ],
    [
      "Repeat a three-step figure against the four-beat grid so its accent keeps shifting.",
      "0a 3e 6a 9e ca fe",
    ],
    [
      "Alternate two sharp notes in a mechanical pulse. Break the pattern only at the end.",
      "1e 3g 5e 7g 9e bg de fA",
    ],
  ],
  Trap: [
    [
      "Put the snare on beat three for half-time. Double the hat speed just before it.",
      "k06bd s8 h0245678ace",
    ],
    [
      "Sustain a deep root and leave room for the snare. Add a quick octave jump near the end.",
      "0a7 9c3 dA ea2",
    ],
    [
      "Try a dark, widely spaced chord. Add a high note after the snare rather than filling every beat.",
      "0a8 0e8 0C8 9B2 bA4",
    ],
    [
      "Pick a sparse descending line. Repeat the last note twice in quick succession.",
      "0E3 5C3 9A3 de ee",
    ],
  ],
  "Indie rock": [
    [
      "Use a driving backbeat and double the kick just before beat four.",
      "k08ab s4c h02468ac oe",
    ],
    [
      "Drive steady eighth notes under the lead line. Walk up to the next root in the last two steps.",
      "0a2 2a2 4a2 6a2 8c2 ac2 cc2 ed fe",
    ],
    [
      "Let a pair of midrange notes ring while the top voice changes every beat.",
      "0a8 0e8 0A4 4B4 8c8 8g8 8C4 cB4",
    ],
    [
      "Strum a two-note power chord, then hit the next chord one square before beat three.",
      "0a3 0e3 4a2 4e2 7c4 7g4 cc3 cg3",
    ],
  ],
  "Pop punk": [
    [
      "Drive eighth-note hats over a punchy backbeat. Add a double kick leading into beat three.",
      "k0678a s4c h02468ace",
    ],
    [
      "Push even eighths, switching roots on beat three. Clip the final note for a breath.",
      "0a2 2a2 4a2 6a2 8f2 af2 cf2 ef",
    ],
    [
      "Double the backbeat with short high chords. Let the final chord ring longer.",
      "4c2 4e2 4A2 cc4 cf4 cA4",
    ],
    [
      "Alternate short low power chords with a ringing accent on beats two and four.",
      "0a 0e 2a 2e 4a4 4e4 8c 8g ac ag cc4 cg4",
    ],
  ],
  Jungle: [
    [
      "Break up the beat with a quick snare double and an unexpected kick after beat three.",
      "k039e s47bc h0268adf",
    ],
    [
      "Use a long low note against the busy drums. Answer with a shorter note an octave up.",
      "0a7 9A3 de2",
    ],
    [
      "Leave gaps for the breakbeat. Drop a chord on one and a shorter reply just after three.",
      "0a4 0c4 0g4 9c2 9e2 9A2",
    ],
    [
      "Use a short sliding-sounding run of adjacent pitches, then hold the landing note.",
      "2e 3f 4g4 bA3",
    ],
  ],
  "Drum & bass": [
    [
      "Try kicks on squares one and eleven with snares on five and thirteen. Fill the gaps with hats.",
      "k0a s4c h02468ace",
    ],
    [
      "Hold a low root through the first snare. Attack the next note with the second kick.",
      "0a7 ae4 eg2",
    ],
    [
      "Hold a wide chord against the fast drums and add a bright high accent near the end.",
      "0a8 0e8 0g8 8c8 8g8 bC3",
    ],
    [
      "Pick a fast call in the first half and answer with a long high note over the second kick.",
      "0e 2g 3A2 6g aC5",
    ],
  ],
  Freestyle: [
    [
      "Try a kick on one and three with a snare on two and four.",
      "k08 s4c h26ae",
    ],
    ["Hold a low note, then jump to its fifth halfway through.", "0a6 8e6"],
    [
      "Play three notes together, then move the whole shape up.",
      "0a6 0c6 0e6 8c6 8e6 8g6",
    ],
    [
      "Pick a chord one note at a time. End on a higher note.",
      "0a3 4c3 8e3 cA4",
    ],
  ],
};

export function example(genre: string, bpm: number, index: number) {
  const known = Object.hasOwn(styles, genre);
  const [tip, pattern] = (known ? styles[genre] : styles.Freestyle)[index];
  const notes: Note[] = [];
  for (const token of pattern.split(" ")) {
    if (!index) {
      const pitch = "kshorc".indexOf(token[0]);
      for (const step of token.slice(1))
        notes.push({
          step: parseInt(step, 16),
          pitch: [0, 1, 3, 4, 9, 2][pitch],
          length: 1,
        });
    } else {
      const degree = token[1];
      const base = [0, 33, 57, 57][index];
      const pitch =
        base +
        [0, 2, 3, 5, 7, 8, 10]["abcdefg".indexOf(degree.toLowerCase())] +
        (degree === degree.toUpperCase() ? 12 : 0);
      notes.push({
        step: parseInt(token[0], 16),
        pitch,
        length: Number(token.slice(2) || 1),
      });
    }
  }
  const song: Song = {
    bars: 1,
    bpm,
    tracks: [0, 1, 2, 3].map((i) => ({
      notes: i === index ? notes : [],
      preset: 0,
      volume: 75,
      mute: false,
      solo: false,
    })),
  };
  return { tip, song, notes, known };
}
