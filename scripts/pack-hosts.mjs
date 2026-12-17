#!/usr/bin/env node
// pack-hosts.mjs — builds the WorkBuddy expert package and the Doubao personal plugin. No dependencies; Node.js 20+.
//
//   node scripts/pack-hosts.mjs [workbuddy|doubao|all] [--out <dir>]     (default: all, into dist/hosts)
//
// For each host it writes a folder (dist/hosts/<host>/) and a ZIP (cuddler-<version>-<host>.zip) with the same files.
// The skills are the ones in skills/, copied as they are, with only their frontmatter written the way each host reads it:
//
//  - WorkBuddy (workbuddy/): the expert manifest .codebuddy-plugin/plugin.json, the expert's instructions agents/, the
//    server .mcp.json (OAuth), the avatar and the skills workbuddy/skills.json lists. Each SKILL.md keeps its own
//    frontmatter and gains display_name, display_name_en, description_zh, description_en, version and author.
//    The user imports the ZIP in WorkBuddy (Plugins → Import).
//  - Doubao (doubao/): plugin.json, mcp.json (streamable HTTP, sign-in by the server's own OAuth), the icon and the
//    skills doubao/skills.json lists. Each SKILL.md's frontmatter becomes name, a description of at most 300 characters
//    and metadata.display_name / metadata.display_description, as Doubao's package spec asks. The folder is what
//    `dbx upload` takes for a personal plugin (installed only in the uploader's own account); the ZIP is the same files.
//
// Like pack-claude.mjs, the ZIPs use stored entries in a fixed order, so the same files give the same bytes.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { zip } from "./pack-openai.mjs";
import { DOUBAO, WORKBUDDY, parseFrontmatter, validate } from "./validate.mjs";

export const HOSTS = Object.freeze(["workbuddy", "doubao"]);
/** Doubao's package limits (its release reference): the ZIP and its unpacked total at most 16 MB each, at most 1024 entries. */
export const DOUBAO_LIMITS = Object.freeze({ bytes: 16 * 1024 * 1024, entries: 1024 });

const skipped = (name) => name === ".DS_Store" || name.endsWith(".review");
const readVersion = (root) => readFileSync(join(root, "VERSION"), "utf8").trim();
const readJson = (root, rel) => JSON.parse(readFileSync(join(root, rel), "utf8"));

