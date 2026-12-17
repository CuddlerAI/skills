# Contributing

Thanks for helping. These skills run on other people's machines and spend other people's credits, so the bar is: safe first, then useful.

## What to send

- **A small fix can come straight as a pull request:** a typo, a broken link, a clearer sentence in the docs, or a clear bug together with its fix.
- **Everything else starts with an issue.** A change to what a skill does, to the Hard rules, to `scripts/` or to `.github/` needs a plan the maintainer has agreed to. Open an issue first and wait for an answer; a pull request that skips this step is closed with a note on where to start.
- CI runs on your pull request once a maintainer approves the run.

## Before you open a pull request

```bash
node scripts/validate.mjs              # structure, hard rules, claims, manifests, safety lints
node --test scripts/validate.test.mjs  # the validator's own tests (and the review script, if ffmpeg is installed)
node --test scripts/release.test.mjs   # bump, release and the Claude desktop file
node scripts/pack-claude.mjs --check   # releases/claude/latest.json matches the files
claude plugin validate --strict .      # the plugin manifests, as Claude Code reads them
```

Node.js 20 or newer; no other dependencies.

## Writing for a public repository

Everything here is public, commit messages, pull request descriptions and comments included. Describe what the skills do. Don't name private repositories or their pull requests, internal paths, server settings or internal addresses, and don't paste from internal documents; CI checks the description and the commit messages of every pull request (`scripts/public-wording.mjs`).

By opening a pull request you license your contribution under the MIT License and confirm that you wrote it or have the right to submit it.

## The rules every skill keeps

- **The Hard rules block is identical in every skill.** Change it in one, copy it to all, and update `RULE_PHRASES` in `scripts/validate.mjs` if you change a protected phrase.
- **Cuddler MCP tools only.** Skills name only the tools of the Cuddler MCP server; the validator rejects any other tool name and any command-line instruction.
- **No prices or credit figures in skills or in the README.** Prices come from the tools at runtime. Public figures (limits, links, install commands) live in `claims.json`, and the README is generated from it with `node scripts/claims.mjs`.
- **Descriptions say when to use the skill, not what it does step by step.** They must contain "Use when" and "NOT for", in at most 1,024 characters.
- **One `SKILL.md` stays under 300 lines.** Move detail into `references/`.
- **Content red lines don't move**: adult characters only, no school settings, no real people, no other people's characters or brands.

## One MCP configuration per host

Each host reads its own MCP configuration, so the Cuddler server can tell which app a connection comes from: `.mcp.claude.json` (Claude Code), `.mcp.codex.json` (Codex), `.mcp.cursor.json` (Cursor), `.mcp.hermes.yaml` (Hermes Agent, written as JSON), `.mcp.other.json` (any other agent), and the server inside `openclaw.plugin.json` (OpenClaw). The Claude desktop package gets its own from `scripts/pack-claude.mjs`. Every one sends `X-Cuddler-Source: plugin` and `X-Cuddler-Plugin-Client` with its host. The ones a plugin installs itself also send `X-Cuddler-Plugin-Version` with `VERSION`; what people type or copy by hand (`.mcp.hermes.yaml`, `.mcp.other.json`, the install commands) leaves it out, because a typed version never updates. The hosts are a closed set (`PLUGIN_CLIENTS` in `scripts/validate.mjs`), and a new one is agreed with the Cuddler team first. There is no `.mcp.json` at the root: Claude Code loads one next to the file its manifest names and keeps it, which would hide the host. The validator checks every configuration, and that every version header in the repository, docs included, is `VERSION`.

The Hermes adapter is `plugin.yaml` (JSON, which YAML reads as it is), `__init__.py` (it registers each skill as `cuddler:<skill>`) and `after-install.md` (Hermes shows it after the install). Hermes plugins can't add a server that signs in with OAuth, so `docs/hermes.md` has the user add it.

## Changing what a skill does

1. Add or update a case in `evals/` (see [evals/README.md](evals/README.md)): a `prompt.md`, its `graders/`, and mocks for any tool answer the case needs. Write mocks in the server's own format; the validator checks it.
2. Run it with and without the plugin: `claude plugin eval . --case <name> --no-publish`. The with-plugin arm should win clearly; paste the result in the pull request. A run costs about half a dollar per case on your own Claude Code quota; if you can't run it, say so and the maintainer runs it before merging.
3. Run the validator and its tests.

## Releasing

Every change that reaches `main` is a new version. In the pull request, run

```bash
node scripts/bump.mjs <x.y.z>   # a patch bump is enough for wording
```

