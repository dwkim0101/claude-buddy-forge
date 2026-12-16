#!/usr/bin/env node

// The April 2026 buddy is seeded with Bun.hash() (wyhash), which only Bun
// provides. Re-exec under Bun when available so Bun.hash() is accessible.
if (typeof globalThis.Bun === "undefined") {
  try {
    const { execFileSync: efs, spawnSync } = await import("node:child_process");
    const bunPath = efs("which", ["bun"], { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
    if (bunPath) {
      const r = spawnSync(bunPath, process.argv.slice(1), { stdio: "inherit" });
      process.exit(r.status ?? 1);
    }
  } catch {
    // Bun not found — continue under Node. The winter season does not need
    // Bun; the April season fails later with an install hint.
  }
}

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { execFileSync } from "node:child_process";
import { DEFAULT_SEASON, SEASONS, getSeason } from "../lib/seasons.js";

const DEFAULT_PROGRESS_EVERY = 500_000;
const DEFAULT_MAX_ATTEMPTS = 50_000_000;
const FORGE_HOME = process.env.CLAUDE_BUDDY_FORGE_HOME ?? path.join(os.homedir(), ".claude-buddy-forge");

function fail(message) {
  console.error(message);
  process.exit(1);
}

function usage() {
  console.log(`Claude Buddy Forge

Usage (every command takes --season winter|april, default ${DEFAULT_SEASON}):
  claude-buddy-forge guided
  claude-buddy-forge current
  claude-buddy-forge catalog
  claude-buddy-forge search --rarity legendary --shiny --species yeti --eye "◉" --hat earmuffs
  claude-buddy-forge apply --rarity legendary --shiny --species yeti --eye "◉" --hat earmuffs
  claude-buddy-forge apply --season april --rarity legendary --species dragon --hat tinyduck
  claude-buddy-forge restore           (undoes every season's patch)

Path flags:
  --launcher <path>
  --config <path>

Search flags:
  --rarity <common|uncommon|rare|epic|legendary>
  --shiny
  --species <name>
  --eye <symbol>
  --hat <name>          (run "catalog" to see the season's hats)
  --max-attempts <n>
  --progress-every <n>`);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const command = args[0] ?? "guided";
  const options = {
    season: process.env.BUDDY_FORGE_SEASON || DEFAULT_SEASON,
    launcherPath: undefined,
    configPath: undefined,
    rarity: undefined,
    shiny: false,
    species: undefined,
    eye: undefined,
    hat: undefined,
    maxAttempts: DEFAULT_MAX_ATTEMPTS,
    progressEvery: DEFAULT_PROGRESS_EVERY,
  };

  for (let i = 1; i < args.length; i += 1) {
    const token = args[i];
    switch (token) {
      case "--season":
        options.season = args[++i];
        break;
      case "--launcher":
        options.launcherPath = args[++i];
        break;
      case "--config":
        options.configPath = args[++i];
        break;
      case "--rarity":
        options.rarity = args[++i];
        break;
      case "--shiny":
        options.shiny = true;
        break;
      case "--species":
        options.species = args[++i];
        break;
      case "--eye":
        options.eye = args[++i];
        break;
      case "--hat":
        options.hat = args[++i];
        break;
      case "--max-attempts":
        options.maxAttempts = Number(args[++i]);
        break;
      case "--progress-every":
        options.progressEvery = Number(args[++i]);
        break;
      case "--help":
      case "-h":
        usage();
        process.exit(0);
        break;
      default:
        fail(`Unknown option: ${token}`);
    }
  }

  try {
    getSeason(options.season);
  } catch (error) {
    fail(error.message);
  }
  // The Ink UI reads the season from the environment when it loads.
  process.env.BUDDY_FORGE_SEASON = options.season;
  return { command, options };
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

/**
 * The April buddy's name and personality were kept in ~/.claude.json, so a
 * new April buddy needs that record cleared to hatch again. The winter buddy
 * keeps nothing that ties it to the old salt: its name comes from the roll.
 */
function resetHatch(configPath, season) {
  if (season.id === "april") clearCompanion(configPath);
}

function clearCompanion(configPath) {
  const config = readJson(configPath);
  delete config.companion;
  delete config.companionMuted;
  writeJson(configPath, config);
}

// The account a buddy is rolled for is the one logged in to this config.
// Claude Code reads $CLAUDE_CONFIG_DIR/.claude.json when that is set, which is
// how people keep a work (Team/Enterprise) login beside a personal one, so
// the forge must read the same file or it rolls for the wrong account.
function getConfigPath(explicitPath) {
  if (explicitPath) return explicitPath;
  const candidates = [
    process.env.CLAUDE_CONFIG_DIR && path.join(process.env.CLAUDE_CONFIG_DIR, ".claude.json"),
    path.join(os.homedir(), ".claude.json"),
    path.join(os.homedir(), ".claude", ".config.json"),
  ].filter(Boolean);
  const found = candidates.find(candidate => fs.existsSync(candidate));
  if (!found) fail("No Claude config file found. Pass --config.");
  return found;
}

function isBinaryFile(filePath) {
  const buf = Buffer.alloc(512);
  const fd = fs.openSync(filePath, "r");
  try {
    const bytesRead = fs.readSync(fd, buf, 0, 512, 0);
    for (let i = 0; i < bytesRead; i++) {
      if (buf[i] === 0) return true;
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

function containsAnyOriginalSalt(buf) {
  return Object.values(SEASONS).some(season => buf.includes(season.originalSalt));
}

// Backups and patch state live in FORGE_HOME, keyed by the launcher's real
// path. Claude Code's `claude` command is a symlink into a versions folder,
// and each auto-update points it at a new file: a backup kept next to the
// symlink would belong to an older version.
function storeKey(launcherPath) {
  return launcherPath.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+/, "");
}

function backupPathFor(launcherPath) {
  return path.join(FORGE_HOME, `${storeKey(launcherPath)}.orig`);
}

function statePathFor(launcherPath) {
  return path.join(FORGE_HOME, `${storeKey(launcherPath)}.json`);
}

// Backups made by forge 1.0.x sat next to the launcher (or next to the symlink).
function legacyBackupPaths(launcherPath) {
  return [...new Set([`${launcherPath}.buddy-orig.bak`])];
}

function readState(launcherPath) {
  const statePath = statePathFor(launcherPath);
  if (!fs.existsSync(statePath)) return { salts: {} };
  return readJson(statePath);
}

function writeState(launcherPath, state) {
  fs.mkdirSync(FORGE_HOME, { recursive: true });
  writeJson(statePathFor(launcherPath), state);
}

function hasBackup(launcherPath) {
  return fs.existsSync(backupPathFor(launcherPath)) ||
    legacyBackupPaths(launcherPath).some(candidate => fs.existsSync(candidate));
}

function detectLauncherPath(explicitPath) {
  const candidates = [];
  const push = value => {
    if (!value) return;
    if (!candidates.includes(value)) candidates.push(value);
  };

  push(explicitPath);
  push(process.env.CLAUDE_BIN);
  push(path.join(path.dirname(process.execPath), "claude"));

  try {
    push(execFileSync("/bin/zsh", ["-lc", "command -v claude"], { encoding: "utf8" }).trim());
  } catch {
    // Ignore and validate below.
  }

  for (const candidate of candidates) {
    if (!candidate || !fs.existsSync(candidate)) continue;
    try {
      const realPath = fs.realpathSync(candidate);
      if (hasBackup(realPath) || containsAnyOriginalSalt(fs.readFileSync(realPath))) {
        return realPath;
      }
    } catch {
      // Ignore inaccessible files and continue.
    }
  }

  fail("Could not locate a Claude launcher with a buddy salt marker. Pass --launcher.");
}

/** The untouched launcher, read from the backup or, before any patch, from the launcher itself. */
function readPristine(launcherPath) {
  const backupPath = backupPathFor(launcherPath);
  if (fs.existsSync(backupPath)) return fs.readFileSync(backupPath);

  const current = fs.readFileSync(launcherPath);
  for (const legacy of legacyBackupPaths(launcherPath)) {
    if (!fs.existsSync(legacy)) continue;
    const buf = fs.readFileSync(legacy);
    // A patch never changes the size, so a backup of another size is of another version.
    if (buf.length === current.length && containsAnyOriginalSalt(buf)) return buf;
  }
  return current;
}

function ensureBackup(launcherPath, pristine) {
  const backupPath = backupPathFor(launcherPath);
  if (fs.existsSync(backupPath)) return backupPath;
  fs.mkdirSync(FORGE_HOME, { recursive: true });
  fs.writeFileSync(backupPath, pristine);
  return backupPath;
}

/** The salt this season uses now: the patched one, or the original when unpatched. */
function detectSalt(launcherPath, season) {
  const state = readState(launcherPath);
  if (state.salts[season.id]) return state.salts[season.id];

  const current = fs.readFileSync(launcherPath);
  if (current.includes(season.originalSalt)) return season.originalSalt;

  // Patched by forge 1.0.x, which kept no state: read the bytes where the
  // original salt sits in the backup.
  const pristine = readPristine(launcherPath);
  const offset = pristine.indexOf(season.originalSalt);
  if (offset !== -1 && pristine.length === current.length) {
    return current.subarray(offset, offset + season.originalSalt.length).toString("utf8");
  }

  fail(
    `This Claude Code build has no ${season.label} buddy salt (${season.originalSalt}).\n` +
    "Update Claude Code, or pick another season with --season.",
  );
}

function replaceAll(buf, from, to) {
  const oldBytes = Buffer.from(from, "utf8");
  const newBytes = Buffer.from(to, "utf8");
  if (oldBytes.length !== newBytes.length) {
    fail(`Salt length mismatch: ${from} (${oldBytes.length} bytes) vs ${to} (${newBytes.length} bytes).`);
  }
  let count = 0;
  let idx = buf.indexOf(oldBytes);
  while (idx !== -1) {
    newBytes.copy(buf, idx);
    count += 1;
    idx = buf.indexOf(oldBytes, idx + newBytes.length);
  }
  return count;
}

function resign(launcherPath) {
  if (!isBinaryFile(launcherPath)) return;
  // macOS kills a modified binary unless it is signed again (ad hoc is enough).
  try {
    execFileSync("codesign", ["--remove-signature", launcherPath], { stdio: "ignore" });
    execFileSync("codesign", ["-s", "-", launcherPath], { stdio: "ignore" });
  } catch {
    // codesign is missing on Linux, where an unsigned binary still runs.
  }
}

/**
 * Writes the launcher as the pristine copy with every season's chosen salt in
 * place. Salts are replaced byte for byte, so the file size never changes.
 */
function patchLauncher(launcherPath, season, nextSalt) {
  const pristine = readPristine(launcherPath);
  if (season.id === "april" && pristine.includes(SEASONS.winter.originalSalt)) {
    // Checked on 2.1.348: with the April salt patched, the April card was unchanged.
    console.error(
      `${c.yellow}⚠ This Claude Code build draws the April buddy from the seed kept in ` +
      `~/.claude/cc-plugin-buddy/buddies.json, so the April salt patch will not change it.${c.reset}`,
    );
  }
  if (!pristine.includes(season.originalSalt)) {
    fail(
      `This Claude Code build has no ${season.label} buddy salt (${season.originalSalt}).\n` +
      "Update Claude Code, or pick another season with --season.",
    );
  }

  // Keep what other seasons were patched to, including patches from forge 1.0.x.
  const state = readState(launcherPath);
  for (const other of Object.values(SEASONS)) {
    if (other.id === season.id || state.salts[other.id] || !pristine.includes(other.originalSalt)) continue;
    const current = detectSalt(launcherPath, other);
    if (current !== other.originalSalt) state.salts[other.id] = current;
  }
  const currentSalt = detectSalt(launcherPath, season);
  state.salts[season.id] = nextSalt;

  const backupPath = ensureBackup(launcherPath, pristine);
  const next = Buffer.from(pristine);
  for (const [id, salt] of Object.entries(state.salts)) {
    if (replaceAll(next, SEASONS[id].originalSalt, salt) === 0) {
      fail(`Failed to locate the ${SEASONS[id].label} salt in the launcher.`);
    }
  }

  // Write a new file and rename it over the launcher, so a running Claude
  // Code keeps its own copy and never sees a half-written file.
  const tempPath = `${launcherPath}.buddy-forge-tmp`;
  fs.writeFileSync(tempPath, next, { mode: 0o755 });
  resign(tempPath);
  fs.renameSync(tempPath, launcherPath);
  writeState(launcherPath, state);

  return { currentSalt, backupPath };
}

function restoreLauncher(launcherPath) {
  if (!hasBackup(launcherPath)) fail(`No backup found for ${launcherPath}.`);
  const pristine = readPristine(launcherPath);
  const tempPath = `${launcherPath}.buddy-forge-tmp`;
  // The pristine copy still carries Anthropic's own signature: no re-signing.
  fs.writeFileSync(tempPath, pristine, { mode: 0o755 });
  fs.renameSync(tempPath, launcherPath);
  fs.rmSync(statePathFor(launcherPath), { force: true });
  return backupPathFor(launcherPath);
}

const SHARED_BINARY_NOTE =
  "The patch is in the Claude Code binary, which every login on this computer shares, " +
  "but a buddy is rolled per account: another login (a work account in CLAUDE_CONFIG_DIR, say) " +
  "gets a different buddy from the same salt. Run the forge with that login's --config to see or pick its buddy.";

function describeAccount(config, configPath) {
  return { configPath, plan: config.oauthAccount?.organizationType ?? (config.oauthAccount ? "unknown" : "not logged in") };
}

// Claude Code 2.1.348 has no /buddy command at all on a Claude Team login
// ("Unknown command: /buddy"). Enterprise is untested, but the docs list
// Pro, Max and Ultra plans only.
const PLANS_WITHOUT_BUDDY = new Set(["claude_team", "claude_enterprise"]);

function warnIfNoBuddy(config, configPath) {
  const plan = config.oauthAccount?.organizationType;
  if (!PLANS_WITHOUT_BUDDY.has(plan)) return;
  console.error(
    `${c.yellow}⚠ The login in ${configPath} is on a ${plan} plan, where Claude Code offers no /buddy.\n` +
    `  Patching cannot make one appear there. Buddies come with Pro, Max and Ultra plans.${c.reset}`,
  );
}

function getUserId(config) {
  const id = config.oauthAccount?.accountUuid ?? config.userID ?? null;
  if (!id) {
    fail(
      "Could not detect your Claude account ID.\n" +
      "You must log in to Claude Code at least once before using this tool.\n" +
      "  Run: claude  (and complete login)\n" +
      "  Then try claude-buddy-forge again."
    );
  }
  return id;
}

function fnv1a(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function hashString(value, season) {
  if (season.hash === "fnv1a") return fnv1a(value);

  // wyhash: Claude Code's own Bun.hash(). The re-exec block at the top of
  // this file runs the forge under Bun whenever Bun is installed.
  if (typeof globalThis.Bun === "undefined") {
    fail(
      `The ${season.label} buddy is computed with Bun.hash(), which needs the Bun runtime.\n` +
      "Install Bun: curl -fsSL https://bun.sh/install | bash",
    );
  }
  return Number(BigInt(Bun.hash(value)) & 0xffffffffn);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, values) {
  return values[Math.floor(rng() * values.length)];
}

function rollRarity(rng, data) {
  const total = Object.values(data.rarityWeights).reduce((sum, value) => sum + value, 0);
  let roll = rng() * total;
  for (const rarity of data.rarities) {
    roll -= data.rarityWeights[rarity];
    if (roll < 0) return rarity;
  }
  return "common";
}

const RARITY_FLOOR = {
  common: 5,
  uncommon: 15,
  rare: 25,
  epic: 35,
  legendary: 50,
};

function rollStats(rng, rarity, data) {
  const floor = RARITY_FLOOR[rarity];
  const peak = pick(rng, data.statNames);
  let dump = pick(rng, data.statNames);
  while (dump === peak) dump = pick(rng, data.statNames);

  const stats = {};
  for (const name of data.statNames) {
    if (name === peak) {
      stats[name] = Math.min(100, floor + 50 + Math.floor(rng() * 30));
    } else if (name === dump) {
      stats[name] = Math.max(1, floor - 10 + Math.floor(rng() * 15));
    } else {
      stats[name] = floor + Math.floor(rng() * 40);
    }
  }
  return stats;
}

function rollWithSalt(userId, salt, season) {
  const data = season.data;
  const rng = mulberry32(hashString(userId + salt, season));
  const rarity = rollRarity(rng, data);
  return {
    salt,
    rarity,
    species: pick(rng, data.species),
    eye: pick(rng, data.eyes),
    hat: rarity === "common" ? "none" : pick(rng, data.hats),
    shiny: rng() < 0.01,
    stats: rollStats(rng, rarity, data),
  };
}

function createPreviewBones(target, data) {
  return {
    rarity: target.rarity ?? "legendary",
    species: target.species ?? data.species[0],
    eye: target.eye ?? data.eyes[0],
    hat: target.rarity === "common" ? "none" : target.hat ?? "none",
    shiny: Boolean(target.shiny),
    stats: Object.fromEntries(data.statNames.map(name => [name, 50])),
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

function renderSprite(data, bones, frame = 0) {
  const frames = data.bodies[bones.species];
  const body = frames[frame % frames.length].map(line => line.replaceAll("{E}", bones.eye));
  const lines = [...body];
  if (bones.hat !== "none" && data.hatPlacement === "aboveBody") {
    placeHatAboveBody(lines, data.hatArt[bones.hat]);
  } else if (bones.hat !== "none" && !lines[0].trim()) {
    lines[0] = data.hatLines[bones.hat];
  }
  if (!lines[0].trim() && frames.every(spriteFrame => !spriteFrame[0].trim())) {
    lines.shift();
  }
  return lines;
}

function renderPreviewStrip(data, bones) {
  const frameCount = data.bodies[bones.species].length;
  const rendered = Array.from({ length: frameCount }, (_, index) => renderSprite(data, bones, index));
  const maxHeight = Math.max(...rendered.map(lines => lines.length));

  const padded = rendered.map(lines => {
    const width = Math.max(...lines.map(line => line.length));
    return Array.from({ length: maxHeight }, (_, rowIndex) => (lines[rowIndex] ?? "").padEnd(width, " "));
  });

  return Array.from({ length: maxHeight }, (_, rowIndex) => padded.map(lines => lines[rowIndex]).join("   "));
}

function printPreview(title, data, target) {
  const bones = createPreviewBones(target, data);
  console.log(`\n${title}`);
  console.log(`rarity=${bones.rarity} shiny=${bones.shiny ? "yes" : "no"} species=${bones.species} eye=${bones.eye} hat=${bones.hat}`);
  for (const line of renderPreviewStrip(data, bones)) {
    console.log(line);
  }
}

function isMatch(result, target) {
  if (target.rarity && result.rarity !== target.rarity) return false;
  if (target.shiny && result.shiny !== true) return false;
  if (target.species && result.species !== target.species) return false;
  if (target.eye && result.eye !== target.eye) return false;
  if (target.hat) {
    if (result.rarity === "common" && target.hat !== "none") return false;
    if (result.hat !== target.hat) return false;
  }
  return true;
}

function formatProbability(probability) {
  if (probability === 0) return "impossible";
  if (probability >= 0.01) return `${(probability * 100).toFixed(4)}%`;
  return `${probability.toExponential(4)} (${Math.round(1 / probability).toLocaleString()} tries expected)`;
}

function estimateProbability(target, data) {
  let probability = 1;

  if (target.rarity) {
    probability *= data.rarityWeights[target.rarity] / 100;
  }
  if (target.shiny) {
    probability *= 0.01;
  }
  if (target.species) {
    probability *= 1 / data.species.length;
  }
  if (target.eye) {
    probability *= 1 / data.eyes.length;
  }
  if (target.hat) {
    if (target.rarity === "common") {
      probability *= target.hat === "none" ? 1 : 0;
    } else {
      probability *= 1 / data.hats.length;
    }
  }

  return probability;
}

// ANSI helpers for pretty output
const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
  green: "\x1b[32m",
  magenta: "\x1b[35m",
  red: "\x1b[31m",
  gray: "\x1b[90m",
  white: "\x1b[37m",
  blue: "\x1b[34m",
  inverse: "\x1b[7m",
};

const RARITY_ANSI = {
  common: c.white,
  uncommon: c.green,
  rare: c.blue,
  epic: c.magenta,
  legendary: c.yellow,
};

const SPINNERS = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

function findTarget(userId, target, season, options) {
  const saltLength = season.originalSalt.length;
  const startedAt = Date.now();
  const isTTY = process.stderr.isTTY;

  for (let attempts = 1; attempts <= options.maxAttempts; attempts += 1) {
    const salt = crypto.randomBytes(Math.ceil(saltLength / 2)).toString("hex").slice(0, saltLength);
    const result = rollWithSalt(userId, salt, season);
    if (isMatch(result, target)) {
      if (isTTY) process.stderr.write("\x1b[2K\r");
      return { ...result, attempts, elapsedMs: Date.now() - startedAt };
    }

    if (attempts % options.progressEvery === 0) {
      const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
      if (isTTY) {
        const spin = SPINNERS[Math.floor(attempts / options.progressEvery) % SPINNERS.length];
        const pct = ((attempts / options.maxAttempts) * 100).toFixed(1);
        const bar = "█".repeat(Math.floor(pct / 5)) + "░".repeat(20 - Math.floor(pct / 5));
        process.stderr.write(
          `\x1b[2K\r  ${c.cyan}${spin}${c.reset} ${c.gray}${bar}${c.reset} ${c.white}${attempts.toLocaleString()}${c.reset}${c.gray} salts │ ${elapsed}s │ ${pct}%${c.reset}`
        );
      } else {
        console.error(`searched ${attempts.toLocaleString()} salts in ${elapsed}s...`);
      }
    }
  }

  if (isTTY) process.stderr.write("\x1b[2K\r");
  return null;
}

function assertTarget(target, data) {
  const activeCriteria = [
    target.rarity,
    target.shiny ? "shiny" : undefined,
    target.species,
    target.eye,
    target.hat,
  ].filter(Boolean);

  if (activeCriteria.length === 0) {
    fail("Provide at least one search criterion.");
  }
  if (target.rarity && !data.rarities.includes(target.rarity)) {
    fail(`Invalid rarity: ${target.rarity}`);
  }
  if (target.species && !data.species.includes(target.species)) {
    fail(`Invalid species: ${target.species} (choose from ${data.species.join(", ")})`);
  }
  if (target.eye && !data.eyes.includes(target.eye)) {
    fail(`Invalid eye: ${target.eye}`);
  }
  if (target.hat && !data.hats.includes(target.hat)) {
    fail(`Invalid hat: ${target.hat}`);
  }
  if (target.rarity === "common" && target.hat && target.hat !== "none") {
    fail("Common buddies cannot use a non-none hat target.");
  }
}

function printSpeciesCatalog(data, rarity = "legendary") {
  console.log("\nSpecies catalog:\n");
  data.species.forEach((species, index) => {
    const bones = createPreviewBones({ rarity, species, eye: data.eyes[0], hat: "none", shiny: false }, data);
    console.log(`${index + 1}. ${species}`);
    for (const line of renderSprite(data, bones, 0)) {
      console.log(`   ${line}`);
    }
    console.log("");
  });
}

async function askLine(rl, label, defaultValue) {
  const suffix = defaultValue ? ` [${defaultValue}]` : "";
  const answer = (await rl.question(`${label}${suffix}: `)).trim();
  return answer || defaultValue;
}

async function askYesNo(rl, label, defaultValue = true) {
  const suffix = defaultValue ? " [Y/n]" : " [y/N]";
  const answer = (await rl.question(`${label}${suffix}: `)).trim().toLowerCase();
  if (!answer) return defaultValue;
  return answer === "y" || answer === "yes";
}

async function askChoice(rl, label, options, formatter = value => value) {
  options.forEach((value, index) => {
    console.log(`${index + 1}. ${formatter(value, index)}`);
  });

  while (true) {
    const raw = (await rl.question(`${label} (1-${options.length}): `)).trim();
    const index = Number(raw);
    if (Number.isInteger(index) && index >= 1 && index <= options.length) {
      return options[index - 1];
    }
    console.log("Invalid choice, try again.");
  }
}

async function chooseTargetGuided(rl, data) {
  const ultra = data.presets.ultra;
  const mode = await askChoice(rl, "Choose mode", ["ultra", "custom"], value =>
    value === "ultra" ? `Ultra preset: legendary + shiny + ${ultra.species} + ${ultra.hat}` : "Custom profile",
  );

  if (mode === "ultra") {
    printPreview("Ultra preset preview", data, ultra);
    return { ...ultra };
  }

  const target = {};
  target.rarity = await askChoice(rl, "Pick rarity", data.rarities);
  target.shiny = await askYesNo(rl, "Require shiny", false);

  printSpeciesCatalog(data, target.rarity);
  target.species = await askChoice(rl, "Pick species", data.species);
  printPreview("Species preview", data, target);

  target.eye = await askChoice(rl, "Pick eye", data.eyes, eye => {
    const bones = createPreviewBones({ ...target, eye }, data);
    return `${eye}\n${renderSprite(data, bones, 0).map(line => `   ${line}`).join("\n")}`;
  });
  printPreview("Eye preview", data, target);

  const hatChoices = target.rarity === "common" ? ["none"] : data.hats;
  target.hat = await askChoice(rl, "Pick hat", hatChoices, hat => {
    const bones = createPreviewBones({ ...target, hat }, data);
    return `${hat}\n${renderSprite(data, bones, 0).map(line => `   ${line}`).join("\n")}`;
  });

  printPreview("Final preview", data, target);
  return target;
}

function summarizeResult(found, probability) {
  return {
    salt: found.salt,
    rarity: found.rarity,
    species: found.species,
    eye: found.eye,
    hat: found.hat,
    shiny: found.shiny,
    stats: found.stats,
    attempts: found.attempts,
    elapsedMs: found.elapsedMs,
    estimatedProbability: formatProbability(probability),
  };
}

function runInkUI(catalogOnly = false) {
  return new Promise(async (resolve, reject) => {
    try {
      const { render } = await import("ink");
      const React = await import("react");
      const { App } = await import("../lib/components/App.js");

      let resolved = false;
      const done = (value) => {
        if (resolved) return;
        resolved = true;
        instance.unmount();
        // Small delay to let ink fully clean up before printing ANSI output
        setTimeout(() => resolve(value), 100);
      };

      const h = React.createElement;
      const instance = render(
        h(App, {
          catalogOnly,
          onComplete: (target) => done(target),
          onExit: () => done(null),
        }),
      );
      instance.waitUntilExit().then(() => done(null));
    } catch (error) {
      reject(error);
    }
  });
}

async function runGuided(options) {
  const IS_TTY = process.stdout.isTTY && process.stdin.isTTY;

  if (IS_TTY) {
    const target = await runInkUI(false);
    if (!target) {
      console.log("Cancelled.");
      return;
    }

    const season = getSeason(options.season);
    const data = season.data;
    const launcherPath = detectLauncherPath(options.launcherPath);
    const configPath = getConfigPath(options.configPath);
    const config = readJson(configPath);
    const userId = getUserId(config);
    warnIfNoBuddy(config, configPath);

    assertTarget(target, data);
    const probability = estimateProbability(target, data);
    const rarityColor = RARITY_ANSI[target.rarity] ?? c.white;

    console.log("");
    console.log(`  ${c.cyan}╔══════════════════════════════════════════╗${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}  ${c.bold}⚡ Searching for your buddy...${c.reset}            ${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}╚══════════════════════════════════════════╝${c.reset}`);
    console.log("");
    console.log(`  ${c.gray}Target:${c.reset} ${rarityColor}${target.rarity}${c.reset} ${target.species} ${target.eye} ${target.hat ?? "none"}${target.shiny ? ` ${c.yellow}✨shiny${c.reset}` : ""}`);
    console.log(`  ${c.gray}Probability:${c.reset} ${c.yellow}${formatProbability(probability)}${c.reset}`);
    console.log("");

    const found = findTarget(userId, target, season, options);
    if (!found) {
      console.log(`  ${c.red}✗${c.reset} No matching salt found in ${options.maxAttempts.toLocaleString()} attempts.`);
      process.exit(1);
    }

    patchLauncher(launcherPath, season, found.salt);
    resetHatch(configPath, season);

    // Pretty result output
    const bones = createPreviewBones(found, data);
    const sprite = renderSprite(data, bones, 0);
    const elapsed = (found.elapsedMs / 1000).toFixed(1);

    console.log(`  ${c.green}✓${c.bold} Found in ${found.attempts.toLocaleString()} attempts (${elapsed}s)${c.reset}`);
    console.log("");
    console.log(`  ${c.cyan}╔══════════════════════════════════════════╗${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}  ${c.bold}🎉 Your new buddy is ready!${c.reset}               ${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}╠══════════════════════════════════════════╣${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);
    for (const line of sprite) {
      const padded = `  ${rarityColor}${line}${c.reset}`.padEnd(56);
      console.log(`  ${c.cyan}║${c.reset}${padded}${c.cyan}║${c.reset}`);
    }
    console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Rarity:${c.reset}  ${rarityColor}${c.bold}${found.rarity.toUpperCase()}${c.reset}${" ".repeat(Math.max(0, 30 - found.rarity.length))}${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Species:${c.reset} ${found.species}${" ".repeat(Math.max(0, 31 - found.species.length))}${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Eyes:${c.reset}    ${found.eye}${" ".repeat(Math.max(0, 32 - 1))}${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Hat:${c.reset}     ${found.hat}${" ".repeat(Math.max(0, 32 - found.hat.length))}${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Shiny:${c.reset}   ${found.shiny ? `${c.yellow}✨ YES${c.reset}` + " ".repeat(26) : `no${" ".repeat(30)}`}${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);

    // Stats bars
    console.log(`  ${c.cyan}║${c.reset}  ${c.gray}─── Stats ────────────────────────${c.reset}      ${c.cyan}║${c.reset}`);
    for (const [name, value] of Object.entries(found.stats)) {
      const filled = Math.round(value / 10);
      const empty = 10 - filled;
      const bar = `${rarityColor}${"█".repeat(filled)}${c.gray}${"░".repeat(empty)}${c.reset}`;
      const label = name.padEnd(10);
      console.log(`  ${c.cyan}║${c.reset}  ${c.gray}${label}${c.reset} ${bar} ${c.dim}${value}${c.reset}${" ".repeat(Math.max(0, 17 - String(value).length))}${c.cyan}║${c.reset}`);
    }

    console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Salt:${c.reset}    ${c.dim}${found.salt}${c.reset}${" ".repeat(Math.max(0, 32 - found.salt.length))}${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Backup:${c.reset}  ${c.dim}✓ saved${c.reset}${" ".repeat(26)}${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);
    console.log(`  ${c.cyan}╚══════════════════════════════════════════╝${c.reset}`);
    console.log("");
    console.log(`  ${c.gray}Rolled for the login in ${configPath} (${describeAccount(config, configPath).plan}).${c.reset}`);
    console.log(`  ${c.gray}Other logins on this computer share the patched binary but get a different buddy.${c.reset}`);
    console.log("");
    console.log(`  ${c.yellow}${c.bold}⚡ Restart Claude Code completely to see your new buddy!${c.reset}`);
    console.log(`  ${c.gray}Run ${c.white}claude-buddy-forge restore${c.gray} to undo at any time.${c.reset}`);
    console.log("");
    return;
  }

  // Fallback: readline-based flow for non-TTY
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const launcherPath = await askLine(rl, "Claude launcher path", detectLauncherPath(options.launcherPath));
    const configPath = await askLine(rl, "Claude config path", getConfigPath(options.configPath));

    const season = getSeason(options.season);
    const data = season.data;
    const config = readJson(configPath);
    const userId = getUserId(config);

    console.log(`\nLoaded the ${season.label} buddy catalog`);
    console.log(`Using launcher ${launcherPath}`);
    console.log(`Using config ${configPath}`);
    console.log(`User key prefix: ${userId.slice(0, 8)}...\n`);

    const target = await chooseTargetGuided(rl, data);
    assertTarget(target, data);

    const probability = estimateProbability(target, data);
    console.log(`\nEstimated probability: ${formatProbability(probability)}`);

    const shouldApply = await askYesNo(rl, "Search and patch this profile", true);
    if (!shouldApply) {
      console.log("Cancelled before search.");
      return;
    }

    const found = findTarget(userId, target, season, options);
    if (!found) {
      fail(`No matching salt found in ${options.maxAttempts.toLocaleString()} attempts.`);
    }

    const patchInfo = patchLauncher(launcherPath, season, found.salt);
    resetHatch(configPath, season);
    console.log(
      JSON.stringify(
        {
          season: season.id,
          account: describeAccount(config, configPath),
          launcherPath,
          configPath,
          backupPath: patchInfo.backupPath,
          target,
          result: summarizeResult(found, probability),
          nextAction: "Restart Claude Code completely.",
          note: SHARED_BINARY_NOTE,
        },
        null,
        2,
      ),
    );
  } finally {
    rl.close();
  }
}

function runCurrent(options) {
  const season = getSeason(options.season);
  const data = season.data;
  const launcherPath = detectLauncherPath(options.launcherPath);
  const configPath = getConfigPath(options.configPath);
  const config = readJson(configPath);
  warnIfNoBuddy(config, configPath);
  const salt = detectSalt(launcherPath, season);
  const result = rollWithSalt(getUserId(config), salt, season);
  const isTTY = process.stdout.isTTY;

  if (!isTTY) {
    console.log(JSON.stringify({ season: season.id, account: describeAccount(config, configPath), launcherPath, salt, result }, null, 2));
    return;
  }

  const rarityColor = RARITY_ANSI[result.rarity] ?? c.white;
  const bones = createPreviewBones(result, data);
  const sprite = renderSprite(data, bones, 0);

  console.log("");
  console.log(`  ${c.cyan}╔══════════════════════════════════════════╗${c.reset}`);
  const heading = `🐾 Your Current Buddy · ${season.label}`;
  console.log(`  ${c.cyan}║${c.reset}  ${c.bold}${heading}${c.reset}${" ".repeat(Math.max(0, 39 - heading.length))}${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}╠══════════════════════════════════════════╣${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);
  for (const line of sprite) {
    const padded = `  ${rarityColor}${line}${c.reset}`.padEnd(56);
    console.log(`  ${c.cyan}║${c.reset}${padded}${c.cyan}║${c.reset}`);
  }
  console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Rarity:${c.reset}  ${rarityColor}${c.bold}${result.rarity.toUpperCase()}${c.reset}${" ".repeat(Math.max(0, 30 - result.rarity.length))}${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Species:${c.reset} ${result.species}${" ".repeat(Math.max(0, 31 - result.species.length))}${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Eyes:${c.reset}    ${result.eye}${" ".repeat(Math.max(0, 32 - 1))}${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Hat:${c.reset}     ${result.hat}${" ".repeat(Math.max(0, 32 - result.hat.length))}${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Shiny:${c.reset}   ${result.shiny ? `${c.yellow}✨ YES${c.reset}` + " ".repeat(26) : `no${" ".repeat(30)}`}${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Salt:${c.reset}    ${c.dim}${salt}${c.reset}${" ".repeat(Math.max(0, 32 - salt.length))}${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);

  // Stats bars
  console.log(`  ${c.cyan}║${c.reset}  ${c.gray}─── Stats ────────────────────────${c.reset}      ${c.cyan}║${c.reset}`);
  for (const [name, value] of Object.entries(result.stats)) {
    const filled = Math.round(value / 10);
    const empty = 10 - filled;
    const bar = `${rarityColor}${"█".repeat(filled)}${c.gray}${"░".repeat(empty)}${c.reset}`;
    const label = name.padEnd(10);
    console.log(`  ${c.cyan}║${c.reset}  ${c.gray}${label}${c.reset} ${bar} ${c.dim}${value}${c.reset}${" ".repeat(Math.max(0, 17 - String(value).length))}${c.cyan}║${c.reset}`);
  }

  console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}╚══════════════════════════════════════════╝${c.reset}`);
  console.log("");
}

async function runCatalog(options) {
  const IS_TTY = process.stdout.isTTY && process.stdin.isTTY;

  if (IS_TTY) {
    await runInkUI(true);
    return;
  }

  // Fallback: text output for non-TTY
  const data = getSeason(options.season).data;
  printSpeciesCatalog(data, "legendary");
}

function runSearchOrApply(command, options) {
  const launcherPath = detectLauncherPath(options.launcherPath);
  const configPath = getConfigPath(options.configPath);
  const season = getSeason(options.season);
  const data = season.data;
  const config = readJson(configPath);
  const userId = getUserId(config);
  warnIfNoBuddy(config, configPath);
  const target = {
    rarity: options.rarity,
    shiny: options.shiny,
    species: options.species,
    eye: options.eye,
    hat: options.hat,
  };

  assertTarget(target, data);
  const probability = estimateProbability(target, data);
  const found = findTarget(userId, target, season, options);
  if (!found) {
    fail(`No matching salt found in ${options.maxAttempts.toLocaleString()} attempts.`);
  }

  if (command === "search") {
    console.log(JSON.stringify({ season: season.id, target, result: summarizeResult(found, probability) }, null, 2));
    return;
  }

  const patchInfo = patchLauncher(launcherPath, season, found.salt);
  resetHatch(configPath, season);
  console.log(
    JSON.stringify(
      {
        season: season.id,
        account: describeAccount(config, configPath),
        launcherPath,
        configPath,
        backupPath: patchInfo.backupPath,
        target,
        result: summarizeResult(found, probability),
        nextAction: "Restart Claude Code completely.",
        note: SHARED_BINARY_NOTE,
      },
      null,
      2,
    ),
  );
}

function runRestore(options) {
  const launcherPath = detectLauncherPath(options.launcherPath);
  const configPath = getConfigPath(options.configPath);
  const wasAprilPatched = Boolean(readState(launcherPath).salts.april) || !fs.readFileSync(launcherPath).includes(SEASONS.april.originalSalt);
  const backupPath = restoreLauncher(launcherPath);
  if (wasAprilPatched) resetHatch(configPath, SEASONS.april);
  const isTTY = process.stdout.isTTY;

  if (!isTTY) {
    console.log(JSON.stringify({ launcherPath, configPath, restoredFrom: backupPath, nextAction: "Restart Claude Code completely." }, null, 2));
    return;
  }

  console.log("");
  console.log(`  ${c.cyan}╔══════════════════════════════════════════╗${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}  ${c.green}${c.bold}✓ Buddy restored to original!${c.reset}             ${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}╠══════════════════════════════════════════╣${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}  ${c.gray}Restored from:${c.reset}                          ${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}  ${c.dim}${backupPath}${c.reset}`);
  console.log(`  ${c.cyan}║${c.reset}                                          ${c.cyan}║${c.reset}`);
  console.log(`  ${c.cyan}╚══════════════════════════════════════════╝${c.reset}`);
  console.log("");
  console.log(`  ${c.yellow}${c.bold}⚡ Restart Claude Code completely to see your original buddy!${c.reset}`);
  console.log("");
}

async function main() {
  const { command, options } = parseArgs(process.argv);

  switch (command) {
    case "guided":
      await runGuided(options);
      break;
    case "current":
      runCurrent(options);
      break;
    case "catalog":
      await runCatalog(options);
      break;
    case "search":
    case "apply":
      runSearchOrApply(command, options);
      break;
    case "restore":
      runRestore(options);
      break;
    default:
      usage();
      process.exit(1);
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exit(1);
});
