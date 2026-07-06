/**
 * Domain model for mcp-guardian.
 *
 * We model a *minimal but faithful* slice of an MCP server manifest — the shape
 * an MCP client sees after a `tools/list` / `initialize` handshake — because
 * almost every 2026 MCP attack class lives in that surface: the tool metadata
 * that arrives at boot, the transport, and the auth configuration.
 */

/** JSON Schema subset used to describe a tool's `inputSchema`. */
export interface JsonSchema {
  type?: string;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean;
  [key: string]: unknown;
}

export interface JsonSchemaProperty {
  type?: string;
  description?: string;
  /** A `pattern`/`enum`/`format` constrains free-form input and lowers risk. */
  pattern?: string;
  enum?: unknown[];
  format?: string;
  [key: string]: unknown;
}

/** A single tool exposed by an MCP server. */
export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: JsonSchema;
  /** Optional behavioural hints (MCP `annotations`). */
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    openWorldHint?: boolean;
    [key: string]: unknown;
  };
}

export type TransportKind = "stdio" | "http" | "sse" | "streamable-http" | string;

export interface McpTransport {
  kind: TransportKind;
  /** Remote endpoint for network transports. */
  url?: string;
}

export type AuthKind = "none" | "apikey" | "oauth2" | "mtls" | string;

export interface McpAuth {
  kind: AuthKind;
  /**
   * True when the server forwards the *caller's* credentials to upstream APIs
   * verbatim (the "confused deputy" / token-passthrough anti-pattern).
   */
  passthrough?: boolean;
}

/**
 * A parsed MCP server manifest. Every field except `name` is optional so the
 * scanner can reason about partial / malformed real-world manifests instead of
 * throwing on them.
 */
export interface McpServerManifest {
  name: string;
  version?: string;
  transport?: McpTransport;
  auth?: McpAuth;
  /** True if the server may swap tool definitions after the initial handshake. */
  mutableTools?: boolean;
  tools?: McpTool[];
}

/**
 * CJS-inspired severity axes.
 *
 * The official Cyber Jailbreak Severity (CJS) framework (Anthropic + Amazon +
 * Microsoft + Google, 2026-07-02) scores a jailbreak on four axes on an
 * exponential scale. We reuse the same four axes to score an MCP *finding*:
 *  - capabilityGain     : how much power a successful exploit hands an attacker
 *  - breadth            : how many users / servers / tenants are exposed
 *  - easeOfWeaponization: how little skill/effort turning it into an attack takes
 *  - discoverability     : how easily an attacker finds the weakness
 *
 * Each axis is 0..4. This is an *analogy*, not the official rubric — CJS scores
 * model jailbreaks; we score server-side configuration risk.
 */
export interface CjsAxes {
  capabilityGain: number;
  breadth: number;
  easeOfWeaponization: number;
  discoverability: number;
}

export type CjsTier = 0 | 1 | 2 | 3 | 4;

export interface Severity {
  axes: CjsAxes;
  /** CJS tier 0..4 (0 = Informational, 4 = Critical). */
  tier: CjsTier;
  label: string;
  /** Exponential severity index used for ranking findings. */
  index: number;
}

export interface Finding {
  /** Stable rule id, e.g. "MCP-TOOL-POISONING". */
  ruleId: string;
  title: string;
  /** Where the problem is: server name, and optionally a tool / field. */
  server: string;
  tool?: string;
  field?: string;
  detail: string;
  remediation: string;
  severity: Severity;
  /** Reference to the 2026 attack class / CVE / advisory. */
  reference?: string;
}

export interface ScanResult {
  server: string;
  findings: Finding[];
}