It moves the version in `VERSION`, the plugin manifests (Claude Code, Codex, Cursor, Hermes and OpenClaw), the marketplace entry and every `X-Cuddler-Plugin-Version` header (configurations, `claims.json` and docs; it renders the README blocks again), rewrites `releases/claude/latest.json`, and opens an empty entry on top of `CHANGELOG.md`. Write that entry before you push: CI checks that every version matches and that the entry has text. If you change the skills, the icon or a manifest after the bump, run `node scripts/pack-claude.mjs --latest` again; CI checks that `releases/claude/latest.json` matches the files.

The merge does the rest. `.github/workflows/release.yml` notices the new version, tags `v<version>`, and publishes a GitHub Release with the CHANGELOG entry and the packages attached: `cuddler-<version>.plugin` (and the same file as `cuddler.plugin`, for a link that always gets the newest), `cuddler-<version>-openclaw.zip`, `cuddler-<version>-openai.zip`, a ZIP per skill and `SHA256SUMS`. It stops before tagging if the `.plugin` it builds differs from `releases/claude/latest.json`. Then it starts `.github/workflows/clawhub-publish.yml` on the new tag, which builds the OpenClaw package, publishes it to ClawHub and waits for ClawHub's security checks. That workflow runs in the `clawhub` environment, which only release tags can use, and publishes a tag only when its commit is on `main`. ClawHub accepts the workflow's GitHub OIDC token through trusted publishing, so the repository stores no ClawHub token. If a run fails, fix the cause and run it again from the Actions tab: `release` for the tag and the Release, `clawhub-publish` with **Use workflow from** set to the tag (`v<version>`) for ClawHub. `node scripts/release.mjs` runs the same steps locally (`notes`, `summary`, `assets`).

## The OpenAI plugin directory

ChatGPT and Codex share one plugin directory, and its listing is built from this repository:

```bash
node scripts/pack-openai.mjs   # dist/cuddler-<version>-openai.zip
```

The ZIP holds the Codex manifest, `.mcp.json`, `skills/`, `assets/`, `LICENSE` and `TRADEMARKS.md`, and the script refuses to build while `validate.mjs` reports an error. Its `.mcp.json` is `.mcp.codex.json` without the request headers, because the directory rejects a server with request headers, and the packaged manifest points at it; Cuddler tells directory connections apart by their OAuth client. The validator holds the Codex manifest to the directory's listing rules: no plan names, prices, trials or upgrades in the listing text or the release notes, exactly five positive and three negative review cases, and no `demo_recording_url` until the demo video exists (an empty value clears the one saved in the dashboard). Each GitHub Release carries it as `cuddler-<version>-openai.zip`, and the Cuddler team uploads it on the OpenAI Platform. Changes to skills, the listing text or the icons need a new upload; changes to the Cuddler MCP tools don't.

## The Claude desktop file

The Claude desktop app and Cowork install a plugin from one file (Customize → Plugins → Add → Upload plugin):

```bash
node scripts/pack-claude.mjs            # dist/cuddler-<version>.plugin
node scripts/pack-claude.mjs --latest   # rewrite releases/claude/latest.json
node scripts/pack-claude.mjs --check    # does releases/claude/latest.json match the files? (CI)
```

The file is a ZIP with the Claude Code manifest, `.mcp.json` (`.mcp.claude.json` with the client header `claude_desktop`), `skills/`, `assets/`, `LICENSE` and `TRADEMARKS.md`. Its entries are stored, not compressed, so the same files give the same bytes on any machine: `releases/claude/latest.json` (version, download URL, sha256 and size) is committed with the version and read from `main` by agents and by the Cuddler website, and the release workflow builds the file again and refuses to publish one that doesn't match it. `docs/claude-desktop.md` is the install guide.

## ClawHub (OpenClaw)

OpenClaw users install Cuddler from ClawHub, and that package is built from this repository too:

```bash
node scripts/pack-openclaw.mjs   # dist/openclaw/
```

The folder holds `openclaw.plugin.json` (the skills and the Cuddler MCP server, signed in with OAuth), a `package.json` with the name and version ClawHub publishes, the same server as an OpenClaw `.mcp.json`, a short Claude manifest with the OpenClaw description (ClawHub files the package as a bundle plugin because of it, and OpenClaw loads the package through it), `skills/`, `clawhub/README.md` as its README, the icon, `LICENSE` and `TRADEMARKS.md`. The script refuses to build while `validate.mjs` reports an error, and it only clears a folder that holds an earlier package. Every release publishes it to ClawHub on its own (see Releasing), and ClawHub shows the new version once its security checks pass. To look at a build first, run `clawhub package publish dist/openclaw --owner cuddler --dry-run`.

## Code owners

`.github/CODEOWNERS` names who reviews each change; today one maintainer owns the whole repository. Take the most care with `README.md`, `claims.json`, `scripts/` and `.github/`: those files change what we promise in public and how releases are checked.
