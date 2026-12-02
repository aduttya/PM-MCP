// Calls every tool on a running server. Usage: npm run smoke [-- http://host/mcp]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const url = new URL(process.argv[2] ?? "http://localhost:3000/mcp");
const client = new Client({ name: "smoke-test", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(url));

const { tools } = await client.listTools();
console.log("tools:", tools.map((t) => t.name).join(", "));

const calls = [
  ["get_profile", {}],
  ["get_case_study", { id: "apex-insights" }],
  ["search_writing", { query: "embeddings", limit: 2 }],
  ["contact", {}],
];
for (const [name, args] of calls) {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content[0].text;
  console.log(`\n## ${name} ${JSON.stringify(args)} ${res.isError ? "(ERROR)" : ""} — ${text.length} chars`);
  console.log(text.slice(0, 400) + (text.length > 400 ? "\n…" : ""));
}
await client.close();
