# Cuddler in the Claude desktop app, from one file

The Claude desktop app and Cowork install plugins from a file: Customize → Plugins → Add → **Upload plugin**. Each release carries `cuddler-<version>.plugin` (and the same file as `cuddler.plugin`), which holds the five Cuddler skills and the Cuddler connector, so one upload replaces adding the connector by hand and uploading five skill ZIPs.

Any Cuddler account whose stated age is 18 or older can connect.

## Steps

1. **Turn on code execution**: Settings → Capabilities → **Create and edit files** (**Code execution and file creation** in older versions). Skills need it.
2. **Download the file**: [`cuddler.plugin`](https://github.com/CuddlerAI/skills/releases/latest/download/cuddler.plugin) always gets the newest one; the [latest release](https://github.com/CuddlerAI/skills/releases/latest) also has it as `cuddler-<version>.plugin`, the same bytes. [`releases/claude/latest.json`](../releases/claude/latest.json) names the current file with its download link, size in bytes and sha256.
3. **Upload it**: Customize → Plugins → **Add** → **Upload plugin**, and select the file. The plugin shows as **Cuddler**, at the version `latest.json` names.
4. **Connect**: open the Cuddler plugin's connector (on the plugin's Connectors tab, or Customize → Connectors → Cuddler) and choose **Connect**. A Cuddler page opens in your browser: sign in. **Spend credits to make images and videos** is already ticked; untick it if Claude shouldn't spend, then choose **Allow**. On a Team or Enterprise plan, an Owner adds the plugin's connector for the organization first.
5. **Check**: start a new chat and ask "Is my Cuddler account connected?" The `cuddler-setup` skill calls `whoami` and tells you your plan, your credits and what your account can make. That answer is the sign that it worked.

Added Cuddler by hand before (a custom connector and the five skill ZIPs)? Remove those first, under Customize → Connectors and Customize → Skills, so Claude doesn't see Cuddler twice.

## For an agent doing the install

The user pasted the link to this page. You may download and check the file; every step in the Claude app is the user's.

1. Read `https://raw.githubusercontent.com/CuddlerAI/skills/main/releases/claude/latest.json` over https and take `downloadUrl`, `sizeBytes` and `sha256` from that one response. If it can't be read, stop and say so; don't fall back to another file or an older release.
2. Download `downloadUrl` into a new temporary folder. Check that the file has exactly `sizeBytes` bytes and that its sha256 is `sha256`, then that `unzip -t` passes. If any check fails, delete the file and stop.
3. Tell the user where the file is, then walk them through steps 1, 3, 4 and 5 above, one at a time. Never ask for or handle a password, token, sign-in code or callback address.
4. Don't make an image or a video to test the install. It is done when `whoami` answers in a new chat.

## Update and remove

- Update: repeat the steps with the newest file. Keep the older file until the new one is installed and connected.
- Remove: delete the Cuddler plugin under Customize → Plugins, then revoke the connection on cuddler.ai under Settings → Developer API tokens.

## What the file holds

The plugin's manifest, its `.mcp.json` (the Cuddler server at `https://mcp.cuddler.ai/mcp`, with three headers saying the connection comes from this plugin in the Claude desktop app, at this version), `skills/`, the icon, `LICENSE` and `TRADEMARKS.md`. It is built from this repository by `node scripts/pack-claude.mjs`; the same files always give the same bytes, and the release workflow refuses to publish a file whose sha256 differs from `releases/claude/latest.json`.
