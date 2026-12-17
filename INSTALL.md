# Install

Two parts: the **skills** (instructions your agent reads) and the **Cuddler MCP server** (the tools that actually make images and videos). Connecting needs a paid Cuddler plan (Lite, Pro or Ultra) or a place in Cuddler's Creator Partnership Program; free plans, trials and gifted plans can't connect. On Claude Code, the Claude desktop app, Codex, Cursor and OpenClaw the plugin brings both; on Hermes Agent the plugin brings the skills and one command adds the server; on Grok Bot and other agents you add the server yourself.

## Claude Code

```bash
claude plugin install cuddler --marketplace CuddlerAI/skills
```

Inside Claude Code you can do the same with `/plugin marketplace add CuddlerAI/skills` and then `/plugin install cuddler@cuddler`. Restart Claude Code, then type `/mcp`, choose the Cuddler server and sign in. A Cuddler page opens in your browser: sign in and allow the connection, including **spending credits** if you want to make images and videos. When Claude Code asks to allow a Cuddler tool that spends credits, choose the option that stops asking for that tool: the skills still show the price first, Cuddler asks you to confirm each paid call in Claude Code's own dialog (tick its box with Space, then choose Accept; Decline or Esc charges nothing, and after ten minutes without an answer Cuddler simply asks again), and Cuddler's server never charges more than the quoted `maxCredits`.

The skills are then available as:

- `/cuddler:cuddler-setup`
- `/cuddler:cuddler-generate`
- `/cuddler:cuddler-character-clip`
- `/cuddler:cuddler-review`
- `/cuddler:cuddler-watermark`

You rarely need to type them: ask for what you want ("make a 10-second clip of …") and Claude picks the right skill.

Update: in `/plugin`, open the Cuddler marketplace and choose **Enable auto-update**, and Claude Code keeps the marketplace and the plugin up to date. By hand: `/plugin marketplace update cuddler`. Remove: `/plugin uninstall cuddler@cuddler`.

## Claude desktop app

Each release carries `cuddler-<version>.plugin`: the five skills and the Cuddler connector in one file, for Customize → Plugins → **Add** → **Upload plugin** in the Claude desktop app and Cowork. Turn on **Code execution and file creation** first, then upload the file, open the plugin's Cuddler connector, choose **Connect** and sign in. Step by step: [docs/claude-desktop.md](docs/claude-desktop.md). [`releases/claude/latest.json`](releases/claude/latest.json) names the current file with its size and sha256.

## Claude app, by hand

The chat in the Claude app (claude.ai and the desktop app) also takes Cuddler as a connector plus five uploaded skills. Until Cuddler is listed in Claude's directory, you can add both by hand. The README has [the same steps with screenshots](README.md#claude-app-by-hand).

