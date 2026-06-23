/**
 * tools.ts
 *
 * A small registry of sample tools. Each tool is described richly enough to be
 * rendered as an MCP tool definition (JSON Schema) AND as a compact CLI man
 * entry, and carries a deterministic mock handler so the harness actually
 * "executes" the scenario rather than only counting tokens.
 */

export type JsonType = "string" | "number" | "integer" | "boolean";

export interface ToolParam {
  readonly name: string;
  readonly type: JsonType;
  readonly description: string;
  readonly required: boolean;
}

export type ToolArgs = Record<string, string | number | boolean>;

export interface Tool {
  readonly name: string;
  /** One-line human summary (used by both channels). */
  readonly summary: string;
  /** Longer description used only by the verbose MCP channel. */
  readonly description: string;
  readonly params: readonly ToolParam[];
  /** Deterministic mock execution. */
  readonly run: (args: ToolArgs) => unknown;
}

export type ToolRegistry = ReadonlyMap<string, Tool>;

export function createRegistry(tools: readonly Tool[]): ToolRegistry {
  const map = new Map<string, Tool>();
  for (const t of tools) {
    if (map.has(t.name)) throw new Error(`duplicate tool: ${t.name}`);
    map.set(t.name, t);
  }
  return map;
}

/** The default catalogue of tools used by the demo scenario. */
export const DEFAULT_TOOLS: readonly Tool[] = [
  {
    name: "search_docs",
    summary: "Full-text search across the indexed documentation corpus.",
    description:
      "Performs a ranked full-text search over the indexed documentation " +
      "corpus and returns the top matching passages with relevance scores. " +
      "Supports an optional result limit and a language filter.",
    params: [
      { name: "query", type: "string", description: "Search query string.", required: true },
      { name: "limit", type: "integer", description: "Maximum number of hits to return.", required: false },
      { name: "lang", type: "string", description: "ISO language code filter, e.g. 'en' or 'ja'.", required: false },
    ],
    run: (args) => {
      const q = String(args.query ?? "");
      const limit = Number(args.limit ?? 3);
      const hits = Array.from({ length: Math.min(limit, 3) }, (_, i) => ({
        id: `doc-${i + 1}`,
        score: Number((1 - i * 0.17).toFixed(2)),
        snippet: `…relevant passage ${i + 1} for "${q}"…`,
      }));
      return { query: q, hits };
    },
  },
  {
    name: "read_file",
    summary: "Read a UTF-8 text file from the sandboxed workspace.",
    description:
      "Reads a UTF-8 encoded text file from the sandboxed project workspace " +
      "and returns its contents. An optional byte range may be supplied to " +
      "read only part of a large file.",
    params: [
      { name: "path", type: "string", description: "Workspace-relative file path.", required: true },
      { name: "maxBytes", type: "integer", description: "Truncate the result to this many bytes.", required: false },
    ],
    run: (args) => {
      const path = String(args.path ?? "");
      const body = `# ${path}\nexport const ready = true;\n`;
      return { path, bytes: body.length, content: body };
    },
  },
  {
    name: "list_dir",
    summary: "List the entries of a directory in the workspace.",
    description:
      "Lists the immediate child entries of a directory within the sandboxed " +
      "workspace, returning each entry's name and whether it is a directory.",
    params: [
      { name: "path", type: "string", description: "Workspace-relative directory path.", required: true },
    ],
    run: (args) => {
      const path = String(args.path ?? ".");
      return {
        path,
        entries: [
          { name: "src", dir: true },
          { name: "tests", dir: true },
          { name: "package.json", dir: false },
        ],
      };
    },
  },
  {
    name: "http_get",
    summary: "Perform an HTTP GET request and return status and body.",
    description:
      "Issues an HTTP GET request to the given URL and returns the response " +
      "status code, selected headers, and a (possibly truncated) body. " +
      "Intended for read-only retrieval of public resources.",
    params: [
      { name: "url", type: "string", description: "Absolute http(s) URL to fetch.", required: true },
      { name: "accept", type: "string", description: "Value for the Accept header.", required: false },
    ],
    run: (args) => {
      const url = String(args.url ?? "");
      return { url, status: 200, contentType: "application/json", body: `{"ok":true,"url":"${url}"}` };
    },
  },
  {
    name: "sql_query",
    summary: "Run a read-only SQL query against the analytics database.",
    description:
      "Executes a read-only SQL SELECT against the analytics database and " +
      "returns the resulting rows. Mutating statements are rejected. A row " +
      "limit guards against oversized result sets.",
    params: [
      { name: "sql", type: "string", description: "A single read-only SELECT statement.", required: true },
      { name: "rowLimit", type: "integer", description: "Maximum number of rows to return.", required: false },
    ],
    run: (args) => {
      const sql = String(args.sql ?? "");
      const rowLimit = Number(args.rowLimit ?? 2);
      const rows = Array.from({ length: Math.min(rowLimit, 2) }, (_, i) => ({
        day: `2026-06-${20 + i}`,
        agents: 1000 + i * 137,
      }));
      return { sql, rowCount: rows.length, rows };
    },
  },
];
