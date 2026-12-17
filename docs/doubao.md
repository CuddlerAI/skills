# Cuddler in Doubao

Doubao (豆包) can use Cuddler in its desktop apps, **豆包电脑版** and **豆包工作**: add the Cuddler MCP server as a custom connector, or upload the Cuddler personal plugin, which adds the server with two Cuddler skills to your own Doubao account. The Doubao website and phone apps can't add either.

Any Cuddler account whose stated age is 18 or older can connect. Connecting and the read-only tools are free; making images and videos uses your Cuddler credits, and Cuddler quotes the price before anything is charged.

Cuddler isn't in Doubao's plugin store.

## 1. Add Cuddler as a custom connector

1. In the left column open **Plugins · Skills · Partners** (插件·技能·伙伴; older versions say **Skills · Connectors · Partners**, 技能·连接器·伙伴), choose **New** (新建) → **New custom connector** (新建自定义连接器).
2. Fill it in:
   - **Service name** (服务名): `Cuddler`
   - **Transport** (传输类型): **HTTP**
   - **Server URL** (服务器 URL): `https://mcp.cuddler.ai/mcp`
   - **Custom headers** (自定义 Headers): `X-Cuddler-Plugin-Client: doubao`. It tells Cuddler that the connection comes from Doubao and says nothing about you. You can leave it out.
3. Save. Doubao asks you to authorize (授权): a Cuddler page opens in your browser. Sign in, allow the connection, and tick **Spend credits** if Doubao should make images and videos; it is never pre-selected. Then go back to Doubao.
4. Start a new conversation and ask: "我的 Cuddler 连上了吗？" (Is my Cuddler account connected?) The `whoami` tool answers with your plan, your credits and what your account can make. That answer is the sign that it worked.

If Doubao shows an error about the redirect or callback address before the Cuddler page opens, tell Cuddler support at support@cuddler.ai what it said; don't retry with a token.

## 2. Or upload the Cuddler personal plugin

A personal plugin is installed in your own Doubao account only; it needs no review and can't be shared. The plugin is `cuddler-<version>-doubao.zip` on each [release](https://github.com/CuddlerAI/skills/releases/latest): `plugin.json`, `mcp.json` (the Cuddler server over streamable HTTP, signed in with Cuddler's own OAuth) and the skills `cuddler-generate` and `cuddler-character-clip`.

1. Download the ZIP and unpack it into a new folder. Check it against `SHA256SUMS` in the same release if you want to be sure it is the published file.
2. Upload the folder as a personal plugin with Doubao's developer command-line tool, `dbx`, from inside that folder: `dbx upload`. The first upload asks where it goes; choose personal use (仅自己用). Use Doubao's own instructions for installing and signing in to `dbx`.
3. In 豆包电脑版 or 豆包工作, the Cuddler plugin appears under **Plugins · Skills · Partners**. The first time it calls Cuddler, Doubao asks you to authorize: sign in and allow as in step 3 above.
4. Ask: "我的 Cuddler 连上了吗？"

If you added the custom connector in part 1, remove it, so Doubao doesn't see Cuddler twice.

## What to expect

- Every paid render is quoted first and never costs more than the quote. Say yes in the chat to go ahead.
- Doubao has its own video tools too. Say "用 Cuddler" (with Cuddler) when you want Cuddler's models, your Cuddler characters or Cuddler's Studio tools.
- Videos take a while; the assistant checks on them until they are ready. Results stay in your Cuddler library.
- If your credits run short, Cuddler says so, charges nothing and gives the assistant a link to Cuddler's plans and credits; after you add credits, ask again and the same request runs without charging twice.

## For an agent doing the install

The user pasted the link to this page. Doubao's settings are the user's to change: tell them the steps above, one at a time, and wait for each. Never ask for or handle a password, token, sign-in code or callback address, never paste from the clipboard without showing the user what it holds, and don't make an image or a video to test the connection. It is done when `whoami` answers in a new conversation.

## Remove

Remove Cuddler under **Plugins · Skills · Partners** (the connector or the plugin), then revoke the connection on cuddler.ai under Settings → Developer API tokens.
