import { getSeason } from "./seasons.js";

// The CLI sets BUDDY_FORGE_SEASON before it loads the Ink UI.
export const SEASON = getSeason(process.env.BUDDY_FORGE_SEASON || undefined);
const BUDDY_DATA = SEASON.data;

export const RARITY_COLORS = {
  common: "white",
  uncommon: "green",
  rare: "blue",
  epic: "magenta",
  legendary: "yellow",
};

export const RARITY_LABELS = {
  common: "★",
  uncommon: "★★",
  rare: "★★★",
  epic: "★★★★",
  legendary: "★★★★★",
};

export function createPreviewBones(target, data = BUDDY_DATA) {
  return {
    rarity: target.rarity ?? "legendary",
    species: target.species ?? data.species[0],
    eye: target.eye ?? data.eyes[0],
    hat: target.rarity === "common" ? "none" : target.hat ?? "none",
    shiny: Boolean(target.shiny),
    stats: Object.fromEntries(data.statNames.map((name) => [name, 50])),
  };
}

// Winter hats sit on the row just above the body's top row, centred on it.
function placeHatAboveBody(lines, art) {
  const top = lines.findIndex(line => line.trim());
  if (top <= 0) return;
  const row = lines[top];
  const first = row.search(/\S/);
  const last = row.trimEnd().length - 1;
  const start = Math.max(0, Math.round((first + last + 1 - art.length) / 2));
  lines[top - 1] = `${" ".repeat(start)}${art}`.padEnd(row.length, " ");
}

export function renderSprite(data, bones, frame = 0) {
  const frames = data.bodies[bones.species];
  const body = frames[frame % frames.length].map((line) =>
    line.replaceAll("{E}", bones.eye),
  );
  const lines = [...body];
  if (bones.hat !== "none" && data.hatPlacement === "aboveBody") {
    placeHatAboveBody(lines, data.hatArt[bones.hat]);
  } else if (bones.hat !== "none" && !lines[0].trim()) {
    lines[0] = data.hatLines[bones.hat];
  }
  if (!lines[0].trim() && frames.every((f) => !f[0].trim())) {
    lines.shift();
  }
  return lines;
}

export { BUDDY_DATA };
