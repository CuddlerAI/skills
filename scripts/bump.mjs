#!/usr/bin/env node
// bump.mjs — moves the version everywhere it lives, for the pull request that ships it. No dependencies; Node.js 20+.
//
//   node scripts/bump.mjs <x.y.z> [--date YYYY-MM-DD]    (default date: today, local time)
//
// It writes VERSION, the "version" of the plugin manifests (Hermes' plugin.yaml, Grok's, WorkBuddy's and Doubao's among them) and both versions in the
// marketplace entry, every X-Cuddler-Plugin-Version header (the MCP configurations, claims.json and the docs), and adds the
// heading "## [x.y.z] — date" on top of the CHANGELOG entries. Only the version strings change, so every file keeps its
// layout. Then it renders the README blocks from claims.json again and rewrites releases/claude/latest.json. It refuses a
// version that isn't newer than VERSION and a file whose version doesn't read as VERSION. The new CHANGELOG entry starts
// empty: write it before you push, because CI fails on an empty entry (release.mjs check).

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CLAIMS_FILES, syncReadme } from "./claims.mjs";
import { writeLatest } from "./pack-claude.mjs";

/** Every manifest that carries the version, with how many "version" fields in it must equal VERSION. */
export const VERSIONED_FILES = Object.freeze([
  [".claude-plugin/plugin.json", 1],
  [".codex-plugin/plugin.json", 1],
  [".cursor-plugin/plugin.json", 1],
  [".grok-plugin/plugin.json", 1],
  ["workbuddy/.codebuddy-plugin/plugin.json", 1],
  ["doubao/plugin.json", 1],
  ["openclaw.plugin.json", 1],
  ["plugin.yaml", 1],
  [".claude-plugin/marketplace.json", 2],
]);

/** The plugin version header, and what may stand between it and its value: a quote (escaped in a JSON string), ": " or "=". */
const VERSION_HEADER = /(X-Cuddler-Plugin-Version(?:\\?["'])?\s*[:=]\s*(?:\\?["'`])?)([0-9A-Za-z.<>_-]+)/g;
/** Where bump doesn't look for that header: history, the scripts and their fixtures, build output. */
const HEADER_SKIP = new Set([".git", "node_modules", "dist", "results", "scripts"]);
const HEADER_TEXT = /\.(md|mjs|js|json|sh|ya?ml|txt|py)$/i;

/** Every text file that may carry the version header, as sorted repository-relative paths. */
export function versionHeaderFiles(root, dir = root) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (HEADER_SKIP.has(entry.name) || entry.name.endsWith(".review")) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...versionHeaderFiles(root, full));
    else if (HEADER_TEXT.test(entry.name)) out.push(relative(root, full).split(sep).join("/"));
  }
  return out.filter((rel) => rel !== "CHANGELOG.md").sort();
}

const SEMVER = /^\d+\.\d+\.\d+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Negative when a is older than b, 0 when equal, positive when newer. Both are x.y.z. */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** Changes the version in every file under `root` from VERSION to `next`. Returns the old version and the files written. */
export function bump(root, next, date) {
  if (!SEMVER.test(next)) throw new Error(`"${next}" is not an x.y.z version`);
  if (!DATE.test(date)) throw new Error(`"${date}" is not a YYYY-MM-DD date`);
  const read = (rel) => readFileSync(join(root, rel), "utf8");
  const current = read("VERSION").trim();
  if (!SEMVER.test(current)) throw new Error(`VERSION holds "${current}", not an x.y.z version`);
  if (compareVersions(next, current) <= 0) throw new Error(`${next} is not newer than ${current}`);

  // Check every file before writing any, so a mismatch leaves the repository as it was.
  const field = new RegExp(`("version"\\s*:\\s*")${current.replaceAll(".", "\\.")}(")`, "g");
  const writes = [];
  for (const [rel, count] of VERSIONED_FILES) {
    if (!existsSync(join(root, rel))) throw new Error(`${rel} is missing`);
    const text = read(rel);
    const found = text.match(field)?.length ?? 0;
    if (found !== count) throw new Error(`${rel} has ${found} "version" field(s) at ${current}; expected ${count}`);
    writes.push([rel, text.replace(field, `$1${next}$2`)]);
  }
  const written = new Map(writes);
  for (const rel of versionHeaderFiles(root)) {
    const text = written.get(rel) ?? read(rel);
    let found = 0;
    for (const [, , value] of text.matchAll(VERSION_HEADER)) {
      if (value !== current) throw new Error(`${rel} has X-Cuddler-Plugin-Version ${value}; expected ${current}`);
      found += 1;
    }
    if (found) written.set(rel, text.replace(VERSION_HEADER, (_, before) => `${before}${next}`));
  }
  writes.splice(0, writes.length, ...written);
  const changelog = read("CHANGELOG.md");
  const first = changelog.search(/^## \[/m);
  if (first < 0) throw new Error("CHANGELOG.md has no entry heading such as ## [x.y.z]");
  if (new RegExp(`^## \\[${next.replaceAll(".", "\\.")}\\]`, "m").test(changelog)) throw new Error(`CHANGELOG.md already has ${next}`);
  writes.push(["CHANGELOG.md", `${changelog.slice(0, first)}## [${next}] — ${date}\n\n${changelog.slice(first)}`]);
  writes.push(["VERSION", `${next}\n`]);

  for (const [rel, text] of writes) writeFileSync(join(root, rel), text);
  const claims = JSON.parse(read("claims.json"));
  for (const rel of CLAIMS_FILES) {
    if (!existsSync(join(root, rel))) continue;
    const before = read(rel);
    const after = syncReadme(before, claims);
    if (after !== before) {
      writeFileSync(join(root, rel), after);
      writes.push([rel, after]);
    }
  }
  writeLatest(root);
  writes.push(["releases/claude/latest.json", ""]);
  return { from: current, to: next, files: writes.map(([rel]) => rel) };
}

/** Today's date in local time, as YYYY-MM-DD. */
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  const at = args.indexOf("--date");
  const next = args.find((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1));
  if (!next || (at >= 0 && !args[at + 1])) {
    console.error("usage: node scripts/bump.mjs <x.y.z> [--date YYYY-MM-DD]");
    process.exit(2);
  }
  try {
    const result = bump(root, next, at >= 0 ? args[at + 1] : today());
    console.log(`${result.from} → ${result.to} in ${result.files.join(", ")}`);
    console.log(`Now write the CHANGELOG entry under "## [${result.to}]".`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
