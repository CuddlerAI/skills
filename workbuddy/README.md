# Cuddler for WorkBuddy

The WorkBuddy package is a Cuddler expert, shown in WorkBuddy as **Cuddler 视频创作专家** (Cuddler video creator). It makes videos and images on the user's own Cuddler account through the hosted Cuddler MCP server: every Cuddler video model, the Studio tools (lip sync, captions, music, new background …) and templates, multi-shot films joined into one, and the user's own Cuddler characters.

## Connection

- `.mcp.json` declares the Cuddler server `https://mcp.cuddler.ai/mcp` over HTTP with OAuth (`x-workbuddy.auth.type: oauth`). WorkBuddy's connection card opens Cuddler's own sign-in page; the package holds no password, token or other credential.
- Headers: `X-Cuddler-Source: plugin`, `X-Cuddler-Plugin-Client: workbuddy` and `X-Cuddler-Plugin-Version: 0.3.22`. They tell Cuddler which app the connection comes from, and say nothing about the user.

## What the expert does

`agents/cuddler-creator.md` holds three rules: quote every paid render first, spend credits only after the user agrees, and save finished files into the task folder with `get_download_link`. It checks the account with `whoami` first and relays Cuddler's own note when the credits run short.

## Package contents

```text
.codebuddy-plugin/plugin.json   WorkBuddy expert manifest: display text in Chinese and English, skills, MCP dependency
.mcp.json                       The Cuddler server, signed in with OAuth
agents/cuddler-creator.md       The expert's instructions (Chinese)
avatars/cuddler.png             Expert avatar
skills/                         cuddler-generate, cuddler-character-clip, cuddler-review, cuddler-watermark
LICENSE
```

The skills are copied from this repository's `skills/` when the package is built; each SKILL.md gains `display_name`, `display_name_en`, `description_zh`, `description_en`, `version` and `author` from `workbuddy/skills.json`. Build it with `node scripts/pack-hosts.mjs workbuddy`: the ZIP has `.codebuddy-plugin/plugin.json` at its root. Install and connect: [docs/workbuddy.md](../docs/workbuddy.md).
