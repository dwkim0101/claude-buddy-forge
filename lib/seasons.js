import APRIL_DATA from "./buddy-catalog.js";
import WINTER_DATA from "./winter-catalog.js";

// Each season rolls its buddy from (account UUID + salt) with mulberry32, in
// the order rarity → species → eye → hat → shiny → stats. Seasons differ in
// the salt baked into the Claude Code binary, the hash that turns the input
// into a seed, and the catalog the picks come from.
export const SEASONS = {
  winter: {
    id: "winter",
    label: "Winter 2026",
    originalSalt: "friend-2026-1201-11294",
    // Claude Code 2.1.341+ seeds the winter buddy with 32-bit FNV-1a,
    // not Bun.hash(), so no Bun runtime is needed for this season.
    hash: "fnv1a",
    data: WINTER_DATA,
  },
  april: {
    id: "april",
    label: "April 2026",
    originalSalt: "friend-2026-401",
    hash: "wyhash",
    data: APRIL_DATA,
  },
};

export const DEFAULT_SEASON = "winter";

export function getSeason(id = DEFAULT_SEASON) {
  const season = SEASONS[id];
  if (!season) {
    throw new Error(`Unknown season: ${id} (choose ${Object.keys(SEASONS).join(" or ")})`);
  }
  return season;
}
