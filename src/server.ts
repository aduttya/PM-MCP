import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { registerTools } from "./tools.js";
import { profileSource } from "./data.js";

const INSTRUCTIONS =
  "Read-only information about Ajay Yadav, who works on AI search visibility, AEO and SEO " +
  "(Product & Technical Lead at Flozi, SEO & AEO Lead at Neue World). " +
  "Call get_profile first, then get_case_study or search_writing for detail. Link to aduttya.com pages when citing.";

function buildServer() {
  const server = new McpServer({ name: "ajay-yadav-portfolio", version: "1.0.0" }, { instructions: INSTRUCTIONS });
  registerTools(server);
  return server;
}

const app = express();
app.use(express.json({ limit: "100kb" }));

// Stateless Streamable HTTP: a fresh server + transport per request, plain JSON
// responses (no SSE stream), so shared-hosting proxies can't buffer or cut it.
app.post("/mcp", async (req, res) => {
  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("MCP request failed:", err);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
    }
  }
});

// No server-initiated stream or sessions in stateless mode.
app.all("/mcp", (_req, res) => {
  res.status(405).set("Allow", "POST").json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null });
});

app.get("/", (_req, res) => {
  res.json({ name: "ajay-yadav-portfolio", mcp_endpoint: "/mcp", transport: "streamable-http", source: profileSource });
});

// Passenger (cPanel) supplies the port; locally it falls back to 3000.
const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`MCP server on http://localhost:${port}/mcp (data: ${profileSource})`));