1. Settings → Capabilities: turn on **Code execution and file creation**. Skills need it.
2. Customize → Connectors → **+ Add** → **Add custom connector**: name `Cuddler`, URL `https://mcp.cuddler.ai/mcp`, **Continue**, keep the detected options (**Sign in now**, **Use Claude's published identity**, no request headers) and **Add**. Choose **Connect**; in the desktop app, **Continue connecting** if it asks. On Cuddler's page, sign in, tick **Spend credits to make images and videos** if Claude should make things, and **Allow**.
3. Download the five ZIPs from the [latest release](https://github.com/CuddlerAI/skills/releases/latest): `cuddler-setup.zip`, `cuddler-generate.zip`, `cuddler-character-clip.zip`, `cuddler-review.zip` and `cuddler-watermark.zip`. Each holds one skill folder, the way the Claude app takes it.
4. Customize → Skills → **+ Add** → **Upload skill**, select all five and choose **Upload 5 skills**.

The connector's tools ask for your approval before Claude uses them; you can change that per tool on the connector's page. Paid calls are confirmed in the chat: Claude shows the price and waits for your OK.

Update: download the ZIPs from the newest release, upload them and choose **Replace** for each skill. Remove: delete the skills under Customize → Skills and disconnect Cuddler under Customize → Connectors.

## Codex app

Cuddler isn't in the public plugin directory yet, so add its marketplace first. The Codex app (inside the ChatGPT desktop app) and the Codex CLI share it, so this is done once.

1. Open **Plugins**, then **Add → Add a marketplace**. Enter `CuddlerAI/skills` as the **Source**, leave **Git ref** and **Sparse paths** empty, and select **Add marketplace**. From a terminal, `codex plugin marketplace add CuddlerAI/skills` does the same.
2. Find **Cuddler** on the **Personal** tab, where added marketplaces show, and install it. The four Cuddler skills come with it; there is nothing to add under **Skills**.
3. Installing opens a Cuddler sign-in page in your browser: sign in, tick **Spend credits** if you want images and videos, and allow it within five minutes. The page may say Cuddler hasn't reviewed the app; that's expected for Codex. Missed it? Settings → MCP servers → Cuddler → Authenticate.
4. Start a new chat and mention the plugin: `@Cuddler make a 10-second vertical clip of a paper boat in the rain`.
5. Keep the permission mode on **Ask for approval**. Before a paid render Codex asks to allow `create_image` or `create_video`: choose **Always allow**, so the skill's price question is the only one next time; if Codex asks again later, allow it again. The skills always show the price first and wait for your OK, and Cuddler's server never charges more than the quoted `maxCredits`. With **Full access**, Codex doesn't ask at all, so the price question and that cap are the only checks. When an image or clip is ready, the skill saves it into `./out/`; Codex's sandbox has no network by default, so Codex also asks to allow that download.

## Codex CLI

1. Use a CLI at least as new as your Codex app (`codex --version`; update with `codex update` or `npm install -g @openai/codex@latest`). An older CLI fails with "The '…' model is not supported" after the app switched to a newer model.
2. Install and sign in:

   ```bash
   codex plugin marketplace add CuddlerAI/skills
   codex plugin add cuddler@cuddler
   codex mcp login cuddler
   ```

   Inside Codex, `/plugins` does the first two steps. The login opens the Cuddler sign-in page: finish it within five minutes, and tick **Spend credits** if you want images and videos. On a remote machine add `--no-browser` and open the printed link yourself. Check the connection with `/mcp`.
3. Start a new session and ask for what you want, or call a skill directly with `$cuddler-generate`.
4. Before a paid render Codex asks to allow `create_image` or `create_video`: choose **Always allow** so only the skill's price question remains (**Allow** and **Allow for this session** work too); if it asks again later, allow it again. Saving the finished file into `./out/` asks for network access the same way.

### Scripts and `codex exec`

Non-interactive Codex never asks for approval, so it refuses the tools that spend credits. Allow them for that run only:

```bash
codex exec \
  -c 'plugins.cuddler@cuddler.mcp_servers.cuddler.tools.create_image.approval_mode="approve"' \
  -c 'plugins.cuddler@cuddler.mcp_servers.cuddler.tools.create_video.approval_mode="approve"' \
  "Make a square image of a paper boat on a rain puddle at dusk"
```

The skills still quote every render first and wait for you: answer with `codex exec resume --last "proceed"` and the same `-c` flags. Don't use `--dangerously-bypass-approvals-and-sandbox` for this; it removes every other safeguard too.

Update (app and CLI): **Upgrade marketplace** next to Cuddler in the app's marketplace list, or `codex plugin marketplace upgrade`. Remove: `codex plugin remove cuddler@cuddler`.

## Cursor

Cuddler isn't listed in Cursor's marketplace yet. Cursor loads plugins from its local plugins folder, so put this repository there:

1. Clone it:

   ```bash
   git clone https://github.com/CuddlerAI/skills ~/.cursor/plugins/local/cuddler
   ```

   Clone it into that folder rather than linking it: Cursor skips a symbolic link that points outside the folder. On Cursor Enterprise, local plugins load only when your admin allows local plugin imports.
2. Restart Cursor, or run **Developer: Reload Window**. Cursor reads the plugin's `.cursor-plugin/plugin.json`: the five skills and the Cuddler MCP server from `.mcp.cursor.json`.
3. In Cursor's MCP settings (**Customize** in the Agents Window), choose **Connect** on Cuddler. A Cuddler page opens in your browser: sign in, and tick **Spend credits** if you want images and videos.
4. Start a new chat and ask: "Is my Cuddler account connected?"

Update: `git -C ~/.cursor/plugins/local/cuddler/ pull`, then reload Cursor. Remove: delete the folder and reload. Once Cuddler is in Cursor's marketplace, install it from there instead and delete this folder, so Cursor doesn't load Cuddler twice.

## Grok Bot

Grok Bot's apps come from the Grok plugin marketplace (shared with Grok Build, the former Cursor app), where Cuddler isn't listed yet. Add it as a custom connector instead: **Connect apps** → **Add a custom connector**, type **Remote HTTPS**, server URL `https://mcp.cuddler.ai/mcp`, the headers `X-Cuddler-Source: plugin`, `X-Cuddler-Plugin-Client: grok_bot` and `X-Cuddler-Plugin-Version: 0.3.22`, no client ID; then **Add plugin** and **Authenticate**. Or ask the Bot in a chat to add the MCP server `https://mcp.cuddler.ai/mcp`. This brings Cuddler's tools; the skills come once the plugin (`.grok-plugin/`) is in the marketplace. Step by step, with the Grok Build terminal command: [docs/grok-bot.md](docs/grok-bot.md).

## WorkBuddy

In the desktop app (China edition workbuddy.cn or international edition workbuddy.ai), either add Cuddler as a custom connector — **Plugins** → **Connectors** → **Custom connector** → **Configure MCP**, the `cuddler` server of type `streamableHttp` at `https://mcp.cuddler.ai/mcp` with the headers `X-Cuddler-Source: plugin`, `X-Cuddler-Plugin-Client: workbuddy` and `X-Cuddler-Plugin-Version: 0.3.22`, then **Trust** and **Connect** — or import `cuddler-<version>-workbuddy.zip` from the latest release, which adds the connector, the Cuddler expert and four skills. Sign in on the Cuddler page that opens. Step by step: [docs/workbuddy.md](docs/workbuddy.md).

## Doubao

In 豆包电脑版 or 豆包工作, either add Cuddler as a custom connector — **Plugins · Skills · Partners** → **New** → **New custom connector**, transport HTTP, server URL `https://mcp.cuddler.ai/mcp`, the header `X-Cuddler-Plugin-Client: doubao`, then authorize — or upload the personal plugin in `cuddler-<version>-doubao.zip` from the latest release to your own Doubao account. The Doubao website and phone apps can't add either. Step by step: [docs/doubao.md](docs/doubao.md).

## Hermes Agent

```bash
hermes plugins install CuddlerAI/skills --enable
hermes config set mcp_servers.cuddler '{"url":"https://mcp.cuddler.ai/mcp","auth":"oauth","headers":{"X-Cuddler-Source":"plugin","X-Cuddler-Plugin-Client":"hermes","X-Cuddler-Plugin-Version":"0.3.22"}}'
hermes mcp login cuddler
hermes mcp test cuddler
```

The plugin brings the five skills as `cuddler:cuddler-setup` and so on. Hermes plugins can't add a server that signs in with OAuth, so the second command adds the Cuddler server to Hermes' configuration and leaves everything else in it alone. The login opens a Cuddler page in your browser (`--flow device` on a machine without one). Then start a new Hermes session and ask whether your Cuddler account is connected. Step by step: [docs/hermes.md](docs/hermes.md).

Update: `hermes plugins update cuddler`, then the `hermes config set` line again. Remove: `hermes plugins remove cuddler` and `hermes mcp remove cuddler`.

## OpenClaw

Needs OpenClaw 2026.9.9 or newer.

1. Install the plugin. It brings the four skills and the Cuddler MCP server, and OpenClaw lists both and asks before it installs:

   ```bash
   openclaw plugins install clawhub:cuddler
   ```

   From this repository instead of ClawHub: `openclaw plugins install cuddler --marketplace CuddlerAI/skills`, then sign in from a terminal as step 2 shows.
2. Sign in. In the Control UI, open **Plugins → Cuddler → Accounts** and choose **Connect**. From a terminal:

   ```bash
   openclaw mcp add cuddler --url https://mcp.cuddler.ai/mcp --transport streamable-http --auth oauth --header X-Cuddler-Source=plugin --header X-Cuddler-Plugin-Client=openclaw --header X-Cuddler-Plugin-Version=0.3.22 --timeout 240
   openclaw mcp login cuddler
   ```

   A Cuddler page opens in your browser: sign in, tick **Spend credits** if you want images and videos, and allow it within five minutes. If the browser runs on another machine than OpenClaw (a server, for example), the page it lands on can't load; copy the `code` value from its address and run `openclaw mcp login cuddler --code <code>`. Check with `openclaw mcp status --verbose`.
3. Start a new session and ask for what you want, in any chat your OpenClaw answers. Before a paid render the skill posts the price and waits for you to reply proceed. OpenClaw runs Cuddler's tools without asking on its own, so that reply is the go-ahead, and anyone who can message your OpenClaw can ask for a render too: connect Cuddler to an OpenClaw only you talk to, or limit who can use it.
4. Finished images and clips come back in your chat as attachments. To save files on the machine OpenClaw runs on, that machine needs `curl`, and `ffmpeg` and `ffprobe` for `cuddler-review` and `cuddler-watermark`; with OpenClaw's sandbox on, the sandbox needs network access and those tools too.

Update: `openclaw plugins update cuddler`. Remove: `openclaw plugins uninstall cuddler`.

## Gemini CLI

```bash
npx skills add CuddlerAI/skills -a gemini-cli
gemini mcp add --transport http cuddler https://mcp.cuddler.ai/mcp
```

Then, inside Gemini CLI: `/mcp auth cuddler`. Update the skills with `npx skills update`.

## Other agents

1. Install the skills: `npx skills add CuddlerAI/skills` (it asks which agent; `-a <agent>` picks one).
2. Add the MCP server `https://mcp.cuddler.ai/mcp` (Streamable HTTP, OAuth). [`.mcp.other.json`](.mcp.other.json) has it in the common `mcpServers` format, with the three headers that tell Cuddler the connection comes from these instructions; agents that can't add headers work without them. The Cuddler assistants page at https://cuddler.ai/mcp has one-click links for several agents.
3. Sign in when your agent asks, in the browser.

Or paste the prompt at the top of the [README](README.md) to your agent and let it do the install.

Update the skills with `npx skills update`.

## Check that it works

Ask your agent: "Connect my Cuddler account". The `cuddler-setup` skill checks the connection and tells you your plan, your credits and what your account can make.

## Disconnect

Remove the plugin or the MCP server from your agent (in the Claude app: Customize → Connectors → Cuddler → **Disconnect**), and revoke the connection on cuddler.ai under Settings → Developer API tokens.
