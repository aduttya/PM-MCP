import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getProfile, type Post } from "./data.js";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

function json(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

function error(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

const STOPWORDS = new Set(
  ("a an and are about as at be by can do does for from get gets has have he his how i in is it its me my of on or " +
    "the their them this to was what when where which who why will with you your ajay yadav").split(" "),
);

// Light stemming so "citations", "cited" and "cite" all match: strip a common
// suffix, then match words that start with the stem.
function stem(word: string): string {
  for (const suffix of ["ations", "ation", "ings", "ing", "ies", "ied", "es", "ed", "s", "e"]) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) return word.slice(0, -suffix.length);
  }
  return word;
}

function termPatterns(query: string): RegExp[] {
  const words = query.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const stems = [...new Set(words.filter((w) => w.length > 1 && !STOPWORDS.has(w)).map(stem))];
  return stems.map((s) => new RegExp(`\\b${s}[a-z0-9]*`, "gi"));
}

function count(text: string, re: RegExp): number {
  return text.match(re)?.length ?? 0;
}

// Words found in nearly every post (like "AI") carry little weight; rare ones carry more.
function weights(posts: Post[], patterns: RegExp[]): number[] {
  return patterns.map((re) => {
    const df = posts.filter((p) => count(`${p.title} ${p.description ?? ""} ${p.text}`, re) > 0).length;
    return Math.log((posts.length + 1) / (df + 0.5));
  });
}

function score(post: Post, patterns: RegExp[], w: number[]): number {
  const desc = post.description ?? "";
  return patterns.reduce(
    (s, re, i) =>
      s + w[i] * ((count(post.title, re) ? 10 : 0) + (count(desc, re) ? 5 : 0) + Math.min(count(post.text, re), 15)),
    0,
  );
}

// Short, non-overlapping windows of text around query hits, so results stay small.
function snippets(text: string, patterns: RegExp[], max = 3, radius = 220): string[] {
  const hits = patterns.flatMap((re) => [...text.matchAll(re)].map((m) => m.index!)).sort((a, b) => a - b);
  const out: string[] = [];
  let lastEnd = 0;
  for (const i of hits) {
    if (i < lastEnd) continue;
    const start = Math.max(lastEnd, i - radius);
    const end = Math.min(text.length, i + radius);
    out.push((start > 0 ? "…" : "") + text.slice(start, end).trim() + (end < text.length ? "…" : ""));
    lastEnd = end;
    if (out.length >= max) break;
  }
  return out;
}

export function registerTools(server: McpServer) {
  server.registerTool(
    "get_profile",
    {
      title: "Get Ajay Yadav's profile",
      description:
        "Who Ajay Yadav is: current roles, focus areas, skills, case study summaries, research, tools, open source work and links. " +
        "Start here for any question about his background, experience or fit for a role or project.",
      annotations: READ_ONLY,
    },
    async () => {
      const p = await getProfile();
      const { writing, case_studies, ...rest } = p;
      return json({
        ...rest,
        case_studies: case_studies.map(({ id, name, role, period, summary, url }) => ({ id, name, role, period, summary, url })),
        writing: writing.map(({ slug, title, url, date, description }) => ({ slug, title, url, date, description })),
        note: "Use get_case_study for full case study detail and search_writing to find what he has written on a topic.",
      });
    },
  );

  server.registerTool(
    "get_case_study",
    {
      title: "Get a case study",
      description:
        "Full detail of one of Ajay's case studies: results, approach, what did not work, stack and links. " +
        "Pass the case study id or name from get_profile.",
      inputSchema: { id: z.string().describe("Case study id or name, e.g. 'apex-insights'") },
      annotations: READ_ONLY,
    },
    async ({ id }) => {
      const { case_studies } = await getProfile();
      const q = id.trim().toLowerCase();
      const match =
        case_studies.find((c) => c.id.toLowerCase() === q) ??
        case_studies.find((c) => c.name.toLowerCase() === q) ??
        case_studies.find((c) => c.id.toLowerCase().includes(q) || c.name.toLowerCase().includes(q));
      if (!match) {
        return error(`No case study matches "${id}". Available: ${case_studies.map((c) => `${c.id} (${c.name})`).join(", ")}`);
      }
      return json(match);
    },
  );

  server.registerTool(
    "search_writing",
    {
      title: "Search Ajay's writing",
      description:
        "Search Ajay's blog posts and research by keyword (e.g. 'AEO', 'embeddings', 'citations', 'GT3'). " +
        "Returns matching posts with URL, date and short excerpts around the matches. Cite the post URL when using it.",
      inputSchema: {
        query: z.string().min(1).describe("Keywords to search for"),
        limit: z.number().int().min(1).max(10).default(5).describe("Maximum posts to return"),
      },
      annotations: READ_ONLY,
    },
    async ({ query, limit }) => {
      const { writing } = await getProfile();
      const terms = termPatterns(query);
      if (terms.length === 0) return error("Query needs at least one meaningful keyword, e.g. 'AEO' or 'embeddings'.");
      const w = weights(writing, terms);
      const results = writing
        .map((post) => ({ post, s: score(post, terms, w) }))
        .filter((r) => r.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, limit)
        .map(({ post }) => ({
          title: post.title,
          url: post.url,
          date: post.date,
          description: post.description,
          excerpts: snippets(post.text, terms),
        }));
      return json({ query, count: results.length, results });
    },
  );

  server.registerTool(
    "contact",
    {
      title: "How to contact Ajay",
      description:
        "How to reach Ajay Yadav and what he is open to. For a website or AI visibility audit, it points to Neue Analyse.",
      annotations: READ_ONLY,
    },
    async () => {
      const { contact, links } = await getProfile();
      return json({ ...contact, links });
    },
  );
}
