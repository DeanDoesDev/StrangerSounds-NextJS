import fs from "node:fs/promises";
import path from "node:path";

const repo = "facebookincubator/Meta-open-sound";
const raw = `https://raw.githubusercontent.com/${repo}/main/`;
const destination = path.join(
  process.cwd(),
  "public",
  "sounds",
  "meta"
);

const instruments = [
  {
    id: "meta-electric-bass",
    folder: "bass",
    filter: /_Finger_/i,
    spacing: 2,
  },
  {
    id: "meta-piano",
    folder: "piano",
    filter: /_Vel03_/i,
    spacing: 3,
  },
  {
    id: "meta-steel-guitar",
    folder: "steel",
    filter: /_Vel02_/i,
    spacing: 2,
  },
  {
    id: "meta-nylon-guitar",
    folder: "nylon",
    filter: /_Vel01Finger_/i,
    spacing: 2,
  },
];

function midi(note) {
  const match = note.match(/^([A-G])([#bs♯♭]?)(-?\d+)$/i);
  if (!match) return null;

  const [, letter, accidental, octave] = match;

  const pitches = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11,
  };

  const adjustment = ["#", "s", "♯"].includes(accidental)
    ? 1
    : ["b", "♭"].includes(accidental)
      ? -1
      : 0;

  return (
    (Number(octave) + 1) * 12 +
    pitches[letter.toUpperCase()] +
    adjustment
  );
}

async function download(url, file) {
  try {
    await fs.access(file);
    return;
  } catch {}

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`${response.status}: ${url}`);
  }

  await fs.writeFile(
    file,
    Buffer.from(await response.arrayBuffer())
  );
}

async function main() {
  await fs.mkdir(destination, { recursive: true });

  const response = await fetch(
    `https://api.github.com/repos/${repo}/git/trees/main?recursive=1`
  );

  if (!response.ok) {
    throw new Error("Could not retrieve Meta sample list");
  }

  const { tree, truncated } = await response.json();

  if (truncated) {
    throw new Error("GitHub returned an incomplete file list");
  }

  const manifest = {};

  for (const instrument of instruments) {
    const directory =
      `systems/instruments/${instrument.id}/ogg/`;

    const candidates = tree.filter(
      (file) =>
        file.path.startsWith(directory) &&
        file.path.endsWith(".ogg") &&
        instrument.filter.test(file.path)
    );

    const notes = new Map();

    for (const file of candidates) {
      const filename = path.basename(file.path);

      const match = filename.match(
        /_([A-G][#bs♯♭]?-?\d+)_\d+\.ogg$/i
      );

      if (!match) continue;

      const pitch = midi(match[1]);

      if (pitch !== null && !notes.has(pitch)) {
        notes.set(pitch, file.path);
      }
    }

    const sorted = [...notes.keys()].sort((a, b) => a - b);

    if (!sorted.length) {
      throw new Error(
        `No matching samples for ${instrument.id}`
      );
    }

    const selected = sorted.filter(
      (pitch, index) =>
        index % instrument.spacing === 0 ||
        index === sorted.length - 1
    );

    const folder = path.join(
      destination,
      instrument.folder
    );

    await fs.mkdir(folder, { recursive: true });

    manifest[instrument.folder] = [];

    console.log(
      `\nDownloading ${instrument.folder}: ${selected.length} samples`
    );

    for (const pitch of selected) {
      const source = notes.get(pitch);

      await download(
        raw + source.split("/").map(encodeURIComponent).join("/"),
        path.join(folder, `${pitch}.ogg`)
      );

      manifest[instrument.folder].push(pitch);

      console.log(`Downloaded ${instrument.folder}/${pitch}.ogg`);
    }
  }

  await fs.writeFile(
    path.join(destination, "manifest.json"),
    JSON.stringify(manifest, null, 2)
  );

  console.log("\nAll Meta instruments downloaded!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});