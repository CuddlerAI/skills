#!/usr/bin/env node
// pack-claude.mjs — builds the single-file plugin for the Claude desktop app and Cowork (Customize → Plugins → Add →
// Upload plugin), and the metadata file that tells agents and the Cuddler website which file is current. No
// dependencies; Node.js 20+.
//
//   node scripts/pack-claude.mjs [--out <file>]    build it (default: dist/cuddler-<version>.plugin)
//   node scripts/pack-claude.mjs --latest          rewrite releases/claude/latest.json for the files as they are now
//   node scripts/pack-claude.mjs --check           exit 1 when releases/claude/latest.json doesn't match them (CI)
//
// The file is a ZIP with the plugin at its root: the Claude Code manifest, .mcp.json, skills/, assets/, LICENSE and
// TRADEMARKS.md. Its .mcp.json is .mcp.claude.json with the client header naming the Claude desktop app, and its
// manifest leaves out "mcpServers" so Claude reads that .mcp.json, the default place. The entries are stored, not
// compressed, so the same files give the same bytes on every machine and every Node.js version: the sha256 in
// releases/claude/latest.json is committed with the version, and the release workflow builds the file again and
// stops unless it has that sha256 and size. Building stops when validate.mjs reports an error; --latest and --check
// read the files as they are.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { zip } from "./pack-openai.mjs";
import { CLAUDE_LATEST, CLIENT_HEADER, validate } from "./validate.mjs";

const REPOSITORY = "https://github.com/CuddlerAI/skills";
/** Copied from the repository as they are. */
export const CLAUDE_PACKAGE_ENTRIES = Object.freeze(["LICENSE", "TRADEMARKS.md", "assets", "skills"]);
/** The client header value of the Claude desktop package. */
export const CLAUDE_DESKTOP_CLIENT = "claude_desktop";
/**
 * The release also carries the file under this name, so https://github.com/CuddlerAI/skills/releases/latest/download/cuddler.plugin
 * always downloads the newest one. releases/claude/latest.json names the versioned file.
 */
export const CLAUDE_STABLE_NAME = "cuddler.plugin";
/** What the Claude app accepts on upload. */
export const CLAUDE_UPLOAD_LIMITS = Object.freeze({ bytes: 200 * 1024 * 1024, entries: 5000 });

const skipped = (name) => name === ".DS_Store" || name.endsWith(".review");
const json = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8");
const readVersion = (root) => readFileSync(join(root, "VERSION"), "utf8").trim();

/** The file's name for a version. */
export function claudePluginName(version) {
  return `cuddler-${version}.plugin`;
}

/** .mcp.claude.json with every client header set to the Claude desktop app. */
export function desktopMcpConfig(root) {
  const config = JSON.parse(readFileSync(join(root, ".mcp.claude.json"), "utf8"));
  for (const server of Object.values(config.mcpServers ?? {})) {
    for (const key of ["headers", "http_headers"]) {
      if (server[key] && CLIENT_HEADER in server[key]) server[key][CLIENT_HEADER] = CLAUDE_DESKTOP_CLIENT;
    }
  }
  return json(config);
}

/** The Claude Code manifest without "mcpServers", so the package's own .mcp.json is the one Claude reads. */
export function desktopManifest(root) {
  const { mcpServers, ...manifest } = JSON.parse(readFileSync(join(root, ".claude-plugin/plugin.json"), "utf8"));
  return json(manifest);
}

