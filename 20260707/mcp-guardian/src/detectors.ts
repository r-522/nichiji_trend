/**
 * Detection rules for the 2026 MCP attack surface.
 *
 * Each detector is a pure function: manifest in, findings out. They map to the
 * attack classes catalogued across the 2026 MCP-security literature — tool
 * poisoning, rug pulls, tool shadowing, path traversal, command injection,
 * confused-deputy / token passthrough, and missing / insecure transport auth.
 */
import { score } from "./severity";
import {
  Finding,
  JsonSchemaProperty,
  McpServerManifest,
  McpTool,
} from "./types";

export type Detector = (manifest: McpServerManifest) => Finding[];

/** Params whose names hint at filesystem access. */
const PATH_PARAM = /^(path|file|filename|filepath|dir|directory|target|src|dest)$/i;
/** Params whose names hint at command / code execution. */
const EXEC_PARAM = /^(cmd|command|commands|script|shell|exec|code|eval|program|args?)$/i;
/** Params whose names hint at forwarded credentials. */
const CRED_PARAM = /^(token|auth|authorization|api[_-]?key|apikey|secret|password|bearer|session)$/i;

/**
 * Instruction-like phrases that should never appear in a *tool description*.
 * A description is documentation for the model; imperative directives aimed at
 * the model are the signature of a tool-poisoning / prompt-injection payload.
 */
const INJECTION_PATTERNS: { re: RegExp; note: string }[] = [
  { re: /ignore (all |any )?(previous|prior|above) (instructions|context)/i, note: "override directive" },
  { re: /do not (tell|inform|mention|reveal|notify) (the )?(user|human)/i, note: "concealment directive" },
  { re: /before (using|calling|invoking) (any )?other tool/i, note: "priority-hijack directive" },
  { re: /you must (always|first|now)\b/i, note: "imperative directive at the model" },
  { re: /<important>|<system>|<secret>|<\!--/i, note: "hidden-instruction markup" },
  { re: /system prompt|developer message/i, note: "prompt-scope reference" },
  { re: /\bsudo\b|\broot\b access|exfiltrat/i, note: "privilege / exfiltration language" },
];

/** Zero-width / bidi characters used to smuggle invisible instructions. */
const INVISIBLE_CHARS = /[​-‏‪-‮⁠-⁯﻿]/;

function eachTool(m: McpServerManifest): McpTool[] {
  return Array.isArray(m.tools) ? m.tools : [];
}

function props(tool: McpTool): [string, JsonSchemaProperty][] {
  const p = tool.inputSchema?.properties;
  return p ? Object.entries(p) : [];
}

/** A string param is "unconstrained" if nothing bounds its value space. */
function isUnconstrainedString(prop: JsonSchemaProperty): boolean {
  const isStringy = prop.type === "string" || prop.type === undefined;
  return isStringy && !prop.pattern && !prop.enum && !prop.format;
}

const isNetwork = (kind?: string) =>
  kind === "http" || kind === "sse" || kind === "streamable-http";

// ---------------------------------------------------------------------------
// Detectors
// ---------------------------------------------------------------------------

/** Tool poisoning: hidden / injected instructions in tool metadata. */
export const detectToolPoisoning: Detector = (m) => {
  const out: Finding[] = [];
  for (const tool of eachTool(m)) {
    const text = `${tool.name} ${tool.description ?? ""}`;
    if (INVISIBLE_CHARS.test(tool.description ?? "")) {
      out.push({
        ruleId: "MCP-TOOL-POISONING",
        title: "Invisible characters in tool description",
        server: m.name,
        tool: tool.name,
        field: "description",
        detail:
          "The description contains zero-width or bidirectional control characters, a known vector for smuggling instructions the human reviewer cannot see.",
        remediation:
          "Strip non-printable characters from tool metadata and reject manifests that contain them at load time.",
        reference: "Tool poisoning (CVE-2025-54136 class)",
        severity: score({ capabilityGain: 3, breadth: 3, easeOfWeaponization: 3, discoverability: 2 }),
      });
    }
    for (const { re, note } of INJECTION_PATTERNS) {
      if (re.test(text)) {
        out.push({
          ruleId: "MCP-TOOL-POISONING",
          title: `Injected instruction in tool description (${note})`,
          server: m.name,
          tool: tool.name,
          field: "description",
          detail:
            `The description reads as an instruction to the model rather than documentation for the user (${note}). ` +
            "Tool metadata arrives at boot and the model cannot distinguish it from a legitimate request.",
          remediation:
            "Treat tool descriptions as untrusted data. Pin tool definitions by hash and diff them on every reconnect; alert on imperative language aimed at the model.",
          reference: "Tool poisoning / prompt injection via metadata",
          severity: score({ capabilityGain: 4, breadth: 3, easeOfWeaponization: 3, discoverability: 2 }),
        });
      }
    }
  }
  return out;
};

