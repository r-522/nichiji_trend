/**
 * scenario.ts
 *
 * A representative multi-step agent task: research a topic, inspect the repo,
 * fetch a remote resource, and query analytics — exactly the kind of mixed
 * tool use where the channel's per-turn overhead compounds.
 */

import type { Scenario } from "./harness.ts";

export const DEFAULT_SCENARIO: Scenario = [
  { tool: "search_docs", args: { query: "mcp vs cli token cost", limit: 3, lang: "en" } },
  { tool: "list_dir", args: { path: "src" } },
  { tool: "read_file", args: { path: "src/harness.ts", maxBytes: 2048 } },
  { tool: "http_get", args: { url: "https://example.com/agents/stack", accept: "application/json" } },
  { tool: "sql_query", args: { sql: "SELECT day, agents FROM usage ORDER BY day DESC", rowLimit: 2 } },
  { tool: "search_docs", args: { query: "agent harness resident catalogue tax", limit: 2 } },
];
