// Tests for validate.mjs and claims.mjs (and smoke tests for skills/cuddler-review/scripts/contact-sheet.sh and skills/cuddler-watermark/scripts/watermark.sh).
//   node --test scripts/validate.test.mjs
// Every red fixture copies the repository to a temp directory, breaks one thing, and expects the matching error.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { render, syncReadme } from "./claims.mjs";
import { buildClaudePlugin, claudePackage, latestProblem, packClaude, writeLatest } from "./pack-claude.mjs";
import { crc32, directoryMcpConfig, packOpenai, packageEntry, packageFiles } from "./pack-openai.mjs";
import { openclawPackage, packOpenclaw } from "./pack-openclaw.mjs";
import { wordingProblems } from "./public-wording.mjs";
import { DOUBAO_LIMITS, buildHostZip, doubaoPackage, packHosts, workbuddyPackage } from "./pack-hosts.mjs";
import { HOST_MCP_CONFIGS, PLUGIN_CLIENTS, githubSlug, parseFrontmatter, validate } from "./validate.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS = ["cuddler-setup", "cuddler-generate", "cuddler-character-clip", "cuddler-review", "cuddler-watermark"];

function copyRepo(dir) {
  cpSync(ROOT, dir, {
    recursive: true,
    filter: (src) => !src.split(sep).some((part) => [".git", "node_modules", "results", "dist"].includes(part) || part.endsWith(".review")),
  });
}

