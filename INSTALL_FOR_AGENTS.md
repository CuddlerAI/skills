# Install Cuddler (instructions for an AI agent)

The user pasted this file, or a prompt that points to it, so you install Cuddler and connect their Cuddler account. Follow these steps in order. Ask before running any command, install only from `CuddlerAI/skills` (never a similarly named package), and leave the user's other settings as they are.

1. **Work out which agent you are.**
   - Claude Code → run `claude plugin install cuddler --marketplace CuddlerAI/skills`.
   - Claude desktop app or Cowork → follow https://github.com/CuddlerAI/skills/blob/main/docs/claude-desktop.md: you may download and check the `.plugin` file; the user uploads it.
   - Codex → run `codex plugin marketplace add CuddlerAI/skills`, then `codex plugin add cuddler@cuddler`.
   - Cursor → run `git clone https://github.com/CuddlerAI/skills ~/.cursor/plugins/local/cuddler`, then ask the user to reload Cursor.
   - Grok Bot → follow https://github.com/CuddlerAI/skills/blob/main/docs/grok-bot.md: the user adds Cuddler as a custom connector, or, when the user asks you to, add the MCP server `https://mcp.cuddler.ai/mcp` by its URL yourself.
   - WorkBuddy → follow https://github.com/CuddlerAI/skills/blob/main/docs/workbuddy.md: the user adds Cuddler as a custom connector or imports the Cuddler expert package.
   - Doubao (豆包电脑版, 豆包工作) → follow https://github.com/CuddlerAI/skills/blob/main/docs/doubao.md: the user adds Cuddler as a custom connector or uploads the personal plugin.
   - Hermes Agent → follow https://github.com/CuddlerAI/skills/blob/main/docs/hermes.md completely.
   - OpenClaw → run `openclaw plugins install clawhub:cuddler`; it brings the skills and the MCP server.
   - Any other agent → if it installs plugins or skills from a GitHub repository, install them from `CuddlerAI/skills`, or run `npx skills add CuddlerAI/skills`. Then add the MCP server `https://mcp.cuddler.ai/mcp` (Streamable HTTP, OAuth) with your own MCP command or settings; `.mcp.other.json` in the repository has it in the common `mcpServers` format, with headers you can send if your agent supports them. Don't hand-edit config files you don't understand; show the user what to add instead.
2. **Ask the user to sign in.** They do this themselves, in the browser:
   - Claude Code: restart, then `/mcp` → the Cuddler server → Authenticate.
   - Claude desktop app: the plugin's Cuddler connector → Connect.
   - Codex: `codex mcp login cuddler`, then a new session.
   - Cursor: Cursor's MCP settings → Cuddler → Connect.
   - Grok Bot: Connect apps → Cuddler → Authenticate.
   - WorkBuddy: the Cuddler connector → Trust, then Connect.
   - Doubao: Authorize when Doubao asks, after saving the connector.
   - Hermes Agent: `hermes mcp login cuddler`, then `hermes mcp test cuddler`.
   - OpenClaw: in the Control UI, Plugins → Cuddler → Accounts → Connect; or run `openclaw mcp add cuddler --url https://mcp.cuddler.ai/mcp --transport streamable-http --auth oauth --header X-Cuddler-Source=plugin --header X-Cuddler-Plugin-Client=openclaw --header X-Cuddler-Plugin-Version=0.3.22 --timeout 240`, then `openclaw mcp login cuddler` and give the user the link it prints. Then a new session.
   - Others: the agent's own MCP sign-in.

   They should allow **spending credits** if they want to make images and videos. Connecting needs a paid Cuddler plan (Lite, Pro or Ultra) or a place in Cuddler's Creator Partnership Program; if the Cuddler page says the account can't be connected, stop and tell the user why. Never ask for a password, token, sign-in code or callback address in the chat.
3. **Check in a new session.** Start a new session, so the agent loads the new skills and tools, then use the `cuddler-setup` skill (or call the `whoami` tool) and tell the user their plan, credits and what the account can make. The install has worked only when `whoami` answers; don't say it worked before that.
4. **Stop there.** Don't make anything to test the install, and nothing until the user asks; every image or video is priced first and needs their OK.

If something fails, tell the user what you ran and what came back, and point them to https://github.com/CuddlerAI/skills/blob/main/INSTALL.md.
