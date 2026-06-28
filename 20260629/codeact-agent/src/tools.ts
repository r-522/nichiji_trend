// The toolset exposed to the agent's sandbox.
//
// These are deterministic, offline tools backed by a small in-memory corpus so
// the demo runs anywhere with no network or API keys. Swap `fn` bodies for real
// HTTP/DB/filesystem calls and the agent loop is unchanged — that flexibility is
// exactly the appeal of code-as-action over rigid JSON schemas.

import type { ToolSpec } from "./types.ts";

interface RepoRecord {
  name: string;
  stars: number;
  language: string;
  topic: string;
  url: string;
  summary: string;
}

// A tiny snapshot of the 2026 agent-framework landscape used by the demo.
const CORPUS: RepoRecord[] = [
  {
    name: "smolagents",
    stars: 21800,
    language: "Python",
    topic: "code-as-action",
    url: "https://github.com/huggingface/smolagents",
    summary: "Barebones library for agents that think in code; CodeAgent writes actions as Python.",
  },
  {
    name: "opencode",
    stars: 160000,
    language: "TypeScript",
    topic: "coding-agent",
    url: "https://github.com/opencode-ai/opencode",
    summary: "Model-agnostic open-source coding agent; client-server, LSP-aware, subagents.",
  },
  {
    name: "CodeAct",
    stars: 4200,
    language: "Python",
    topic: "code-as-action",
    url: "https://github.com/xingyaoww/code-act",
    summary: "Executable code actions paper/impl; ~20% higher success vs JSON tool calls.",
  },
  {
    name: "dify",
    stars: 92000,
    language: "TypeScript",
    topic: "workflow-orchestration",
    url: "https://github.com/langgenius/dify",
    summary: "Visual workflow orchestration platform for LLM apps.",
  },
  {
    name: "firecrawl",
    stars: 31000,
    language: "TypeScript",
    topic: "data-ingestion",
    url: "https://github.com/mendableai/firecrawl",
    summary: "Turn websites into LLM-ready data for ingestion pipelines.",
  },
];

function norm(s: string): string {
  return s.toLowerCase();
}

/** Builds the toolset. Each tool is a plain callable plus prompt metadata. */
export function buildToolset(): ToolSpec[] {
  return [
    {
      name: "webSearch",
      signature: "webSearch(query: string): {name, stars, topic, url, summary}[]",
      description:
        "Search the (offline) tech corpus. Matches name/topic/summary, returns ranked records.",
      fn: (query: unknown) => {
        const q = norm(String(query ?? ""));
        const terms = q.split(/\s+/).filter(Boolean);
        const scored = CORPUS.map((r) => {
          const hay = norm(`${r.name} ${r.topic} ${r.summary} ${r.language}`);
          const score = terms.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
          return { r, score };
        })
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score || b.r.stars - a.r.stars)
          .map((x) => ({
            name: x.r.name,
            stars: x.r.stars,
            topic: x.r.topic,
            url: x.r.url,
            summary: x.r.summary,
          }));
        return scored;
      },
    },
    {
      name: "getRepo",
      signature: "getRepo(name: string): RepoRecord | null",
      description: "Fetch the full record for one repository by exact (case-insensitive) name.",
      fn: (name: unknown) => {
        const key = norm(String(name ?? ""));
        return CORPUS.find((r) => norm(r.name) === key) ?? null;
      },
    },
    {
      name: "listTopics",
      signature: "listTopics(): string[]",
      description: "List the distinct topics present in the corpus.",
      fn: () => Array.from(new Set(CORPUS.map((r) => r.topic))).sort(),
    },
  ];
}
