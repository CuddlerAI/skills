# Cuddler in WorkBuddy

WorkBuddy (腾讯 WorkBuddy) can use Cuddler two ways: add the Cuddler MCP server as a custom connector, or import the Cuddler expert package, which adds the server, an expert that knows how to use it and four Cuddler skills. Both work in the desktop app of the China edition (workbuddy.cn) and the international edition (workbuddy.ai); the two editions have separate accounts. WorkBuddy's web version can't add custom connectors.

Any Cuddler account whose stated age is 18 or older can connect. Connecting and the read-only tools are free; making images and videos uses your Cuddler credits, and Cuddler quotes the price before anything is charged.

Cuddler isn't in WorkBuddy's plugin marketplace.

## 1. Add Cuddler as a custom connector

1. Open **Plugins** (插件; older versions say **Experts · Skills · Connectors**, 专家·技能·连接器) → **Connectors** (连接器) → **Custom connector** (自定义连接器) → **Configure MCP** (配置 MCP).
2. Add this to `mcp.json` and save:

   ```json
   {
     "mcpServers": {
       "cuddler": {
         "type": "streamableHttp",
         "url": "https://mcp.cuddler.ai/mcp",
         "headers": {
           "X-Cuddler-Source": "plugin",
           "X-Cuddler-Plugin-Client": "workbuddy",
           "X-Cuddler-Plugin-Version": "0.3.22"
         }
       }
     }
   }
   ```

   The headers tell Cuddler that the connection comes from WorkBuddy, at this version of these instructions, and say nothing about you. You can leave them out. If `mcp.json` already lists other servers, add `cuddler` next to them inside `mcpServers`.
3. The Cuddler connector shows **Needs authentication** (需要认证). Choose **Trust** (信任), then **Connect** (连接).
4. A Cuddler page opens in your browser: sign in, allow the connection, and tick **Spend credits** if WorkBuddy should make images and videos; it is never pre-selected. Then go back to WorkBuddy.
5. Start a new task and ask: "我的 Cuddler 连上了吗？" (Is my Cuddler account connected?) The `whoami` tool answers with your plan, your credits and what your account can make. That answer is the sign that it worked.

If your company's WorkBuddy admin has turned off custom connectors, ask them.

## 2. Or import the Cuddler expert

The expert package is a ZIP: `cuddler-<version>-workbuddy.zip` on each [release](https://github.com/CuddlerAI/skills/releases/latest). It holds the Cuddler connector (with the headers above), an expert called **Cuddler 视频创作专家** (Cuddler video creator) and the skills `cuddler-generate`, `cuddler-character-clip`, `cuddler-review` and `cuddler-watermark`.

1. Download the ZIP. Check it against `SHA256SUMS` in the same release if you want to be sure it is the published file.
2. In WorkBuddy, open **Plugins** (插件) and import the ZIP (导入). If you added the custom connector in part 1, remove it first, so WorkBuddy doesn't see Cuddler twice.
3. Summon the expert (召唤). The first time it calls Cuddler, WorkBuddy shows a connection card: sign in and allow as in step 4 above.
4. Ask the expert: "我的 Cuddler 连上了吗？"

The expert follows three rules: it quotes every paid render first, spends credits only after you agree, and saves finished videos and images into the task folder (through `get_download_link`), where WorkBuddy's preview plays them.

## What to expect

- Every paid render is quoted first and never costs more than the quote. Say yes in the chat to go ahead.
- Videos take a while; the assistant checks on them until they are ready.
- If your credits run short, Cuddler says so, charges nothing and gives the assistant a link to Cuddler's plans and credits; after you add credits, ask again and the same request runs without charging twice.
- Results stay in your Cuddler library too.
- WorkBuddy's China edition offers models such as Hunyuan, DeepSeek, GLM and Kimi. If the assistant picks the wrong Cuddler tool, name what you want ("用 Cuddler 报价一条 5 秒视频").

## For an agent doing the install

The user pasted the link to this page. WorkBuddy's settings are the user's to change: tell them the steps above, one at a time, and wait for each. Never ask for or handle a password, token, sign-in code or callback address, and don't make an image or a video to test the connection. It is done when `whoami` answers in a new task.

## Remove

Remove Cuddler under **Plugins** → **Connectors** (or remove the imported expert), then revoke the connection on cuddler.ai under Settings → Developer API tokens.
