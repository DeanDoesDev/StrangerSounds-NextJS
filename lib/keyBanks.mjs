// Presets 0–2 retain their previous sounds. Append new banks in ID order.
export const bassBanks = [
  {
    name: "Clean finger",
    folder: "finger",
    roots: [28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39],
  },
  {
    name: "Pick bass",
    folder: "pick",
    roots: [28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40],
  },
  {
    name: "Slap bass",
    folder: "slap",
    roots: [28, 30, 32, 35, 36, 39, 41, 43, 48],
  },
  {
    name: "Aggressive pick",
    folder: "drive",
    roots: [28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40],
  },
  { name: "Fretless", folder: "fretless", roots: [28, 31, 34, 38, 44, 48, 62] },
  { name: "Velvet sub", folder: "velvet", roots: [24, 30, 36, 42, 48, 54] },
  { name: "Rubber bass", folder: "rubber", roots: [24, 30, 36, 42, 48, 54] },
  { name: "Upright bass", folder: "upright-bass", roots: [25, 31, 37, 43, 49] },
  { name: "Palm mute", folder: "palm-mute", roots: [25, 31, 37, 43, 49] },
  { name: "Pulse bass", folder: "pulse-bass", roots: [25, 31, 37, 43, 49] },
  { name: "Fuzz stack", folder: "fuzz-stack", roots: [25, 31, 37, 43, 49] },
  {
    name: "Acoustic bass",
    folder: "acoustic-bass",
    roots: [25, 31, 37, 43, 49],
  },
];
export const pianoBanks = [
  {
    name: "Bright grand",
    folder: "bright",
    roots: [
      24, 27, 33, 36, 39, 45, 48, 52, 56, 60, 64, 68, 72, 76, 80, 84, 87, 93,
      96, 99,
    ],
  },
  {
    name: "Soft grand",
    folder: "soft",
    roots: [
      24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 68, 72, 76, 80, 84, 88, 92,
      96, 100,
    ],
  },
  {
    name: "Studio upright",
    folder: "upright",
    roots: [
      24, 27, 33, 36, 39, 42, 48, 51, 57, 59, 63, 69, 72, 75, 81, 84, 87, 93,
      96, 99,
    ],
  },
  {
    name: "Rhodes",
    folder: "rhodes",
    roots: [24, 31, 36, 40, 48, 55, 60, 67, 72, 79, 84, 91, 96],
  },
  {
    name: "FM electric",
    folder: "fm",
    roots: [30, 36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96],
  },
  {
    name: "Honky-tonk",
    folder: "honky",
    roots: [
      24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 68, 72, 76, 80, 84, 88, 92,
      96, 99,
    ],
  },
  {
    name: "Glass mallets",
    folder: "glass",
    roots: [36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96],
  },
  {
    name: "Drawbar organ",
    folder: "organ",
    roots: [36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96],
  },
  {
    name: "Reed electric",
    folder: "reed-electric",
    roots: [36, 45, 54, 63, 72, 81, 90],
  },
  {
    name: "Harpsichord",
    folder: "harpsichord",
    roots: [36, 45, 54, 63, 72, 81, 90],
  },
  {
    name: "Chapel organ",
    folder: "chapel-organ",
    roots: [36, 45, 54, 63, 72, 81, 90],
  },
  {
    name: "Music box",
    folder: "music-box",
    roots: [36, 45, 54, 63, 72, 81, 90],
  },
  {
    name: "Cloud pad",
    folder: "cloud-pad",
    roots: [36, 45, 54, 63, 72, 81, 90],
  },
];
export function keyboardBank(track, preset) {
  if (track === 1) return bassBanks[preset - 3];
  if (track === 2) return pianoBanks[preset - 3];
}
