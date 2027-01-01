import { bassBanks, pianoBanks } from "./keyBanks.mjs";
// IDs are persisted. Append new kits without reordering these.
export const kitNames = [
  "Classic 808",
  "Warehouse",
  "Dusty kit",
  "Studio Acoustic",
  "Heavy Rock",
  "Vintage Machine",
  "Dusty Lo-Fi",
  "World Percussion",
  "Jazz brushes",
  "Latin studio",
  "Industrial",
  "Drum & bass",
  "Toy kit",
];
export const worldRows = [
  "Cajón",
  "Darbuka",
  "Clap",
  "Muted conga",
  "Bongo",
  "Castanets",
  "High conga",
  "Conga",
  "Low conga",
  "Claves",
  "Crash",
  "Ride",
  "Ride bell",
  "Maracas",
  "Cowbell",
  "Tambourine",
];
export const hasTakes = (kit) => [3, 4, 6, 7].includes(kit);
export const takeCount = (kit, row) =>
  hasTakes(kit) && row !== 14 && (row !== 9 || kit === 7) ? 3 : 1;
export function validSound(track, part) {
  const { preset, roundRobin } = part ?? {};
  return (
    Number.isInteger(preset) &&
    preset >= 0 &&
    preset <
      [kitNames.length, 3 + bassBanks.length, 3 + pianoBanks.length, 15][
        track
      ] &&
    (roundRobin === undefined ||
      roundRobin === false ||
      (roundRobin === true && track === 0 && hasTakes(preset)))
  );
}