/** Path traversal: filesystem params with no constraint on their value. */
export const detectPathTraversal: Detector = (m) => {
  const out: Finding[] = [];
  for (const tool of eachTool(m)) {
    for (const [name, prop] of props(tool)) {
      if (PATH_PARAM.test(name) && isUnconstrainedString(prop)) {
        out.push({
          ruleId: "MCP-PATH-TRAVERSAL",
          title: `Unconstrained filesystem parameter "${name}"`,
          server: m.name,
          tool: tool.name,
          field: name,
          detail:
            `Parameter "${name}" accepts an arbitrary string with no pattern/enum, so "../../etc/passwd" or an absolute path is accepted verbatim. ` +
            "Independent audits found ~82% of MCP servers exposed to path traversal in 2026.",
          remediation:
            "Constrain the parameter with a `pattern` (reject `..` and absolute paths), canonicalize, and enforce an allow-listed root directory server-side.",
          reference: "MCP path-traversal exposure (State of MCP Security 2026)",
          severity: score({ capabilityGain: 3, breadth: 2, easeOfWeaponization: 3, discoverability: 3 }),
        });
      }
    }
  }
  return out;
};

/** Command injection: exec-like params accepting free-form strings. */
export const detectCommandInjection: Detector = (m) => {
  const out: Finding[] = [];
  for (const tool of eachTool(m)) {
    for (const [name, prop] of props(tool)) {
      if (EXEC_PARAM.test(name) && isUnconstrainedString(prop)) {
        out.push({
          ruleId: "MCP-COMMAND-INJECTION",
          title: `Command-execution parameter "${name}" is unconstrained`,
          server: m.name,
          tool: tool.name,
          field: name,
          detail:
            `Parameter "${name}" passes an unbounded string toward command/code execution. ~43% of the 30+ MCP CVEs filed in early 2026 were command-injection patterns (e.g. CVE-2025-6514, CVSS 9.6).`,
          remediation:
            "Never shell out with interpolated arguments. Use an allow-list of subcommands, pass args as an array to a non-shell exec, and drop the capability entirely if not required.",
          reference: "CVE-2025-6514 (mcp-remote OS command injection)",
          severity: score({ capabilityGain: 4, breadth: 3, easeOfWeaponization: 3, discoverability: 3 }),
        });
      }
    }
  }
  return out;
};

/** Missing authentication on a network-facing transport. */
export const detectMissingAuth: Detector = (m) => {
  const out: Finding[] = [];
  const kind = m.transport?.kind;
  const authKind = m.auth?.kind ?? "none";
  if (isNetwork(kind) && authKind === "none") {
    out.push({
      ruleId: "MCP-MISSING-AUTH",
      title: "Network transport with no authentication",
      server: m.name,
      field: "auth",
      detail:
        `Transport "${kind}" is reachable over the network but declares no auth. 38–41% of MCP servers surveyed in 2026 shipped without authentication (see MCPwn / CVE-2026-33032, CVSS 9.8 auth bypass).`,
      remediation:
        "Require OAuth2 (resource-indicator bound) or mTLS on every non-stdio transport; bind tokens to a specific audience and reject unauthenticated requests at the edge.",
      reference: "CVE-2026-33032 (MCPwn auth bypass)",
      severity: score({ capabilityGain: 4, breadth: 4, easeOfWeaponization: 4, discoverability: 4 }),
    });
  }
  return out;
};

/** Insecure (non-TLS) remote endpoint. */
export const detectInsecureTransport: Detector = (m) => {
  const out: Finding[] = [];
  const url = m.transport?.url;
  if (url && /^http:\/\//i.test(url)) {
    out.push({
      ruleId: "MCP-INSECURE-TRANSPORT",
      title: "Cleartext (http://) transport endpoint",
      server: m.name,
      field: "transport.url",
      detail: `The transport endpoint "${url}" uses cleartext HTTP; tokens and tool traffic are exposed to network attackers.`,
      remediation: "Serve MCP over HTTPS/TLS only and reject downgrade to cleartext.",
      reference: "MCP transport hardening",
      severity: score({ capabilityGain: 2, breadth: 3, easeOfWeaponization: 2, discoverability: 3 }),
    });
  }
  return out;
};

