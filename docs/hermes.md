# Cuddler in Hermes Agent

Two parts, like every host: the **plugin** brings the five Cuddler skills, and the **Cuddler MCP server** brings the tools that make images and videos. Hermes plugins can't declare a server that signs in with OAuth, so you add the server to Hermes' configuration yourself, with one command.

Written against Hermes Agent 0.23.6, in a terminal on the machine Hermes runs on. Connecting needs a paid Cuddler plan (Lite, Pro or Ultra) or a place in Cuddler's Creator Partnership Program.

## Steps

1. **Install and enable the plugin.**

   ```bash
   hermes plugins install CuddlerAI/skills --enable
   hermes plugins doctor cuddler --ci
   ```

   Hermes scans a plugin before it installs it. When the scan asks you to confirm, it lists what it found; read the list before you answer. If it blocks the install, stop there and tell us in the issues. Then `doctor` should report the plugin as healthy. Hermes shows the next steps when the install finishes (they come from [`after-install.md`](../after-install.md)).

2. **Add the Cuddler server.**

   ```bash
   hermes config set mcp_servers.cuddler '{"url":"https://mcp.cuddler.ai/mcp","auth":"oauth","headers":{"X-Cuddler-Source":"plugin","X-Cuddler-Plugin-Client":"hermes","X-Cuddler-Plugin-Version":"0.3.22"}}'
   ```

   It writes only `mcp_servers.cuddler` and keeps the rest of `config.yaml`. The same server is in [`.mcp.hermes.yaml`](../.mcp.hermes.yaml), which the plugin installs as `~/.hermes/plugins/cuddler/.mcp.hermes.yaml`. The three headers tell Cuddler that the connection comes from this plugin, in Hermes, at this version; they say nothing about you.

3. **Sign in.**

   ```bash
   hermes mcp login cuddler
   hermes mcp test cuddler
   ```

   A Cuddler page opens in your browser: sign in and allow the connection, and tick **Spend credits** if Hermes should make images and videos; it is never pre-selected. On a machine without a browser, run `hermes mcp login cuddler --flow device` and open the printed link on any device. `test` should report the server as connected and list the Cuddler tools (`whoami`, `list_models`, `quote_video` and the rest).

4. **Check in a new session.** Start a new Hermes session, so it loads the plugin's skills and the server's tools, and ask: "Is my Cuddler account connected?" The `cuddler:cuddler-setup` skill (or `/cuddler:cuddler-setup`) calls `whoami` and tells you your plan, your credits and what your account can make. That answer is the sign that the install worked.

Then ask for what you want, for example "Make a 10-second vertical clip of a paper boat in the rain". The skills are available as `cuddler:cuddler-setup`, `cuddler:cuddler-generate`, `cuddler:cuddler-character-clip`, `cuddler:cuddler-review` and `cuddler:cuddler-watermark`. Every render is priced first and waits for your OK.

## For an agent doing the install

The user pasted the link to this page and asked you to install Cuddler in this Hermes Agent. Follow the steps above, in order, with these rules:

- Ask before you run each command, and run them on the user's own machine, in the Hermes that should have Cuddler. A sandbox or a remote session that can't install software or receive the sign-in in the user's browser can't do this install; say so.
- Install only from `CuddlerAI/skills`. Don't search for, clone or install anything with a similar name.
- Don't use `--force` to get past Hermes' security scan; show the user what it found instead.
- Change only `mcp_servers.cuddler` in the configuration. Don't edit, clear or reset other settings, caches or tokens.
- The user signs in, in their own browser. Never ask for or handle a password, token, sign-in code or callback address, and never open or copy the files Hermes keeps credentials in.
- If a step fails, stop and tell the user the command you ran, what it printed and the plugin version (`hermes plugins list`). Retry a download or sign-in once, after the user says the network and the browser are ready.
- Don't make an image or a video to test the install. It is done only when `whoami` answers in a new session; before that, don't say it worked.

## Update and remove

- Update: `hermes plugins update cuddler`. Run the `hermes config set` line from step 2 again afterwards, so the version header names the new version.
- Remove: `hermes plugins remove cuddler` and `hermes mcp remove cuddler`, then revoke the connection on cuddler.ai under Settings → Developer API tokens.
