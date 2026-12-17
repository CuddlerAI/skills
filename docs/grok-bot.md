# Cuddler in Grok Bot

Grok Bot signs in with your Grok Build account (Grok Build is the Cursor desktop app's new name), and its **Connect apps** catalog is the Grok plugin marketplace, which Grok Build and Grok Bot share. Cuddler isn't listed there yet, so for now you add the Cuddler MCP server yourself. That brings Cuddler's tools; the skills come with the plugin once Cuddler is in the marketplace.

Any Cuddler account whose stated age is 18 or older can connect. Connecting and the read-only tools are free; making images and videos uses your Cuddler credits, and Cuddler quotes the price before anything is charged.

## Now: add Cuddler as a custom connector

1. In the Grok Bot desktop app, open **Connect apps** and choose **Add a custom connector** at the bottom.
2. Fill it in:
   - **Name**: `Cuddler`
   - **Type**: **Remote HTTPS**
   - **Server URL**: `https://mcp.cuddler.ai/mcp`
   - **HTTP headers**: `X-Cuddler-Source: plugin`, `X-Cuddler-Plugin-Client: grok_bot` and `X-Cuddler-Plugin-Version: 0.3.22`. They tell Cuddler that the connection comes from Grok Bot, at this version of these instructions, and say nothing about you. You can leave them out; everything works without them.
   - **Client ID**: leave it empty. Cuddler registers Grok Bot's sign-in on its own.

   Choose **Add plugin**. If your team's MCP policy blocks the server, Grok Bot can't save it; ask your team admin.
3. Choose **Authenticate** on Cuddler. A Cuddler page opens in your browser: sign in, allow the connection, and tick **Spend credits** if your Bots should make images and videos; it is never pre-selected. Finish within about ten minutes, or choose **Reconnect** to start again.
4. Check that Cuddler shows under **Installed**, then start a new chat, type `@` to attach Cuddler and ask: "Is my Cuddler account connected?" The `whoami` tool answers with your plan, your credits and what your account can make. That answer is the sign that it worked.

## Or: ask the Bot to add it

In a chat, tell the Bot:

```text
Add the MCP server https://mcp.cuddler.ai/mcp
```

Follow its prompt to authenticate (the same Cuddler page as step 3 above). The new tools work from your next message; ask "Is my Cuddler account connected?" to check. Added this way, the connection carries no Cuddler headers; that changes nothing about what you can do.

## In Grok Build's terminal

Grok Build (the former Cursor app) adds the server from its terminal and signs in with OAuth on its own:

```bash
grok mcp add --transport http cuddler https://mcp.cuddler.ai/mcp
```

Then start a new session and ask the same question. To add the headers too, add the server in Grok Build's MCP settings with the values from step 2.

## What to expect

Before a paid render, Cuddler quotes the price, never charges more than the quote, and can ask you to confirm in the chat; Grok Bot shows that as an approval card. Ask for the price first ("what would a 10-second clip cost?") until you know what to expect, because without the skills the Bot hasn't read Cuddler's instructions. If your credits run short, Cuddler says so, charges nothing and gives the Bot a link to Cuddler's plans and credits; after you add credits, ask again and the same request runs without charging twice.

Connected apps are account-wide: every Bot you run can use Cuddler, and a teammate's Team Bot asks before it uses your accounts.

## Later: install the Cuddler plugin from the marketplace

Once Cuddler is listed in the Grok marketplace, open **Connect apps**, search for **Cuddler** and choose **Add**, then **Authorize**. Check that the listing is published by Cuddler and links to https://github.com/CuddlerAI/skills before you add it. The plugin (this repository's `.grok-plugin/`) brings the five Cuddler skills and the Cuddler server together, with the server run from Grok's cloud; remove the custom connector first, so the Bot doesn't see Cuddler twice. Then start a new chat and ask the same question.

## For an agent doing the install

The user pasted the link to this page. Grok Bot's app settings are the user's to change: tell them the steps above, one at a time, and wait for each. If you are a Grok Bot yourself and the user asks you to, you may add the server by its URL as in "Or: ask the Bot to add it". Never ask for or handle a password, token, sign-in code or callback address, and don't make an image or a video to test the connection. It is done when `whoami` answers in a new chat.

## Remove

Open Cuddler under **Connect apps** → **Installed** and remove it (that signs it out), then revoke the connection on cuddler.ai under Settings → Developer API tokens.