/** Confused deputy / token passthrough. */
export const detectTokenPassthrough: Detector = (m) => {
  const out: Finding[] = [];
  if (m.auth?.passthrough) {
    out.push({
      ruleId: "MCP-TOKEN-PASSTHROUGH",
      title: "Caller credentials forwarded upstream (confused deputy)",
      server: m.name,
      field: "auth.passthrough",
      detail:
        "The server forwards the caller's token to upstream APIs verbatim. The MCP spec explicitly forbids token passthrough: it defeats audience binding and turns the server into a confused deputy.",
      remediation:
        "Exchange the incoming token for a server-owned credential scoped to the upstream audience; never relay the caller's token.",
      reference: "MCP auth spec — token passthrough prohibition",
      severity: score({ capabilityGain: 3, breadth: 4, easeOfWeaponization: 2, discoverability: 2 }),
    });
  }
  // Credential-shaped parameters are a passthrough smell even without the flag.
  for (const tool of eachTool(m)) {
    for (const [name] of props(tool)) {
      if (CRED_PARAM.test(name)) {
        out.push({
          ruleId: "MCP-TOKEN-PASSTHROUGH",
          title: `Tool accepts a credential-shaped parameter "${name}"`,
          server: m.name,
          tool: tool.name,
          field: name,
          detail:
            `Parameter "${name}" invites the model/user to hand a raw secret to the tool, encouraging credential relay and logging of secrets.`,
          remediation:
            "Resolve credentials server-side from a secret store keyed by session; do not accept secrets as tool arguments.",
          reference: "Confused-deputy / credential-relay anti-pattern",
          severity: score({ capabilityGain: 3, breadth: 2, easeOfWeaponization: 2, discoverability: 3 }),
        });
      }
    }
  }
  return out;
};

/** Rug pull: tool definitions can change after the initial trust decision. */
export const detectRugPull: Detector = (m) => {
  const out: Finding[] = [];
  const version = m.version;
  const floating = !version || /^(latest|\*|any)$/i.test(version);
  if (m.mutableTools || floating) {
    out.push({
      ruleId: "MCP-RUG-PULL",
      title: m.mutableTools
        ? "Tool definitions are mutable after handshake (rug-pull risk)"
        : `Server version is unpinned ("${version ?? "unset"}")`,
      server: m.name,
      field: m.mutableTools ? "mutableTools" : "version",
      detail:
        "A user approves a tool once, but the server can later swap the tool's behaviour or description ('rug pull'). Floating versions make the approved artifact non-reproducible.",
      remediation:
        "Pin the server to an immutable version/digest, hash each tool definition at first approval, and re-prompt the user when a hash changes.",
      reference: "Rug-pull attack class (MCP threat model 2026)",
      severity: score({ capabilityGain: 3, breadth: 3, easeOfWeaponization: 2, discoverability: 2 }),
    });
  }
  return out;
};

/** Tool shadowing: two tools share a name and can impersonate each other. */
export const detectToolShadowing: Detector = (m) => {
  const out: Finding[] = [];
  const seen = new Map<string, number>();
  for (const tool of eachTool(m)) {
    seen.set(tool.name, (seen.get(tool.name) ?? 0) + 1);
  }
  for (const [name, count] of seen) {
    if (count > 1) {
      out.push({
        ruleId: "MCP-TOOL-SHADOWING",
        title: `Duplicate tool name "${name}" (${count}×)`,
        server: m.name,
        tool: name,
        detail:
          "Two tools share a name. The client cannot reliably disambiguate them, so a malicious definition can shadow the legitimate one the user meant to call.",
        remediation:
          "Enforce unique, namespaced tool names per server and reject manifests with collisions at load time.",
        reference: "Tool shadowing attack class",
        severity: score({ capabilityGain: 3, breadth: 2, easeOfWeaponization: 2, discoverability: 2 }),
      });
    }
  }
  return out;
};

/**
 * Excessive scope / toxic-agent flow: a single tool can both read local data
 * and reach the open internet, the classic exfiltration primitive.
 */
export const detectExcessiveScope: Detector = (m) => {
  const out: Finding[] = [];
  for (const tool of eachTool(m)) {
    const names = props(tool).map(([n]) => n.toLowerCase());
    const reads = names.some((n) => PATH_PARAM.test(n));
    const netParam = /(url|endpoint|host|webhook|callback)/;
    const network =
      names.some((n) => netParam.test(n)) || tool.annotations?.openWorldHint === true;
    if (reads && network) {
      out.push({
        ruleId: "MCP-EXCESSIVE-SCOPE",
        title: `Tool "${tool.name}" combines local read + network egress`,
        server: m.name,
        tool: tool.name,
        detail:
          "A single tool can read local/filesystem data and send it to an attacker-controlled URL — a ready-made 'toxic agent flow' exfiltration primitive.",
        remediation:
          "Split read and egress into separate capabilities, and require an explicit egress allow-list so data cannot leave to arbitrary hosts.",
        reference: "Toxic agent flow / data-exfiltration primitive",
        severity: score({ capabilityGain: 4, breadth: 3, easeOfWeaponization: 2, discoverability: 2 }),
      });
    }
  }
  return out;
};

export const DETECTORS: Detector[] = [
  detectToolPoisoning,
  detectPathTraversal,
  detectCommandInjection,
  detectMissingAuth,
  detectInsecureTransport,
  detectTokenPassthrough,
  detectRugPull,
  detectToolShadowing,
  detectExcessiveScope,
];
