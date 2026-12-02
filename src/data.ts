import { readFile } from "node:fs/promises";

// Where profile.json comes from. A URL in production, or a local file path
// while testing (e.g. ../myportfolio/_site/profile.json after `jekyll build`).
const SOURCE = process.env.PROFILE_SOURCE ?? "https://aduttya.com/profile.json";
const CACHE_MS = Number(process.env.PROFILE_CACHE_SECONDS ?? 600) * 1000;

export interface Post {
  slug: string;
  title: string;
  url: string;
  date: string;
  description: string | null;
  text: string;
}

export interface CaseStudy {
  id: string;
  name: string;
  [key: string]: unknown;
}

export interface Profile {
  person: Record<string, unknown>;
  links: Record<string, unknown>;
  contact: Record<string, unknown>;
  case_studies: CaseStudy[];
  writing: Post[];
  [key: string]: unknown;
}

let cached: { data: Profile; at: number } | null = null;

async function load(): Promise<Profile> {
  const raw = /^https?:\/\//.test(SOURCE)
    ? await fetch(SOURCE, { headers: { accept: "application/json" } }).then((r) => {
        if (!r.ok) throw new Error(`profile fetch failed: HTTP ${r.status}`);
        return r.text();
      })
    : await readFile(SOURCE, "utf8");
  return JSON.parse(raw) as Profile;
}

export async function getProfile(): Promise<Profile> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.data;
  try {
    cached = { data: await load(), at: Date.now() };
  } catch (err) {
    // Serve stale data rather than fail if the site is briefly unreachable.
    if (cached) return cached.data;
    throw err;
  }
  return cached.data;
}

export const profileSource = SOURCE;