/** A YAML single-quoted scalar, as the skills' frontmatter writes its values. */
export function quoted(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

/** The SKILL.md with its frontmatter replaced by `lines` (without the --- fences); the body stays byte for byte. */
function withFrontmatter(text, lines) {
  const all = text.split("\n");
  const end = all.indexOf("---", 1);
  return ["---", ...lines, "---", ...all.slice(end + 1)].join("\n");
}

/** A WorkBuddy SKILL.md: its own frontmatter lines, then the bilingual fields, the version and the author. */
export function workbuddySkillMd(text, entry, version) {
  parseFrontmatter(text); // throws on a frontmatter this script can't carry over
  const all = text.split("\n");
  const own = all.slice(1, all.indexOf("---", 1));
  return withFrontmatter(text, [
    ...own,
    `display_name: ${quoted(entry.display_name)}`,
    `display_name_en: ${quoted(entry.display_name_en)}`,
    `description_zh: ${quoted(entry.description_zh)}`,
    `description_en: ${quoted(entry.description_en)}`,
    `version: ${quoted(version)}`,
    `author: ${quoted("Cuddler")}`,
  ]);
}

/** A Doubao SKILL.md: name, the short description and metadata, nothing else. */
export function doubaoSkillMd(text, entry) {
  const { data } = parseFrontmatter(text);
  return withFrontmatter(text, [
    `name: ${data.name}`,
    `description: ${quoted(entry.description)}`,
    "metadata:",
    `  display_name: ${quoted(entry.display_name)}`,
    `  display_description: ${quoted(entry.display_description)}`,
  ]);
}

/** Every file under skills/<name>, as { name, data, executable } with package paths. */
function skillFiles(root, name, rewrite) {
  const out = [];
  const walk = (rel) => {
    const abs = join(root, rel);
    if (statSync(abs).isDirectory()) {
      for (const child of readdirSync(abs).sort()) if (!skipped(child)) walk(join(rel, child));
      return;
    }
    const path = rel.split(sep).join("/");
    const data = path === `skills/${name}/SKILL.md` ? Buffer.from(rewrite(readFileSync(abs, "utf8")), "utf8") : readFileSync(abs);
    out.push({ name: path, data, executable: (statSync(abs).mode & 0o111) !== 0 });
  };
  if (!existsSync(join(root, "skills", name))) throw new Error(`skills/${name} is missing`);
  walk(join("skills", name));
  return out;
}

const file = (name, data, executable = false) => ({ name, data: Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8"), executable });
const sorted = (entries) => entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

/** The WorkBuddy package as sorted { name, data, executable } entries. */
export function workbuddyPackage(root) {
  const version = readVersion(root);
  const { skills } = readJson(root, WORKBUDDY.skills);
  const strip = (rel) => rel.slice(WORKBUDDY.dir.length + 1);
  return sorted([
    file(strip(WORKBUDDY.manifest), readFileSync(join(root, WORKBUDDY.manifest))),
    file(strip(WORKBUDDY.mcp), readFileSync(join(root, WORKBUDDY.mcp))),
    file(strip(WORKBUDDY.agent), readFileSync(join(root, WORKBUDDY.agent))),
    file("README.md", readFileSync(join(root, WORKBUDDY.dir, "README.md"))),
    file("avatars/cuddler.png", readFileSync(join(root, "assets/logo.png"))),
    file("LICENSE", readFileSync(join(root, "LICENSE"))),
    ...skills.flatMap((entry) => skillFiles(root, entry.name, (text) => workbuddySkillMd(text, entry, version))),
  ]);
}

/** The Doubao package as sorted { name, data, executable } entries. */
export function doubaoPackage(root) {
  const { skills } = readJson(root, DOUBAO.skills);
  const strip = (rel) => rel.slice(DOUBAO.dir.length + 1);
  const entries = sorted([
    file(strip(DOUBAO.manifest), readFileSync(join(root, DOUBAO.manifest))),
    file(strip(DOUBAO.mcp), readFileSync(join(root, DOUBAO.mcp))),
    file("com.doubao/assets/plugin-icon.png", readFileSync(join(root, "assets/logo.png"))),
    ...skills.flatMap((entry) => skillFiles(root, entry.name, (text) => doubaoSkillMd(text, entry))),
  ]);
  const total = entries.reduce((sum, entry) => sum + entry.data.length, 0);
  if (entries.length > DOUBAO_LIMITS.entries) throw new Error(`${entries.length} files; Doubao takes at most ${DOUBAO_LIMITS.entries}`);
  if (total > DOUBAO_LIMITS.bytes) throw new Error(`${total} bytes unpacked; Doubao takes at most 16 MB`);
  return entries;
}

const PACKAGES = { workbuddy: workbuddyPackage, doubao: doubaoPackage };

/** The ZIP's file name for a host and a version. */
export function hostZipName(host, version) {
  return `cuddler-${version}-${host}.zip`;
}

/** A host's ZIP bytes and its entries. */
export function buildHostZip(root, host) {
  const entries = PACKAGES[host](root);
  return { entries, data: zip(entries, { store: true }) };
}

/** Validates the repository, then writes each host's folder and ZIP under `out`. Throws when validation fails. */
export function packHosts(root, out, hosts = HOSTS) {
  const { errors } = validate(root);
  if (errors.length) {
    const list = errors.map((e) => `  ${e.file}: ${e.message}`).join("\n");
    throw new Error(`validate.mjs reports ${errors.length} error(s); fix them before packaging:\n${list}`);
  }
  const version = readVersion(root);
  const written = [];
  for (const host of hosts) {
    const { entries, data } = buildHostZip(root, host);
    const folder = join(out, host);
    rmSync(folder, { recursive: true, force: true });
    for (const entry of entries) {
      const target = join(folder, entry.name);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, entry.data, { mode: entry.executable ? 0o755 : 0o644 });
    }
    const zipFile = join(out, hostZipName(host, version));
    writeFileSync(zipFile, data);
    written.push({ host, folder, zip: zipFile, files: entries.length, bytes: data.length });
  }
  return written;
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  const at = args.indexOf("--out");
  const out = resolve(at >= 0 ? args[at + 1] : join(root, "dist", "hosts"));
  const which = args.find((arg, i) => !arg.startsWith("--") && args[i - 1] !== "--out") ?? "all";
  const hosts = which === "all" ? HOSTS : HOSTS.includes(which) ? [which] : null;
  if (!hosts) {
    console.error("usage: node scripts/pack-hosts.mjs [workbuddy|doubao|all] [--out <dir>]");
    process.exit(2);
  }
  try {
    for (const { host, folder, zip: zipFile, files, bytes } of packHosts(root, out, hosts)) {
      console.log(`${host}: ${files} files, ${bytes} bytes → ${zipFile} (folder ${folder})`);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
