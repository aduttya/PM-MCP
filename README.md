# portfolio-mcp

Read-only MCP server for Ajay Yadav's portfolio. It holds no data of its own: it reads
`https://aduttya.com/profile.json` (built from `_data/profile.yml` in the site repo) and caches it for 10 minutes.

Tools: `get_profile`, `get_case_study`, `search_writing`, `contact`.
Transport: Streamable HTTP, stateless, plain JSON responses, at `POST /mcp`.

## Run locally

```bash
npm install
npm run dev          # data from the live site
npm run dev:local    # data from ../myportfolio/_site/profile.json
```

Server: `http://localhost:3000/mcp`. `GET /` shows a small status JSON.

For `dev:local`, build the site with `JEKYLL_ENV=production bundle exec jekyll build` first,
otherwise post URLs point at the `jekyll serve` address.

## Test locally

1. **Smoke test** (calls every tool): `npm run smoke`
   Against another URL: `npm run smoke -- https://mcp.aduttya.com/mcp`
2. **MCP Inspector** (browser UI): `npm run inspect`, choose transport "Streamable HTTP",
   URL `http://localhost:3000/mcp`, Connect, then Tools → List Tools → run any tool.
3. **Claude Code**: `claude mcp add --transport http ajay-local http://localhost:3000/mcp`,
   then ask Claude "what has Ajay written about embeddings?". Remove with `claude mcp remove ajay-local`.
4. **Claude.ai** can't reach localhost. To try the real connector before deploying, expose it
   with a tunnel (`cloudflared tunnel --url http://localhost:3000`) and add
   `https://<tunnel-host>/mcp` under Customize → Connectors → Add custom connector → No sign in.

## Deploy on MilesWeb (cPanel, Setup Node.js App)

1. `npm run build` locally.
2. Upload `package.json`, `package-lock.json` and `dist/` to the app root (e.g. `~/portfolio-mcp`).
3. cPanel → Setup Node.js App → Create Application:
   Node version 20 or 22 (18 minimum), mode Production, root `portfolio-mcp`,
   URL `mcp.aduttya.com`, startup file `dist/server.js`.
4. Run NPM Install, then Restart.
5. Optional env vars: `PROFILE_SOURCE` (URL or file path), `PROFILE_CACHE_SECONDS`.
6. DNS: point `mcp.aduttya.com` at the MilesWeb server, enable SSL (AutoSSL) for it.
7. Check: `npm run smoke -- https://mcp.aduttya.com/mcp`.

Do not hard-code a port: Passenger provides it through `PORT`.
