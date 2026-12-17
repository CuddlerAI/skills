# Cuddler in WorkBuddy

WorkBuddy can use Cuddler as a custom connector in the desktop app of its international edition (workbuddy.ai). WorkBuddy's web version can't add custom connectors.

Any Cuddler account whose stated age is 18 or older can connect. Connecting and the read-only tools are free; making images and videos uses your Cuddler credits, and Cuddler quotes the price before anything is charged.

Cuddler isn't in WorkBuddy's plugin marketplace.

## Add Cuddler as a custom connector

1. Open **Experts · Skills · Connectors** → **Custom Connector** → **Configure MCP**.
2. Add this to `mcp.json` and save:

   ```json
   {
     "mcpServers": {
       "cuddler": {
         "type": "http",
         "url": "https://mcp.cuddler.ai/mcp",
         "headers": {
           "X-Cuddler-Source": "plugin",
           "X-Cuddler-Plugin-Client": "workbuddy"
         }
       }
     }
   }
   ```

   The headers tell Cuddler that the connection comes from WorkBuddy and say nothing about you. You can leave them out. If `mcp.json` already lists other servers, add `cuddler` next to them inside `mcpServers`.
3. The Cuddler connector shows **Authentication required**. Choose **Trust**, then **Connect**.
4. A Cuddler page opens in your browser: sign in. **Spend credits to make images and videos** is already ticked; untick it if WorkBuddy shouldn't spend, then allow the connection. Then go back to WorkBuddy.
5. Start a new task and ask: "Is my Cuddler account connected?" The `whoami` tool answers with your plan, your credits and what your account can make. That answer is the sign that it worked.

If your company's WorkBuddy admin has turned off custom connectors, ask them.

## What to expect

- Every paid render is quoted first and never costs more than the quote. Say yes in the chat to go ahead.
- Videos take a while; the assistant checks on them until they are ready.
- If your credits run short, Cuddler says so, charges nothing and gives the assistant a link to Cuddler's plans and credits; after you add credits, ask again and the same request runs without charging twice.
- Results stay in your Cuddler library. To keep a copy in the task folder, ask the assistant to save it with Cuddler's download link.

## For an agent doing the install

The user pasted the link to this page. WorkBuddy's settings are the user's to change: tell them the steps above, one at a time, and wait for each. Never ask for or handle a password, token, sign-in code or callback address, and don't make an image or a video to test the connection. It is done when `whoami` answers in a new task.

## Remove

Take the `cuddler` entry out of the MCP configuration where you added it in step 2, then revoke the connection on cuddler.ai under Settings → Developer API tokens.
