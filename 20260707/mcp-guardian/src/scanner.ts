/**
 * Scanner orchestration: parse manifests, run every detector, rank findings.
 */
import { DETECTORS } from "./detectors";
import {
  Finding,
  JsonSchema,
  McpServerManifest,
  McpTool,
  ScanResult,
} from "./types";

export class ManifestParseError extends Error {}

/**
 * Coerce arbitrary parsed JSON into an McpServerManifest. We are deliberately
 * permissive: malformed real-world manifests should still be *scanned*, not
 * rejected. Only a missing/invalid `name` is fatal.
 */
export function parseManifest(raw: unknown, sourceHint = "<manifest>"): McpServerManifest {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new ManifestParseError(`${sourceHint}: expected a JSON object at the top level`);
  }
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === "string" && obj.name.trim() ? obj.name : sourceHint;
  const manifest: McpServerManifest = { name };

  if (typeof obj.version === "string") manifest.version = obj.version;
  if (typeof obj.mutableTools === "boolean") manifest.mutableTools = obj.mutableTools;

  if (obj.transport && typeof obj.transport === "object") {
    const t = obj.transport as Record<string, unknown>;
    manifest.transport = {
      kind: typeof t.kind === "string" ? t.kind : "stdio",
      url: typeof t.url === "string" ? t.url : undefined,
    };
  }

  if (obj.auth && typeof obj.auth === "object") {
    const a = obj.auth as Record<string, unknown>;
    manifest.auth = {
      kind: typeof a.kind === "string" ? a.kind : "none",
      passthrough: a.passthrough === true,
    };
  }

  if (Array.isArray(obj.tools)) {
    manifest.tools = obj.tools
      .filter((t): t is Record<string, unknown> => typeof t === "object" && t !== null)
      .map((t): McpTool => ({
        name: typeof t.name === "string" ? t.name : "<unnamed>",
        description: typeof t.description === "string" ? t.description : undefined,
        inputSchema:
          t.inputSchema && typeof t.inputSchema === "object"
            ? (t.inputSchema as JsonSchema)
            : undefined,
        annotations:
          t.annotations && typeof t.annotations === "object"
            ? (t.annotations as McpTool["annotations"])
            : undefined,
      }));
  }

  return manifest;
}

/** Run every detector against one manifest and return ranked findings. */
export function scanManifest(manifest: McpServerManifest): ScanResult {
  const findings: Finding[] = [];
  for (const detector of DETECTORS) {
    findings.push(...detector(manifest));
  }
  findings.sort((a, b) => b.severity.index - a.severity.index);
  return { server: manifest.name, findings };
}

/** Convenience: parse then scan a raw JSON value. */
export function scan(raw: unknown, sourceHint?: string): ScanResult {
  return scanManifest(parseManifest(raw, sourceHint));
}

export interface Summary {
  servers: number;
  total: number;
  byTier: Record<number, number>;
  /** Highest tier observed across all scanned servers. */
  maxTier: number;
}

export function summarize(results: ScanResult[]): Summary {
  const byTier: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  let total = 0;
  let maxTier = 0;
  for (const r of results) {
    for (const f of r.findings) {
      byTier[f.severity.tier]++;
      total++;
      if (f.severity.tier > maxTier) maxTier = f.severity.tier;
    }
  }
  return { servers: results.length, total, byTier, maxTier };
}
