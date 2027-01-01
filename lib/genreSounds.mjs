import { validSound } from "./drumKits.mjs";

// Columns match the mixer order. The numbers are permanent preset IDs.
const catalog = new Map([
  [
    "Lo-fi",
    [
      [2, 6],
      [3, 7],
      [4, 5, 6],
      [4, 7, 9],
    ],
  ],
  [
    "Reggae",
    [
      [3, 6, 7],
      [0, 3, 7],
      [5, 6, 7],
      [3, 4, 8],
    ],
  ],
  [
    "R&B",
    [
      [0, 3, 6],
      [2, 3, 7],
      [4, 6, 7],
      [4, 6, 9],
    ],
  ],
  [
    "Boom bap",
    [
      [0, 2, 6],
      [0, 3, 7],
      [4, 5, 6],
      [3, 4, 9],
    ],
  ],
  [
    "Reggaeton",
    [
      [0, 5, 7],
      [2, 3],
      [3, 6, 7],
      [1, 2, 6],
    ],
  ],
  [
    "Afrobeats",
    [
      [3, 5, 7],
      [3, 5, 7],
      [3, 6, 7],
      [3, 7, 8],
    ],
  ],
  [
    "Funk",
    [
      [3, 5],
      [3, 5],
      [3, 6, 7],
      [3, 4, 8],
    ],
  ],
  [
    "Indie pop",
    [
      [3, 5, 6],
      [0, 3, 4],
      [3, 4, 5],
      [1, 6, 8],
    ],
  ],
  [
    "Synthwave",
    [
      [0, 1, 5],
      [1, 2],
      [1, 7],
      [0, 6],
    ],
  ],
  [
    "Disco",
    [
      [3, 5],
      [3, 4, 5],
      [3, 6, 7],
      [3, 5, 8],
    ],
  ],
  [
    "House",
    [
      [0, 1, 5],
      [2, 5],
      [3, 6, 7],
      [4, 6],
    ],
  ],
  [
    "UK garage",
    [
      [0, 1, 5],
      [1, 2],
      [1, 6, 7],
      [6, 7],
    ],
  ],
  [
    "Techno",
    [
      [0, 1, 5],
      [1, 2],
      [1, 2, 7],
      [0, 6],
    ],
  ],
  [
    "Trap",
    [
      [0, 5],
      [1, 2],
      [1, 4, 7],
      [5, 6, 7],
    ],
  ],
  [
    "Indie rock",
    [
      [3, 4],
      [3, 4, 6],
      [3, 5, 8],
      [0, 1, 8],
    ],
  ],
  [
    "Pop punk",
    [
      [3, 4],
      [4, 6],
      [3, 5],
      [0, 8],
    ],
  ],
  [
    "Jungle",
    [
      [1, 3, 6],
      [1, 2],
      [1, 6, 7],
      [4, 6, 7],
    ],
  ],
  [
    "Drum & bass",
    [
      [0, 1, 4],
      [1, 2, 6],
      [1, 4, 7],
      [5, 6],
    ],
  ],
]);
export function defaultSounds(genre) {
  return (
    catalog.get(genre) ?? [
      [3, 5, 6],
      [0, 3, 4],
      [3, 4, 6],
      [1, 4, 6, 8],
    ]
  );
}
export function validPools(pools) {
  return (
    Array.isArray(pools) &&
    pools.length === 4 &&
    pools.every(
      (pool, track) =>
        Array.isArray(pool) &&
        pool.length > 0 &&
        pool.length <= 32 &&
        new Set(pool).size === pool.length &&
        pool.every((preset) => validSound(track, { preset })),
    )
  );
}