/** The package as sorted { name, data, executable } entries. */
export function claudePackage(root) {
  const entries = [
    { name: ".claude-plugin/plugin.json", data: desktopManifest(root), executable: false },
    { name: ".mcp.json", data: desktopMcpConfig(root), executable: false },
  ];
  const walk = (rel) => {
    const abs = join(root, rel);
    if (!statSync(abs).isDirectory()) {
      entries.push({ name: rel.split(sep).join("/"), data: readFileSync(abs), executable: (statSync(abs).mode & 0o111) !== 0 });
      return;
    }
    for (const name of readdirSync(abs)) if (!skipped(name)) walk(join(rel, name));
  };
  for (const entry of CLAUDE_PACKAGE_ENTRIES) {
    if (!existsSync(join(root, entry))) throw new Error(`${entry} is missing`);
    walk(entry);
  }
  return entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** The plugin file's bytes and what releases/claude/latest.json says about them. */
export function buildClaudePlugin(root) {
  const version = readVersion(root);
  const entries = claudePackage(root);
  if (entries.length > CLAUDE_UPLOAD_LIMITS.entries) throw new Error(`${entries.length} files; the Claude app takes at most ${CLAUDE_UPLOAD_LIMITS.entries}`);
  const data = zip(entries, { store: true });
  if (data.length > CLAUDE_UPLOAD_LIMITS.bytes) throw new Error(`the file is ${data.length} bytes; the Claude app takes at most 200 MB`);
  const fileName = claudePluginName(version);
  return {
    data,
    files: entries.map((e) => e.name),
    latest: {
      schemaVersion: 1,
      name: "cuddler",
      client: CLAUDE_DESKTOP_CLIENT,
      version,
      fileName,
      downloadUrl: `${REPOSITORY}/releases/download/v${version}/${fileName}`,
      sha256: createHash("sha256").update(data).digest("hex"),
      sizeBytes: data.length,
      releaseUrl: `${REPOSITORY}/releases/tag/v${version}`,
    },
  };
}

/** releases/claude/latest.json as it should read for the files as they are. */
export function latestJson(root) {
  return json(buildClaudePlugin(root).latest);
}

/** Null when releases/claude/latest.json matches the files, otherwise what is wrong. */
export function latestProblem(root) {
  const file = join(root, CLAUDE_LATEST);
  if (!existsSync(file)) return `${CLAUDE_LATEST} is missing; run \`node scripts/pack-claude.mjs --latest\``;
  if (!readFileSync(file).equals(latestJson(root))) {
    return `${CLAUDE_LATEST} doesn't match the plugin file these files make; run \`node scripts/pack-claude.mjs --latest\` and commit it`;
  }
  return null;
}

/** Writes releases/claude/latest.json; returns what it says. */
export function writeLatest(root) {
  const { latest } = buildClaudePlugin(root);
  const file = join(root, CLAUDE_LATEST);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, json(latest));
  return latest;
}

/** Validates the repository, then writes the plugin file to `out`. Throws when validation or an upload limit fails. */
export function packClaude(root, out) {
  const { errors } = validate(root);
  if (errors.length) {
    const list = errors.map((e) => `  ${e.file}: ${e.message}`).join("\n");
    throw new Error(`validate.mjs reports ${errors.length} error(s); fix them before packaging:\n${list}`);
  }
  const { data, files, latest } = buildClaudePlugin(root);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, data);
  return { out, files, bytes: data.length, sha256: latest.sha256, latest };
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  const at = args.indexOf("--out");
  if ((at >= 0 && !args[at + 1]) || (args.includes("--latest") && args.includes("--check"))) {
    console.error("usage: node scripts/pack-claude.mjs [--out <file>] | --latest | --check");
    process.exit(2);
  }
  try {
    if (args.includes("--check")) {
      const problem = latestProblem(root);
      if (problem) throw new Error(problem);
      console.log(`${CLAUDE_LATEST} matches ${claudePluginName(readVersion(root))}`);
    } else if (args.includes("--latest")) {
      const latest = writeLatest(root);
      console.log(`${CLAUDE_LATEST}: ${latest.fileName} · ${latest.sizeBytes} bytes · sha256 ${latest.sha256}`);
    } else {
      const out = resolve(at >= 0 ? args[at + 1] : join(root, "dist", claudePluginName(readVersion(root))));
      const result = packClaude(root, out);
      console.log(`${relative(process.cwd(), result.out) || result.out} · ${result.files.length} files · ${result.bytes} bytes`);
      console.log(`sha256 ${result.sha256}`);
      console.log("Upload it in the Claude app: Customize → Plugins → Add → Upload plugin.");
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