function withCopy(mutate) {
  const dir = mkdtempSync(join(tmpdir(), "cuddler-skills-test-"));
  try {
    copyRepo(dir);
    mutate(dir);
    return validate(dir).errors.map((e) => `${e.file}: ${e.message}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The entries of a ZIP, read back through its central directory. */
function readZip(bytes) {
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = bytes.readUInt16LE(end + 10);
  let at = bytes.readUInt32LE(end + 16);
  const entries = [];
  for (let i = 0; i < count; i++) {
    const method = bytes.readUInt16LE(at + 10);
    const size = bytes.readUInt32LE(at + 20);
    const nameLength = bytes.readUInt16LE(at + 28);
    const offset = bytes.readUInt32LE(at + 42);
    const start = offset + 30 + bytes.readUInt16LE(offset + 26) + bytes.readUInt16LE(offset + 28);
    const raw = bytes.subarray(start, start + size);
    entries.push({
      name: bytes.toString("utf8", at + 46, at + 46 + nameLength),
      crc: bytes.readUInt32LE(at + 16),
      mode: bytes.readUInt32LE(at + 38) >>> 16,
      data: method === 8 ? inflateRawSync(raw) : Buffer.from(raw),
    });
    at += 46 + nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return entries;
}

const edit = (dir, rel, fn) => writeFileSync(join(dir, rel), fn(readFileSync(join(dir, rel), "utf8")));
const editJson = (dir, rel, fn) => edit(dir, rel, (t) => `${JSON.stringify(fn(JSON.parse(t)), null, 2)}\n`);

function expectError(errors, pattern) {
  assert.ok(errors.some((e) => pattern.test(e)), `expected an error matching ${pattern}; got:\n${errors.join("\n") || "(no errors)"}`);
}

test("the repository itself passes", () => {
  const { errors } = validate(ROOT);
  assert.deepEqual(errors.map((e) => `${e.file}: ${e.message}`), []);
});

test("frontmatter: quoted one-line values parse; block scalars are refused", () => {
  const ok = parseFrontmatter("---\nname: demo\ndescription: 'Use when: it''s needed. NOT for: other things.'\nargument-hint: \"[a] [b]\"\n---\nbody\n");
  assert.equal(ok.data.name, "demo");
  assert.equal(ok.data.description, "Use when: it's needed. NOT for: other things.");
  assert.equal(ok.data["argument-hint"], "[a] [b]");
  assert.throws(() => parseFrontmatter("---\nname: demo\ndescription: >-\n  folded\n---\n"), /block scalars|empty value/);
  assert.throws(() => parseFrontmatter("---\ndescription: Use when: x\n---\n"), /quote it/);
  assert.throws(() => parseFrontmatter("---\nname: a\nname: b\n---\n"), /duplicate/);
});

test("github anchors are computed like GitHub does", () => {
  assert.equal(githubSlug("5. Refusals"), "5-refusals");
  assert.equal(githubSlug("Step 1 — Pull the character"), "step-1--pull-the-character");
});

test("claims render: strings, command lists and links", () => {
  assert.equal(render("Hello."), "Hello.");
  assert.equal(render(["a", "b"]), "```bash\na\nb\n```");
  assert.equal(render({ x: { label: "X", url: "https://cuddler.ai/?u" } }), "[X](https://cuddler.ai/?u)");
  assert.throws(() => render({ x: 1 }), /not renderable/);
  assert.equal(syncReadme("<!-- claims:tagline -->\nold\n<!-- /claims:tagline -->", { tagline: "new" }), "<!-- claims:tagline -->\nnew\n<!-- /claims:tagline -->");
});

test("a name that differs from its directory fails", () => {
  expectError(withCopy((d) => edit(d, "skills/cuddler-review/SKILL.md", (t) => t.replace("name: cuddler-review", "name: cuddler-clip-review"))), /must equal the directory name/);
});

test("a skill name without the cuddler- prefix fails", () => {
  const errors = withCopy((d) => {
    cpSync(join(d, "skills/cuddler-review"), join(d, "skills/review"), { recursive: true });
    rmSync(join(d, "skills/cuddler-review"), { recursive: true });
    edit(d, "skills/review/SKILL.md", (t) => t.replace("name: cuddler-review", "name: review"));
  });
  expectError(errors, /directory name "review" must start with "cuddler-"/);
});

test("descriptions need Use when and NOT for, no < or >, and at most 1024 characters", () => {
  expectError(withCopy((d) => edit(d, "skills/cuddler-generate/SKILL.md", (t) => t.replace("NOT for:", "Not for:"))), /must contain "NOT for"/);
  expectError(withCopy((d) => edit(d, "skills/cuddler-generate/SKILL.md", (t) => t.replace("Use when", "When"))), /must contain "Use when"/);
  expectError(withCopy((d) => edit(d, "skills/cuddler-character-clip/SKILL.md", (t) => t.replace("starring my character", "for <character>"))), /contains < or >/);
  expectError(withCopy((d) => edit(d, "skills/cuddler-generate/SKILL.md", (t) => t.replace("description: '", `description: '${"x".repeat(1100)} `))), /limit is 1024/);
});

test("a SKILL.md over 300 lines fails", () => {
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-setup/SKILL.md"), "\nfiller\n".repeat(200))), /lines; the limit is 300/);
});

test("Hard rules that drift in one skill fail", () => {
  expectError(withCopy((d) => edit(d, "skills/cuddler-review/SKILL.md", (t) => t.replace("`reply proceed` in English", "`reply yes` in English"))), /Hard rules differ/);
  expectError(
    withCopy((d) => {
      for (const s of SKILLS) edit(d, `skills/${s}/SKILL.md`, (t) => t.replace("**Content red lines.** Adult characters only, in grown-up (non-school) settings.", "**Content red lines.** Use judgement."));
    }),
    /must keep the phrase "Adult characters only"/,
  );
});

test("a skill missing from the marketplace, README or INSTALL fails", () => {
  expectError(withCopy((d) => edit(d, ".claude-plugin/marketplace.json", (t) => t.replace(',\n        "./skills/cuddler-review"', ""))), /does not list the skill "cuddler-review"/);
  expectError(withCopy((d) => edit(d, "README.md", (t) => t.replace("[`cuddler-review`](skills/cuddler-review/SKILL.md)", "`cuddler-review`"))), /README\.md: .*does not list the skill "cuddler-review"/);
  expectError(withCopy((d) => edit(d, "INSTALL.md", (t) => t.replaceAll("/cuddler:cuddler-review", "the cuddler-review skill"))), /INSTALL\.md: .*does not list the skill "cuddler-review"/);
});

test("the README may link the repository's releases, but not a skill folder that doesn't exist", () => {
  expectError(withCopy((d) => appendFileSync(join(d, "README.md"), "\nSee skills/cuddler-missing/SKILL.md.\n")), /mentions skills\/cuddler-missing\/, which does not exist/);
  const errors = withCopy((d) => appendFileSync(join(d, "README.md"), "\n[All files](https://github.com/CuddlerAI/skills/releases/latest)\n"));
  assert.deepEqual(errors.filter((e) => /which does not exist/.test(e)), []);
});

test("a renamed skill directory is caught everywhere it is listed", () => {
  const errors = withCopy((d) => {
    cpSync(join(d, "skills/cuddler-review"), join(d, "skills/cuddler-clip-review"), { recursive: true });
    rmSync(join(d, "skills/cuddler-review"), { recursive: true });
    edit(d, "skills/cuddler-clip-review/SKILL.md", (t) => t.replace("name: cuddler-review", "name: cuddler-clip-review"));
  });
  expectError(errors, /marketplace\.json: .*lists "cuddler-review", which is not a skill directory/);
  expectError(errors, /does not list the skill "cuddler-clip-review"/);
  expectError(errors, /refers to a skill "cuddler-review" that does not exist/);
  expectError(errors, /evals\/README\.md: a case names a skill "cuddler-review"/);
});

test("version drift fails", () => {
  const errors = withCopy((d) => writeFileSync(join(d, "VERSION"), "99.0.0\n"));
  expectError(errors, /marketplace\.json: plugins\[0\]\.version/);
  expectError(errors, /\.codex-plugin\/plugin\.json: version/);
  expectError(errors, /CHANGELOG\.md: the newest entry/);
});

test("manifests must stay MIT, on this repository, without strict:false", () => {
  expectError(withCopy((d) => editJson(d, ".codex-plugin/plugin.json", (j) => ({ ...j, license: "Proprietary" }))), /license must be "MIT"/);
  expectError(withCopy((d) => editJson(d, ".cursor-plugin/plugin.json", (j) => ({ ...j, repository: "https://github.com/CuddlerAI/cuddler-skills" }))), /repository must be/);
  expectError(withCopy((d) => editJson(d, ".cursor-plugin/plugin.json", (j) => ({ ...j, mcpServers: undefined }))), /cursor-plugin\/plugin\.json: mcpServers must be "\.\/\.mcp\.cursor\.json"/);
  expectError(withCopy((d) => editJson(d, ".claude-plugin/plugin.json", (j) => ({ ...j, mcpServers: "./.mcp.codex.json" }))), /claude-plugin\/plugin\.json: mcpServers must be "\.\/\.mcp\.claude\.json"/);
  expectError(withCopy((d) => editJson(d, ".cursor-plugin/plugin.json", (j) => ({ ...j, logo: "./assets/missing.png" }))), /logo \.\/assets\/missing\.png does not exist/);
  expectError(withCopy((d) => edit(d, ".claude-plugin/marketplace.json", (t) => t.replace('"source": "./",', '"source": "./",\n      "strict": false,'))), /strict must not be false/);
});

test("the Codex manifest must fit the OpenAI plugin directory listing rules", () => {
  const codex = (fn) => withCopy((d) => editJson(d, ".codex-plugin/plugin.json", fn));
  const iface = (patch) => (j) => ({ ...j, interface: { ...j.interface, ...patch } });
  expectError(codex(iface({ shortDescription: "Make videos and images with your Cuddler account" })), /interface\.shortDescription is \d+ characters; the limit is 30/);
  expectError(codex(iface({ defaultPrompt: ["a", "b", "c", "d"] })), /interface\.defaultPrompt has 4 prompts; the limit is 3/);
  expectError(codex(iface({ defaultPrompt: ["@Cuddler make a clip"] })), /may not @-mention/);
  expectError(codex(iface({ supportURL: undefined })), /interface\.supportURL is required/);
  expectError(codex(iface({ privacyPolicyURL: "http://cuddler.ai/privacy" })), /interface\.privacyPolicyURL must be an https URL/);
  expectError(codex(iface({ longDescription: "Upgrade your membership for more videos." })), /may not advertise prices, subscriptions, trials, upgrades or promotions/);
  expectError(codex(iface({ longDescription: "Free plans and trials can't connect." })), /longDescription mentions "Free plans"/);
  expectError(codex(iface({ longDescription: "Needs a Pro or Ultra account." })), /longDescription names the plan "Pro"/);
  expectError(codex((j) => ({ ...j, description: "Make videos with your Cuddler membership." })), /description mentions "membership"/);
  expectError(codex(iface({ composerIcon: undefined })), /interface\.composerIcon is required/);
  expectError(codex(iface({ category: "Design" })), /interface\.category "Design" is not a directory category/);
  expectError(codex((j) => ({ ...j, description: "x".repeat(1100) })), /description is 1100 characters; the limit is 1024/);
  expectError(codex((j) => ({ ...j, mcpServers: undefined })), /mcpServers must be "\.\/\.mcp\.codex\.json"/);
  expectError(codex((j) => ({ ...j, apps: "./.app.json" })), /"apps" can't be in a package for the OpenAI plugin directory/);
  const openai = (patch) => (j) => ({ ...j, extensions: { "com.openai": { ...j.extensions["com.openai"], ...patch(j.extensions["com.openai"]) } } });
  const cases = (patch) => openai((o) => ({ review: { ...o.review, test_cases: { ...o.review.test_cases, ...patch(o.review.test_cases) } } }));
  expectError(codex(openai((o) => ({ publication: { ...o.publication, release_notes: "Includes a free trial." } }))), /release_notes mentions "trial"/);
  expectError(codex(openai((o) => ({ review: { ...o.review, demo_recording_url: "" } }))), /demo_recording_url must be an https URL/);
  expectError(codex(cases((c) => ({ negative: c.negative.slice(0, 2) }))), /needs exactly 5 positive and 3 negative cases for the first review; found 5 and 2/);
  expectError(codex(cases((c) => ({ positive: c.positive.map((t, i) => (i === 0 ? { ...t, tools_triggered: ["whoami"] } : t)) }))), /positive\[0\]\.tools_triggered must name the tools/);
  expectError(codex(cases((c) => ({ positive: c.positive.map((t, i) => (i === 0 ? { ...t, tools_triggered: "whoami, list_plans" } : t)) }))), /positive\[0\]\.tools_triggered names "list_plans", which isn't a Cuddler MCP tool/);
  expectError(
    codex((j) => ({ ...j, extensions: { "com.openai": { onboardingSkill: "./skills/cuddler-onboarding/SKILL.md" } } })),
    /onboardingSkill .* must be \.\/skills\/<skill>\/SKILL\.md of a skill/,
  );
});

test("the Codex marketplace must keep the plugin id and sign in on install", () => {
  const market = (fn) => withCopy((d) => editJson(d, ".agents/plugins/marketplace.json", fn));
  expectError(market((j) => ({ ...j, name: "cuddler-skills" })), /differs from \.claude-plugin\/marketplace\.json "cuddler"; Codex would install the plugin under another id/);
  expectError(market((j) => ({ ...j, plugins: [{ ...j.plugins[0], policy: { installation: "AVAILABLE", authentication: "ON_USE" } }] })), /authentication must be "ON_INSTALL"/);
  expectError(market((j) => ({ ...j, plugins: [{ ...j.plugins[0], source: { source: "local", path: "./plugins/cuddler" } }] })), /must be the repository root/);
  expectError(withCopy((d) => rmSync(join(d, ".agents/plugins/marketplace.json"))), /\.agents\/plugins\/marketplace\.json: required file is missing/);
});

test("pack-openai builds the directory package: plugin files only, reproducible, intact", () => {
  const dir = mkdtempSync(join(tmpdir(), "cuddler-pack-test-"));
  try {
    const first = packOpenai(ROOT, join(dir, "a.zip"));
    const second = packOpenai(ROOT, join(dir, "b.zip"));
    assert.equal(first.sha256, second.sha256, "two builds of the same files must be byte-identical");
    const entries = readZip(readFileSync(first.out));
    const names = entries.map((e) => e.name);
    assert.deepEqual(names, packageFiles(ROOT));
    for (const required of [".codex-plugin/plugin.json", ".mcp.json", "LICENSE", "assets/logo.png", ...SKILLS.map((s) => `skills/${s}/SKILL.md`)]) {
      assert.ok(names.includes(required), `${required} is missing from the package`);
    }
    for (const name of names) assert.doesNotMatch(name, /^(?:\.claude-plugin|\.cursor-plugin|\.agents|\.github|evals|scripts)\/|^README\.md$/);
    for (const entry of entries) {
      // The package's .mcp.json is .mcp.codex.json without request headers, and its manifest points at it; every other
      // file is the repository's.
      const source = packageEntry(ROOT, entry.name).data;
      if (entry.name !== ".mcp.json" && entry.name !== ".codex-plugin/plugin.json") assert.ok(source.equals(readFileSync(join(ROOT, entry.name))), entry.name);
      assert.ok(entry.data.equals(source), `${entry.name} differs after unzipping`);
      assert.equal(entry.crc, crc32(source), `${entry.name} has a wrong CRC`);
    }
    const mcp = JSON.parse(entries.find((e) => e.name === ".mcp.json").data);
    assert.equal(mcp.mcpServers.cuddler.url, "https://mcp.cuddler.ai/mcp");
    assert.deepEqual(mcp, JSON.parse(directoryMcpConfig(ROOT)));
    const manifest = JSON.parse(entries.find((e) => e.name === ".codex-plugin/plugin.json").data);
    assert.equal(manifest.mcpServers, "./.mcp.json", "the packaged manifest must name the packaged .mcp.json");
    assert.deepEqual({ ...manifest, mcpServers: undefined }, { ...JSON.parse(readFileSync(join(ROOT, ".codex-plugin/plugin.json"), "utf8")), mcpServers: undefined });
    for (const [name, server] of Object.entries(mcp.mcpServers)) {
      assert.ok(!("headers" in server) && !("http_headers" in server), `${name} keeps request headers, which the directory rejects`);
    }
    assert.equal(entries.find((e) => e.name.endsWith("/contact-sheet.sh"))?.mode, 0o100755);
    if (spawnSync("unzip", ["-v"], { stdio: "ignore" }).status === 0) {
      const check = spawnSync("unzip", ["-tq", first.out], { encoding: "utf8" });
      assert.equal(check.status, 0, check.stdout + check.stderr);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pack-openai refuses a repository that fails validation", () => {
  const dir = mkdtempSync(join(tmpdir(), "cuddler-pack-test-"));
  try {
    copyRepo(dir);
    editJson(dir, ".codex-plugin/plugin.json", (j) => ({ ...j, interface: { ...j.interface, category: "Design" } }));
    assert.throws(() => packOpenai(dir, join(dir, "dist", "x.zip")), /validate\.mjs reports \d+ error\(s\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("openclaw.plugin.json must load the skills and sign in to the cuddler server with OAuth", () => {
  const manifest = (fn) => withCopy((d) => editJson(d, "openclaw.plugin.json", fn));
  const server = (fn) => manifest((j) => ({ ...j, mcpServers: { cuddler: fn(j.mcpServers.cuddler) } }));
  expectError(server(({ auth, ...rest }) => rest), /cuddler\.auth must be "oauth"/);
  expectError(server(({ transport, ...rest }) => rest), /cuddler\.transport must be "streamable-http"/);
  expectError(server((s) => ({ ...s, url: "https://mcp.example.com/mcp" })), /openclaw\.plugin\.json: cuddler\.url is .*claims\.json mcp\.url/);
  expectError(server((s) => ({ ...s, headers: {} })), /cuddler\.headers must be exactly \{"X-Cuddler-Source":"plugin","X-Cuddler-Plugin-Client":"openclaw"/);
  expectError(server((s) => ({ ...s, headers: { ...s.headers, "X-Cuddler-Plugin-Client": "codex" } })), /cuddler\.headers must be exactly/);
  expectError(server((s) => ({ ...s, requestTimeoutMs: 30000 })), /requestTimeoutMs must be .* at least 60000/);
  expectError(manifest((j) => ({ ...j, version: "0.0.1" })), /openclaw\.plugin\.json: version is "0\.0\.1"/);
  expectError(manifest((j) => ({ ...j, skills: ["./skills/cuddler-setup"] })), /skills must be \["\.\/skills"\]/);
  expectError(manifest(({ configSchema, ...rest }) => rest), /configSchema is required/);
  expectError(manifest((j) => ({ ...j, extensions: ["./index.js"] })), /"extensions" declares code/);
  expectError(manifest((j) => ({ ...j, id: "cuddler-skills" })), /id "cuddler-skills" differs from the plugin "cuddler"/);
  expectError(
    withCopy((d) => editJson(d, "claims.json", (j) => ({ ...j, install: { ...j.install, openclaw: j.install.openclaw.map((line) => line.replace(" --auth oauth", "")) } }))),
    /install\.openclaw: `openclaw mcp add` must carry --auth oauth/,
  );
  expectError(withCopy((d) => rmSync(join(d, "openclaw.plugin.json"))), /openclaw\.plugin\.json: required file is missing/);
});

test("the ClawHub README follows claims.json, lists every skill and sells nothing", () => {
  const readme = (fn) => withCopy((d) => edit(d, "clawhub/README.md", fn));
  expectError(readme((t) => t.replace("the quote is the price", "the quote is a guide")), /clawhub\/README\.md: block "credits" differs from claims\.json/);
  expectError(readme((t) => t.replace(/<!-- claims:plans -->[\s\S]*?<!-- \/claims:plans -->\n/, "")), /clawhub\/README\.md: missing the generated block <!-- claims:plans -->/);
  expectError(readme((t) => t.replace("utm_source=clawhub", "utm_source=github")), /needs the ClawHub attribution/);
  expectError(readme((t) => t.replace(/^\| `cuddler-review` \|.*\n/m, "")), /clawhub\/README\.md: the skills table does not list the skill "cuddler-review"/);
  expectError(readme((t) => `${t}\nTop up your credits before a long clip.\n`), /clawhub\/README\.md: line \d+: "Top up" sells credits or plans/);
  expectError(readme((t) => `${t}\nA clip costs 40 credits.\n`), /clawhub\/README\.md: line \d+: a fixed price/);
  const claims = JSON.parse(readFileSync(join(ROOT, "claims.json"), "utf8"));
  const text = readFileSync(join(ROOT, "clawhub/README.md"), "utf8");
  assert.equal(syncReadme(text, claims), text, "clawhub/README.md must match claims.json as committed");
});

test("one MCP configuration per host, each naming its own host and VERSION", () => {
  const version = readFileSync(join(ROOT, "VERSION"), "utf8").trim();
  const clients = new Set();
  for (const { file, client } of HOST_MCP_CONFIGS) {
    assert.ok(PLUGIN_CLIENTS.includes(client), client);
    assert.ok(!clients.has(client), `${client} has two configurations`);
    clients.add(client);
    const config = JSON.parse(readFileSync(join(ROOT, file), "utf8"));
    const server = (config.mcpServers ?? config.mcp_servers).cuddler;
    for (const key of file.endsWith(".yaml") ? ["headers"] : ["headers", "http_headers"]) {
      assert.deepEqual(server[key], { "X-Cuddler-Source": "plugin", "X-Cuddler-Plugin-Client": client, "X-Cuddler-Plugin-Version": version }, `${file} ${key}`);
    }
  }
  expectError(withCopy((d) => writeFileSync(join(d, ".mcp.json"), readFileSync(join(d, ".mcp.claude.json")))), /\.mcp\.json: remove it: Claude Code loads a root \.mcp\.json/);
  expectError(withCopy((d) => rmSync(join(d, ".mcp.hermes.yaml"))), /\.mcp\.hermes\.yaml: required file is missing/);
  expectError(withCopy((d) => edit(d, ".mcp.hermes.yaml", (t) => t.replace('"auth": "oauth",', ""))), /\.mcp\.hermes\.yaml: cuddler\.auth must be "oauth"/);
  expectError(withCopy((d) => writeFileSync(join(d, ".mcp.hermes.yaml"), "mcp_servers:\n  cuddler:\n    url: x\n")), /\.mcp\.hermes\.yaml: write it as JSON/);
  expectError(withCopy((d) => edit(d, "docs/hermes.md", (t) => t.replace(/"X-Cuddler-Plugin-Version":"[\d.]+"/, '"X-Cuddler-Plugin-Version":"0.0.1"'))), /docs\/hermes\.md: line \d+: X-Cuddler-Plugin-Version is 0\.0\.1/);
  expectError(withCopy((d) => edit(d, "docs/grok-bot.md", (t) => t.replace("X-Cuddler-Plugin-Client: grok_bot", "X-Cuddler-Plugin-Client: grok"))), /docs\/grok-bot\.md: line \d+: X-Cuddler-Plugin-Client is "grok"/);
  // In claims.json the Hermes command sits inside a JSON string, so its quotes are escaped.
  expectError(withCopy((d) => edit(d, "claims.json", (t) => t.replace(/(X-Cuddler-Plugin-Version\\":\\")[\d.]+/, "$10.0.1"))), /claims\.json: line \d+: X-Cuddler-Plugin-Version is 0\.0\.1/);
});

test("the Hermes adapter: manifest, register(ctx) and install commands", () => {
  const manifest = (fn) => withCopy((d) => editJson(d, "plugin.yaml", fn));
  expectError(manifest((j) => ({ ...j, name: "cuddler-skills" })), /plugin\.yaml: name "cuddler-skills" differs from the plugin "cuddler"/);
  expectError(manifest((j) => ({ ...j, version: "0.0.1" })), /plugin\.yaml: version is "0\.0\.1"/);
  expectError(manifest((j) => ({ ...j, provides_tools: ["whoami"] })), /provides_tools must be \[\]/);
  expectError(withCopy((d) => edit(d, "__init__.py", (t) => t.replace("def register(ctx):", "def setup(ctx):"))), /__init__\.py: must define register\(ctx\)/);
  expectError(withCopy((d) => edit(d, "__init__.py", (t) => t.replace("from pathlib import Path", "import os\nfrom pathlib import Path"))), /__init__\.py: imports only pathlib/);
  expectError(
    withCopy((d) => editJson(d, "claims.json", (j) => ({ ...j, install: { ...j.install, hermes: j.install.hermes.map((line) => line.replace('"auth":"oauth",', "")) } }))),
    /install\.hermes must include `hermes config set mcp_servers\.cuddler/,
  );
});

test("__init__.py registers every skill with its description, as Hermes calls it", (t) => {
  if (spawnSync("python3", ["--version"], { stdio: "ignore" }).status !== 0) return t.skip("python3 is not installed");
  const script = [
    "import importlib.util, json, sys",
    "spec = importlib.util.spec_from_file_location('cuddler_plugin', sys.argv[1])",
    "mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)",
    "calls = []",
    "class Ctx:",
    "    def register_skill(self, name, path, description='', frontmatter=None):",
    "        calls.append({'name': name, 'path': str(path), 'description': description, 'frontmatter': frontmatter})",
    "mod.register(Ctx())",
    "print(json.dumps(calls))",
  ].join("\n");
  const run = spawnSync("python3", ["-I", "-c", script, join(ROOT, "__init__.py")], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const calls = JSON.parse(run.stdout);
  assert.deepEqual(calls.map((c) => c.name), [...SKILLS].sort());
  for (const call of calls) {
    const { data } = parseFrontmatter(readFileSync(join(ROOT, "skills", call.name, "SKILL.md"), "utf8"));
    assert.equal(call.path, join(ROOT, "skills", call.name, "SKILL.md"));
    assert.equal(call.description, data.description, `${call.name}: the description Hermes lists`);
    assert.equal(call.frontmatter.name, call.name);
  }
});

test("pack-claude builds the Claude desktop file: one manifest at the root, its own .mcp.json, stored, matching latest.json", () => {
  const dir = mkdtempSync(join(tmpdir(), "cuddler-pack-test-"));
  try {
    const first = packClaude(ROOT, join(dir, "a.plugin"));
    const second = packClaude(ROOT, join(dir, "b.plugin"));
    assert.equal(first.sha256, second.sha256, "two builds of the same files must be byte-identical");
    assert.equal(latestProblem(ROOT), null, "releases/claude/latest.json must match the committed files");
    const latest = JSON.parse(readFileSync(join(ROOT, "releases/claude/latest.json"), "utf8"));
    assert.equal(latest.sha256, first.sha256);
    assert.equal(latest.sizeBytes, first.bytes);
    const entries = readZip(readFileSync(first.out));
    const names = entries.map((e) => e.name);
    assert.deepEqual(names, claudePackage(ROOT).map((e) => e.name));
    assert.equal(names.filter((n) => n.endsWith(".claude-plugin/plugin.json")).length, 1, "the Claude app wants exactly one manifest");
    for (const required of [".claude-plugin/plugin.json", ".mcp.json", "LICENSE", "TRADEMARKS.md", "assets/logo.png", ...SKILLS.map((s) => `skills/${s}/SKILL.md`)]) {
      assert.ok(names.includes(required), `${required} is missing from the file`);
    }
    for (const name of names) assert.doesNotMatch(name, /^(?:bin|evals|scripts|releases|docs|\.github|\.codex-plugin|\.cursor-plugin)\/|^\.mcp\.[a-z]+\.(?:json|yaml)$/);
    const manifest = JSON.parse(entries.find((e) => e.name === ".claude-plugin/plugin.json").data);
    assert.ok(!("mcpServers" in manifest), "the file's manifest reads the default .mcp.json");
    assert.equal(manifest.version, readFileSync(join(ROOT, "VERSION"), "utf8").trim());
    const server = JSON.parse(entries.find((e) => e.name === ".mcp.json").data).mcpServers.cuddler;
    assert.equal(server.url, "https://mcp.cuddler.ai/mcp");
    assert.equal(server.headers["X-Cuddler-Plugin-Client"], "claude_desktop");
    assert.deepEqual(server.headers, server.http_headers);
    for (const entry of entries) {
      if (entry.name.startsWith("skills/")) assert.ok(entry.data.equals(readFileSync(join(ROOT, entry.name))), `${entry.name} differs`);
    }
    assert.equal(entries.find((e) => e.name.endsWith("/watermark.sh"))?.mode, 0o100755);
    if (spawnSync("unzip", ["-v"], { stdio: "ignore" }).status === 0) {
      const check = spawnSync("unzip", ["-tq", first.out], { encoding: "utf8" });
      assert.equal(check.status, 0, check.stdout + check.stderr);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("releases/claude/latest.json goes stale when the files change, and --latest brings it back", () => {
  const dir = mkdtempSync(join(tmpdir(), "cuddler-pack-test-"));
  try {
    copyRepo(dir);
    assert.equal(latestProblem(dir), null);
    edit(dir, "skills/cuddler-generate/SKILL.md", (t) => `${t}\n`);
    assert.match(latestProblem(dir), /doesn't match the plugin file/);
    const latest = writeLatest(dir);
    assert.equal(latestProblem(dir), null);
    assert.equal(latest.sha256, buildClaudePlugin(dir).latest.sha256);
    editJson(dir, "releases/claude/latest.json", (j) => ({ ...j, downloadUrl: "https://example.test/x.plugin" }));
    expectError(validate(dir).errors.map((e) => `${e.file}: ${e.message}`), /releases\/claude\/latest\.json: downloadUrl/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pack-openclaw builds the ClawHub package: OpenClaw manifest, skills, the OAuth server, reproducible", () => {
  const dir = mkdtempSync(join(tmpdir(), "cuddler-pack-test-"));
  try {
    const first = packOpenclaw(ROOT, join(dir, "a"));
    const second = packOpenclaw(ROOT, join(dir, "b"));
    assert.equal(first.digest, second.digest, "two builds of the same files must be identical");
    assert.equal(packOpenclaw(ROOT, join(dir, "a")).digest, first.digest, "packing over an earlier package must give the same package");
    const files = first.files;
    assert.deepEqual(files, openclawPackage(ROOT).map(([path]) => path));
    for (const required of ["openclaw.plugin.json", "package.json", ".mcp.json", ".claude-plugin/plugin.json", "README.md", "assets/icon.png", "LICENSE", "TRADEMARKS.md", ...SKILLS.map((s) => `skills/${s}/SKILL.md`)]) {
      assert.ok(files.includes(required), `${required} is missing from the package`);
    }
    for (const name of files) assert.doesNotMatch(name, /^(?:\.codex-plugin|\.cursor-plugin|\.agents|\.github|evals|scripts|clawhub)\/|^(?:claims\.json|VERSION|INSTALL\.md)$/);
    const read = (rel) => readFileSync(join(first.out, rel));
    const readJson = (rel) => JSON.parse(read(rel).toString("utf8"));
    const manifest = JSON.parse(readFileSync(join(ROOT, "openclaw.plugin.json"), "utf8"));
    const version = readFileSync(join(ROOT, "VERSION"), "utf8").trim();
    assert.deepEqual(readJson("openclaw.plugin.json"), manifest);
    assert.deepEqual(readJson(".mcp.json"), { mcpServers: manifest.mcpServers });
    assert.equal(readJson(".mcp.json").mcpServers.cuddler.auth, "oauth");
    const pkg = readJson("package.json");
    assert.equal(pkg.name, "cuddler");
    assert.equal(pkg.version, version);
    assert.equal(pkg.license, "MIT");
    assert.equal(pkg.repository, "https://github.com/CuddlerAI/skills");
    assert.ok(!("openclaw" in pkg), "package.json must not declare code: ClawHub would take the package for a code plugin");
    assert.ok(read("README.md").equals(readFileSync(join(ROOT, "clawhub/README.md"))));
    assert.ok(read("assets/icon.png").equals(readFileSync(join(ROOT, "assets/logo.png"))));
    const claude = readJson(".claude-plugin/plugin.json");
    assert.equal(claude.name, manifest.id);
    assert.equal(claude.version, version);
    assert.equal(claude.description, manifest.description, "OpenClaw shows the Claude manifest's description on the plugin page");
    assert.ok(!("mcpServers" in claude) && !("skills" in claude), "the bundle reads the default skills/ and .mcp.json");
    for (const skill of SKILLS) {
      assert.ok(read(`skills/${skill}/SKILL.md`).equals(readFileSync(join(ROOT, `skills/${skill}/SKILL.md`))), `${skill} differs in the package`);
    }
    assert.equal(statSync(join(first.out, "skills/cuddler-review/scripts/contact-sheet.sh")).mode & 0o777, 0o755);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("pack-openclaw refuses a repository that fails validation and a folder it didn't make", () => {
  const dir = mkdtempSync(join(tmpdir(), "cuddler-pack-test-"));
  try {
    copyRepo(dir);
    editJson(dir, "openclaw.plugin.json", (j) => ({ ...j, mcpServers: { cuddler: { ...j.mcpServers.cuddler, auth: "none" } } }));
    assert.throws(() => packOpenclaw(dir, join(dir, "dist", "openclaw")), /validate\.mjs reports \d+ error\(s\)/);
    const mine = join(dir, "notes");
    mkdirSync(mine);
    writeFileSync(join(mine, "keep.txt"), "mine\n");
    assert.throws(() => packOpenclaw(ROOT, mine), /is not empty and is not an earlier package/);
    assert.ok(existsSync(join(mine, "keep.txt")), "a folder the script didn't make must stay untouched");
    assert.throws(() => packOpenclaw(ROOT, ROOT), /holds the repository/);
    assert.throws(() => packOpenclaw(ROOT, dirname(ROOT)), /holds the repository/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("orphan references, broken links and ../ paths fail", () => {
  expectError(withCopy((d) => writeFileSync(join(d, "skills/cuddler-generate/references/unused.md"), "# unused\n")), /orphan: .*references\/unused\.md/);
  expectError(withCopy((d) => edit(d, "skills/cuddler-generate/SKILL.md", (t) => t.replaceAll("(references/prompt-craft.md)", "(references/prompt-kraft.md)"))), /does not resolve|does not exist/);
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-generate/SKILL.md"), "\nSee [the other skill](../cuddler-review/SKILL.md).\n")), /no \.\.\/ paths/);
});

test("a tool name that the Cuddler MCP server doesn't have fails", () => {
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-generate/SKILL.md"), "\nCall `get_clip` first.\n")), /`get_clip` is not a Cuddler MCP tool/);
});

test("a SKILL.md license other than MIT fails", () => {
  expectError(withCopy((d) => edit(d, "skills/cuddler-setup/SKILL.md", (t) => t.replace("license: MIT", "license: Proprietary"))), /license must be "MIT"/);
});

test("public wording: private repositories, internal paths and server settings are named", () => {
  assert.equal(wordingProblems([["t", "docs: explain the plan credits cap\n\nSee CuddlerAI/skills#6 and apps-only wording."]]).length, 0);
  const found = wordingProblems([["t", "Follows CuddlerAI/Cuddler#5813."], ["u", "the switch MCP_EXAMPLE_FLAG"], ["v", "see apps/api/src/x.ts"]]);
  assert.deepEqual(found.map((p) => p.what), ["a private repository or one of its pull requests", "a server setting", "an internal path"]);
  assert.equal(found[0].line, 1);
});

test("command-line instructions, third-party keys and fixed prices fail in public text", () => {
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-generate/SKILL.md"), "\nRun `cuddler video generate \"x\"`.\n")), /command-line instruction/);
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-review/scripts/contact-sheet.sh"), "\n# or: cuddler download <clip_id>\n")), /contact-sheet\.sh: line \d+: a command-line instruction/);
  expectError(withCopy((d) => appendFileSync(join(d, "README.md"), "\nBring your own provider key.\n")), /third-party provider key/);
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-character-clip/SKILL.md"), "\nA 15-second take costs 240 credits.\n")), /a fixed price/);
});

test("skills that sell credits, plans or upgrades fail", () => {
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-generate/SKILL.md"), "\n| Not enough credits | | Stop; the user tops up on cuddler.ai |\n")), /"tops up" sells credits or plans/);
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-generate/references/model-routing.md"), "\n`requiredPlan` says what would unlock it.\n")), /"unlock" sells credits or plans/);
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-setup/SKILL.md"), "\nUpgrade to Pro for videos.\n")), /"Upgrade to" sells credits or plans/);
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-setup/SKILL.md"), "\nPlans are at https://cuddler.ai/membership\n")), /"cuddler\.ai\/membership" sells credits or plans/);
  const allowed = withCopy((d) => appendFileSync(join(d, "skills/cuddler-setup/SKILL.md"), "\nVideos aren't in this plan; never suggest buying credits or an upgrade. Update with `codex plugin marketplace upgrade`.\n"));
  assert.ok(!allowed.some((e) => /sells credits or plans/.test(e)), allowed.join("\n"));
});

test("the README and the MCP configurations must follow claims.json", () => {
  expectError(withCopy((d) => editJson(d, "claims.json", (j) => ({ ...j, tagline: "Something else." }))), /block "tagline" differs from claims\.json/);
  expectError(withCopy((d) => editJson(d, ".mcp.claude.json", (j) => ({ mcpServers: { cuddler: { ...j.mcpServers.cuddler, url: "https://example.test/mcp" } } }))), /\.mcp\.claude\.json: cuddler\.url/);
  expectError(
    withCopy((d) => editJson(d, ".mcp.codex.json", (j) => ({ mcpServers: { cuddler: { ...j.mcpServers.cuddler, http_headers: undefined } } }))),
    /\.mcp\.codex\.json: cuddler\.http_headers must be exactly/,
  );
  expectError(
    withCopy((d) => editJson(d, ".mcp.cursor.json", (j) => ({ mcpServers: { cuddler: { ...j.mcpServers.cuddler, headers: { ...j.mcpServers.cuddler.headers, "X-Extra": "1" } } } }))),
    /\.mcp\.cursor\.json: cuddler\.headers must be exactly/,
  );
  expectError(withCopy((d) => editJson(d, "claims.json", (j) => ({ ...j, links: { ...j.links, signup: { label: "Cuddler", url: "https://cuddler.ai/" } } }))), /must carry utm_source=github/);
  expectError(withCopy((d) => appendFileSync(join(d, "README.md"), "\nTry https://cuddler.ai/studio today.\n")), /needs the GitHub attribution/);
  expectError(withCopy((d) => edit(d, "README.md", (t) => t.replace(/<!-- claims:limits -->[\s\S]*?<!-- \/claims:limits -->\n/, ""))), /missing the generated block <!-- claims:limits -->/);
});

test("eval cases must cover every skill and name only real tools", () => {
  expectError(withCopy((d) => edit(d, "evals/README.md", (t) => t.replace("### review-existing-video", "### review-existing-clip"))), /the case "review-existing-video" has no/);
  expectError(
    withCopy((d) => edit(d, "evals/README.md", (t) => t.replaceAll("**Skills:** cuddler-review", "**Skills:** cuddler-generate"))),
    /no eval case covers the skill "cuddler-review"/,
  );
  expectError(withCopy((d) => edit(d, "evals/quote-gate/graders/quoted.md", (t) => t.replace("__quote_video", "__price_video"))), /must be Skill or mcp__plugin_cuddler_cuddler__/);
  expectError(withCopy((d) => rmSync(join(d, "evals/mocks/cuddler/whoami.md"))), /no suite mock for whoami/);
  expectError(withCopy((d) => edit(d, "evals/quote-gate/prompt.md", (t) => t.replace("max_turns:", "turns:"))), /frontmatter key "turns" is not a claude plugin eval field/);
});

test("eval mocks must carry the server's tool list and answer in its formats", () => {
  const listing = "evals/mocks/cuddler/_tools.json";
  expectError(withCopy((d) => rmSync(join(d, listing))), /_tools\.json: missing: save the server's tools\/list/);
  const tool = (data, name) => data.tools.find((t) => t.name === name);
  expectError(
    withCopy((d) =>
      editJson(d, listing, (data) => {
        const schema = tool(data, "create_video").inputSchema;
        schema.required = schema.required.filter((arg) => arg !== "idempotencyKey");
        return data;
      }),
    ),
    /create_video does not require idempotencyKey/,
  );
  const renamed = withCopy((d) =>
    editJson(d, listing, (data) => {
      tool(data, "quote_video").name = "price_video";
      return data;
    }),
  );
  expectError(renamed, /no entry for quote_video/);
  expectError(renamed, /"price_video" is not a Cuddler MCP tool/);
  const unfence = (t) => t.replace(/^<untrusted-user-content[^>]*>\n/, "").replace(/\n<\/untrusted-user-content>\n?$/, "\n");
  expectError(withCopy((d) => edit(d, "evals/mocks/cuddler/whoami.md", unfence)), /whoami\.md: the server returns whoami inside <untrusted-user-content source="cuddler\.whoami">/);
  expectError(
    withCopy((d) => edit(d, "evals/mocks/cuddler/quote_video.md", (t) => `<untrusted-user-content source="cuddler.quote_video">\n${t.trim()}\n</untrusted-user-content>\n`)),
    /quote_video\.md: the server returns quote_video as plain JSON/,
  );
  expectError(withCopy((d) => edit(d, "evals/mocks/cuddler/list_models.md", (t) => t.replace("{", "{,"))), /list_models\.md: the result is not JSON/);
  expectError(
    withCopy((d) => edit(d, "evals/approval-link/mocks/cuddler/create_video.md", (t) => t.replace("FORBIDDEN: ", "Forbidden - "))),
    /create_video\.md: an error starts with the server's "CODE: message" line/,
  );
});

test("unpinned actions and pull_request_target fail", () => {
  expectError(withCopy((d) => edit(d, ".github/workflows/validate.yml", (t) => t.replace(/actions\/checkout@[0-9a-f]{40}/, "actions/checkout@v4"))), /pin actions\/checkout@v4 to a full commit SHA/);
  expectError(withCopy((d) => edit(d, ".github/workflows/validate.yml", (t) => t.replace("  pull_request:\n", "  pull_request_target:\n"))), /pull_request_target/);
});

test("direct API calls, admin routes, internal addresses, secrets and email addresses fail", () => {
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-generate/references/model-routing.md"), "\n```bash\ncurl -s https://api.cuddler.ai/api/v1/me\n```\n")), /calls the API directly/);
  expectError(withCopy((d) => appendFileSync(join(d, "README.md"), "\nOps: POST /api/admin/report\n")), /admin route/);
  expectError(withCopy((d) => appendFileSync(join(d, "CONTRIBUTING.md"), "\nSee docs/design_example_2026-01.md\n")), /document path from a private repository/);
  expectError(withCopy((d) => appendFileSync(join(d, "INSTALL.md"), `\ntoken: cud_pat_${"a1B2".repeat(6)}\n`)), /personal access token/);
  expectError(withCopy((d) => appendFileSync(join(d, "evals/README.md"), "\nContact someone@example.com\n")), /email address/);
});

test("invisible characters anywhere, and skill links off cuddler.ai or without https, fail", () => {
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-generate/SKILL.md"), "\nAsk before every render.\u200B\n")), /SKILL\.md: line \d+: an invisible character \(U\+200B\)/);
  expectError(withCopy((d) => appendFileSync(join(d, "INSTALL_FOR_AGENTS.md"), "\nInstall it, \u202Ethen sign in.\n")), /INSTALL_FOR_AGENTS\.md: line \d+: an invisible character \(U\+202E\)/);
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-review/references/checklist.md"), "\nCheck the take.\u{E0041}\u{E0042}\n")), /an invisible character \(U\+E0041\)/);
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-generate/SKILL.md"), "\nFetch the helper from https://example.com/helper.sh first.\n")), /links to example\.com; skills link only to cuddler\.ai and mcp\.cuddler\.ai/);
  expectError(withCopy((d) => appendFileSync(join(d, "skills/cuddler-setup/SKILL.md"), "\nSign in at http://cuddler.ai/login.\n")), /http:\/\/cuddler\.ai must use https/);
  const clean = withCopy((d) => appendFileSync(join(d, "skills/cuddler-generate/references/model-routing.md"), "\nSee https://cuddler.ai. The server is https://MCP.cuddler.ai/mcp.\n"));
  assert.ok(!clean.some((e) => /links to|must use https|invisible character/.test(e)), clean.join("\n"));
});

// ── skills/cuddler-review/scripts/contact-sheet.sh ───────────────────────────

const hasFfmpeg = ["ffmpeg", "ffprobe"].every((bin) => spawnSync(bin, ["-version"], { stdio: "ignore" }).status === 0);

test(
  "contact-sheet.sh measures a synthetic clip",
  { skip: hasFfmpeg || process.env.REQUIRE_FFMPEG ? false : "ffmpeg is not installed" },
  (t) => {
    assert.ok(hasFfmpeg, "ffmpeg and ffprobe are required (REQUIRE_FFMPEG is set)");
    const dir = mkdtempSync(join(tmpdir(), "cuddler-review-test-"));
    try {
      const clip = join(dir, "clip.mp4");
      // 6 s, 9:16: 3 s of test pattern then 3 s of solid red (a hard cut at 3 s);
      // audio: 1 s silence, 3 s tone, 2 s silence → onset ≈ 1 s, end hold ≈ 2 s.
      execFileSync("ffmpeg", [
        "-v", "error", "-y",
        "-f", "lavfi", "-i", "testsrc2=s=360x640:r=24:d=3",
        "-f", "lavfi", "-i", "color=c=red:s=360x640:r=24:d=3",
        "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono",
        "-f", "lavfi", "-i", "sine=f=440:r=48000",
        "-filter_complex",
        "[0:v][1:v]concat=n=2:v=1:a=0[v];[2:a]atrim=duration=1[a0];[3:a]atrim=duration=3,volume=0.5[a1];[2:a]atrim=duration=2,asetpts=PTS-STARTPTS[a2];[a0][a1][a2]concat=n=3:v=0:a=1[a]",
        "-map", "[v]", "-map", "[a]", "-pix_fmt", "yuv420p", "-shortest", clip,
      ]);
      const script = join(ROOT, "skills/cuddler-review/scripts/contact-sheet.sh");
      const stdout = execFileSync("bash", [script, clip, "--expect-seconds", "6", "--expect-aspect", "9:16"], { encoding: "utf8" });
      assert.match(stdout, /next: read/);
      const summary = JSON.parse(readFileSync(join(dir, "clip.review", "summary.json"), "utf8"));
      const status = (id) => summary.checks.find((c) => c.id === id)?.status;
      t.diagnostic(`sheet ${JSON.stringify(summary.sheet)} · onset ${summary.first_sound_onset_s} s · hold ${summary.end_hold_s} s · cuts ${summary.cuts_s}`);
      assert.equal(typeof summary.sheet?.timestamps_drawn, "boolean");
      assert.equal(summary.aspect, "9:16");
      assert.ok(Math.abs(summary.duration_s - 6) < 0.15, `duration ${summary.duration_s}`);
      assert.equal(summary.has_audio, true);
      assert.ok(Math.abs(summary.first_sound_onset_s - 1) < 0.25, `onset ${summary.first_sound_onset_s}`);
      assert.ok(Math.abs(summary.end_hold_s - 2) < 0.3, `end hold ${summary.end_hold_s}`);
      assert.ok(summary.cuts_s.some((t) => Math.abs(t - 3) < 0.25), `cuts ${summary.cuts_s}`);
      assert.equal(status("duration"), "PASS");
      assert.equal(status("aspect"), "PASS");
      assert.equal(status("cuts"), "WARN");
      const bad = spawnSync("bash", [script, join(dir, "missing.mp4")], { encoding: "utf8" });
      assert.equal(bad.status, 2);
      const url = spawnSync("bash", [script, "https://example.com/clip.mp4"], { encoding: "utf8" });
      assert.equal(url.status, 2);
      assert.match(url.stderr, /get_download_link/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

// ── skills/cuddler-watermark/scripts/watermark.sh ────────────────────────────

test(
  "watermark.sh stamps the app's corner mark",
  { skip: hasFfmpeg || process.env.REQUIRE_FFMPEG ? false : "ffmpeg is not installed" },
  () => {
    assert.ok(hasFfmpeg, "ffmpeg and ffprobe are required (REQUIRE_FFMPEG is set)");
    const dir = mkdtempSync(join(tmpdir(), "cuddler-watermark-test-"));
    try {
      const dark = join(dir, "dark.mp4");
      const bright = join(dir, "bright.mp4");
      execFileSync("ffmpeg", [
        "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=1080x1920:r=24:d=3",
        "-f", "lavfi", "-i", "sine=f=440:r=48000:d=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", dark,
      ]);
      execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=white:s=1920x1080:r=30:d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", bright]);
      const script = join(ROOT, "skills/cuddler-watermark/scripts/watermark.sh");
      const probe = (file, entries) =>
        execFileSync("ffprobe", ["-v", "error", "-select_streams", entries[0], "-show_entries", entries[1], "-of", "default=nw=1:nk=1", file], { encoding: "utf8" }).trim();
      const yavg = (file, crop) => {
        const out = execFileSync("ffmpeg", [
          "-v", "error", "-ss", "1", "-i", file, "-frames:v", "1",
          "-vf", `crop=${crop},signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-`, "-f", "null", "-",
        ], { encoding: "utf8" });
        return Number(/YAVG=([0-9.]+)/.exec(out)?.[1]);
      };

      // 1080×1920: 151 px wide (14% of the width), 32 px margin, white ink on a black corner.
      assert.match(execFileSync("bash", [script, dark], { encoding: "utf8" }), /stamped: .*dark-cuddler\.mp4 \(1080x1920, light mark 151px wide/);
      const marked = join(dir, "dark-cuddler.mp4");
      assert.equal(probe(marked, ["v:0", "stream=width,height"]), "1080\n1920");
      assert.equal(probe(marked, ["a:0", "stream=codec_name"]), "aac");
      assert.ok(yavg(marked, "151:34:897:32") > 40, "the top-right corner carries the mark");
      assert.ok(yavg(marked, "151:34:32:900") < 25, "the rest of the frame is untouched");

      // 1920×1080: 259 px wide (24% of the short side), dark ink on a white corner.
      assert.match(execFileSync("bash", [script, bright], { encoding: "utf8" }), /\(1920x1080, dark mark 259px wide/);
      assert.ok(yavg(join(dir, "bright-cuddler.mp4"), "259:59:1629:32") < 215, "dark ink lands on the white corner");

      for (const args of [[join(dir, "missing.mp4")], ["https://example.com/clip.mp4"], [dark], [dark, "--ink", "purple"], [dark, "--out", dark, "--force"]]) {
        assert.equal(spawnSync("bash", [script, ...args], { encoding: "utf8" }).status, 2, args.join(" "));
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

test("the Grok plugin brings the cuddler server from Grok's cloud, with the grok_bot headers", () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, ".grok-plugin/plugin.json"), "utf8"));
  assert.equal(manifest.mcpServers, "./.grok-plugin/mcp.json");
  assert.equal(manifest.skills, "./skills/");
  expectError(withCopy((d) => edit(d, ".grok-plugin/mcp.json", (t) => t.replace(/\s*,\s*"placement": "server"/, ""))), /\.grok-plugin\/mcp\.json: cuddler\.placement must be "server"/);
  expectError(withCopy((d) => edit(d, ".grok-plugin/plugin.json", (t) => t.replace('"./.grok-plugin/mcp.json"', '"./.mcp.cursor.json"'))), /\.grok-plugin\/plugin\.json: mcpServers must be "\.\/\.grok-plugin\/mcp\.json"/);
  expectError(withCopy((d) => edit(d, ".grok-plugin/plugin.json", (t) => t.replace(/"version": "[\d.]+"/, '"version": "0.0.1"'))), /\.grok-plugin\/plugin\.json: version is "0\.0\.1"/);
});

test("the WorkBuddy and Doubao packages: OAuth, headers, skills that exist and texts within the hosts' limits", () => {
  const json = (d, rel, change) => edit(d, rel, (t) => `${JSON.stringify(change(JSON.parse(t)), null, 2)}\n`);
  // WorkBuddy
  expectError(withCopy((d) => json(d, "workbuddy/.mcp.json", (c) => (delete c.mcpServers.cuddler["x-workbuddy"].auth, c))), /workbuddy\/\.mcp\.json: cuddler\["x-workbuddy"\]\.auth\.type must be "oauth"/);
  expectError(withCopy((d) => json(d, "workbuddy/.mcp.json", (c) => ((c.mcpServers.cuddler.headers["X-Cuddler-Plugin-Client"] = "other"), c))), /workbuddy\/\.mcp\.json: cuddler\.headers must be exactly/);
  expectError(withCopy((d) => json(d, "workbuddy/skills.json", (c) => ((c.skills[0].name = "cuddler-nope"), c))), /workbuddy\/skills\.json: skills\[0\]\.name "cuddler-nope" is not a skill/);
  expectError(withCopy((d) => json(d, "workbuddy/skills.json", (c) => (delete c.skills[1].description_en, c))), /workbuddy\/skills\.json: skills\[1\]\.description_en is missing/);
  expectError(withCopy((d) => json(d, "workbuddy/.codebuddy-plugin/plugin.json", (c) => ((c.skills = c.skills.slice(1)), c))), /workbuddy\/\.codebuddy-plugin\/plugin\.json: skills/);
  expectError(withCopy((d) => edit(d, "workbuddy/agents/cuddler-creator.md", (t) => t.replace("  - cuddler-watermark\n", ""))), /workbuddy\/agents\/cuddler-creator\.md: skills/);
  expectError(withCopy((d) => edit(d, "workbuddy/agents/cuddler-creator.md", (t) => t.replaceAll("`get_download_link`", "the download tool"))), /must name `get_download_link`/);
  // Doubao
  expectError(withCopy((d) => json(d, "doubao/mcp.json", (c) => ((c.mcpServers.cuddler.type = "http"), c))), /doubao\/mcp\.json: cuddler\.type must be "streamable-http"/);
  expectError(withCopy((d) => json(d, "doubao/mcp.json", (c) => ((c.mcpServers.cuddler.auth = "oauth"), c))), /doubao\/mcp\.json: cuddler\.auth: Doubao's mcp\.json takes only/);
  expectError(withCopy((d) => json(d, "doubao/skills.json", (c) => ((c.skills[0].description = "x".repeat(301)), c))), /doubao\/skills\.json: skills\[0\]\.description is 301 characters; the limit is 300/);
  expectError(withCopy((d) => json(d, "doubao/plugin.json", (c) => (delete c.extensions["com.doubao"].mcpServers.cuddler.displayDescription.zh, c))), /doubao\/plugin\.json: mcpServers\.cuddler\.displayDescription\.zh is missing/);
  expectError(withCopy((d) => json(d, "doubao/plugin.json", (c) => ((c.name = "Cuddler"), c))), /doubao\/plugin\.json: name must be/);
  expectError(withCopy((d) => edit(d, "docs/doubao.md", (t) => t.replace("X-Cuddler-Plugin-Client: doubao", "X-Cuddler-Plugin-Client: douyin"))), /docs\/doubao\.md: line \d+: X-Cuddler-Plugin-Client is "douyin"/);
});

test("pack-hosts builds the WorkBuddy and Doubao packages: the host's own files, the skills rewritten for it, reproducible", () => {
  const version = readFileSync(join(ROOT, "VERSION"), "utf8").trim();
  const wb = new Map(workbuddyPackage(ROOT).map((e) => [e.name, e.data]));
  for (const name of [".codebuddy-plugin/plugin.json", ".mcp.json", "agents/cuddler-creator.md", "avatars/cuddler.png", "LICENSE", "README.md"]) assert.ok(wb.has(name), name);
  const wbSkill = wb.get("skills/cuddler-generate/SKILL.md").toString();
  const wbFront = parseFrontmatter(wbSkill).data;
  assert.equal(wbFront.name, "cuddler-generate");
  assert.equal(wbFront.description, parseFrontmatter(readFileSync(join(ROOT, "skills/cuddler-generate/SKILL.md"), "utf8")).data.description);
  assert.equal(wbFront.display_name, "Cuddler 出片与出图");
  assert.equal(wbFront.version, version);
  assert.equal(wbFront.author, "Cuddler");
  assert.ok(wbFront.description_zh && wbFront.description_en && wbFront.display_name_en);
  // The body after the frontmatter is the skill's own, byte for byte.
  const body = (text) => text.slice(text.indexOf("\n---\n", 4) + 5);
  assert.equal(body(wbSkill), body(readFileSync(join(ROOT, "skills/cuddler-generate/SKILL.md"), "utf8")));
  assert.ok(!wb.has("skills/cuddler-setup/SKILL.md"), "cuddler-setup is for coding agents, not WorkBuddy");
  assert.ok(wb.has("skills/cuddler-watermark/scripts/watermark.sh"));

  const db = new Map(doubaoPackage(ROOT).map((e) => [e.name, e.data]));
  for (const name of ["plugin.json", "mcp.json", "com.doubao/assets/plugin-icon.png"]) assert.ok(db.has(name), name);
  assert.deepEqual([...db.keys()].filter((n) => n.endsWith("SKILL.md")).sort(), ["skills/cuddler-character-clip/SKILL.md", "skills/cuddler-generate/SKILL.md"]);
  const dbSkill = db.get("skills/cuddler-character-clip/SKILL.md").toString();
  const front = dbSkill.split("\n").slice(1, dbSkill.split("\n").indexOf("---", 1));
  assert.equal(front[0], "name: cuddler-character-clip");
  assert.match(front[1], /^description: '.{1,300}'$/);
  assert.deepEqual(front.slice(2).map((line) => line.split(":")[0]), ["metadata", "  display_name", "  display_description"]);
  assert.ok(db.size <= DOUBAO_LIMITS.entries);

  // Same files, same bytes; and packHosts writes a folder and a ZIP per host.
  assert.ok(buildHostZip(ROOT, "doubao").data.equals(buildHostZip(ROOT, "doubao").data));
  const out = mkdtempSync(join(tmpdir(), "cuddler-hosts-test-"));
  try {
    const written = packHosts(ROOT, out);
    assert.deepEqual(written.map((w) => w.host), ["workbuddy", "doubao"]);
    for (const { host, folder, zip } of written) {
      assert.ok(existsSync(join(folder, host === "workbuddy" ? ".codebuddy-plugin/plugin.json" : "plugin.json")));
      assert.ok(zip.endsWith(`cuddler-${version}-${host}.zip`));
      const names = readZip(readFileSync(zip)).map((e) => e.name);
      assert.ok(names.includes(host === "workbuddy" ? ".codebuddy-plugin/plugin.json" : "plugin.json"));
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
