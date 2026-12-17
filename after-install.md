# Cuddler is installed: connect your account

The five Cuddler skills are installed and enabled. The Cuddler tools come from the Cuddler MCP server, which you add and sign in to yourself:

```bash
hermes config set mcp_servers.cuddler '{"url":"https://mcp.cuddler.ai/mcp","auth":"oauth","headers":{"X-Cuddler-Source":"plugin","X-Cuddler-Plugin-Client":"hermes"}}'
hermes mcp login cuddler
hermes mcp test cuddler
```

The first command adds only the `cuddler` server and leaves the rest of your configuration alone; it is the server in `.mcp.hermes.yaml` next to this file. The login opens a Cuddler page in your browser: sign in. **Spend credits to make images and videos** is already ticked; untick it if Hermes shouldn't spend, then allow the connection. On a machine without a browser, use `hermes mcp login cuddler --flow device` and open the printed link on any device.

Then start a new Hermes session and ask: "Is my Cuddler account connected?" Cuddler is set up once that answer shows your plan and credits.

Step by step: https://github.com/CuddlerAI/skills/blob/main/docs/hermes.md
