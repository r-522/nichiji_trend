/**
 * channel.ts
 *
 * A "tool channel" is the strategy by which an agent harness exposes tools to
 * the model and exchanges calls/results with them. The two channels here are
 * the protagonists of the mid-2026 debate:
 *
 *   - McpChannel:  verbose, self-describing JSON-RPC 2.0 + JSON Schema.
 *   - CliChannel:  terse command-line man entries + raw stdout.
 *
 * Each channel can render the three things that consume context tokens:
 *   1. the tool catalogue resident in the prompt (definitions),
 *   2. the model's request to call a tool,
 *   3. the tool's result fed back into context.
 */

import type { Tool, ToolArgs, ToolRegistry } from "./tools.ts";

export interface Channel {
  readonly name: string;
  /** The tool catalogue text that stays resident in the model's context. */
  renderCatalogue(tools: ToolRegistry): string;
  /** The text the model emits to invoke a tool. */
  renderCall(tool: Tool, args: ToolArgs, id: number): string;
  /** The tool-result text fed back into the model's context. */
  renderResult(tool: Tool, result: unknown, id: number): string;
}

// ---------------------------------------------------------------------------
// MCP channel
// ---------------------------------------------------------------------------

function jsonSchema(tool: Tool): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const p of tool.params) {
    properties[p.name] = { type: p.type, description: p.description };
    if (p.required) required.push(p.name);
  }
  return {
    name: tool.name,
    description: tool.description,
    inputSchema: {
      type: "object",
      properties,
      required,
      additionalProperties: false,
    },
  };
}

export class McpChannel implements Channel {
  readonly name = "MCP (JSON-RPC 2.0 + JSON Schema)";

  renderCatalogue(tools: ToolRegistry): string {
    // The full tools/list result, exactly as it would be injected/resident.
    const list = [...tools.values()].map(jsonSchema);
    const envelope = {
      jsonrpc: "2.0",
      id: 0,
      result: { tools: list },
    };
    return JSON.stringify(envelope, null, 2);
  }

  renderCall(tool: Tool, args: ToolArgs, id: number): string {
    return JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "tools/call",
      params: { name: tool.name, arguments: args },
    });
  }

  renderResult(tool: Tool, result: unknown, id: number): string {
    return JSON.stringify({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: JSON.stringify(result) }],
        isError: false,
      },
    });
  }
}

// ---------------------------------------------------------------------------
// CLI channel
// ---------------------------------------------------------------------------

function cliUsage(tool: Tool): string {
  const args = tool.params
    .map((p) => (p.required ? `--${p.name} <${p.type}>` : `[--${p.name} <${p.type}>]`))
    .join(" ");
  return `${tool.name} ${args}`.trim();
}

function cliFlags(args: ToolArgs): string {
  return Object.entries(args)
    .map(([k, v]) => {
      const s = String(v);
      return /\s/.test(s) ? `--${k} ${JSON.stringify(s)}` : `--${k} ${s}`;
    })
    .join(" ");
}

/** Render a result as compact, line-oriented stdout instead of nested JSON. */
function asStdout(result: unknown): string {
  if (result === null || typeof result !== "object") return String(result);
  const obj = result as Record<string, unknown>;
  const lines: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    if (Array.isArray(value)) {
      lines.push(`${key}:`);
      for (const item of value) {
        if (item && typeof item === "object") {
          lines.push(
            "  " +
              Object.entries(item as Record<string, unknown>)
                .map(([k, v]) => `${k}=${v}`)
                .join(" "),
          );
        } else {
          lines.push(`  ${item}`);
        }
      }
    } else {
      lines.push(`${key}=${value}`);
    }
  }
  return lines.join("\n");
}

export class CliChannel implements Channel {
  readonly name = "CLI (man entries + raw stdout)";

  renderCatalogue(tools: ToolRegistry): string {
    // A terse man-page: one usage line + one summary line per tool.
    const lines: string[] = ["TOOLS — usage: <tool> [--flag value ...]"];
    for (const tool of tools.values()) {
      lines.push(`  ${cliUsage(tool)}`);
      lines.push(`      ${tool.summary}`);
    }
    return lines.join("\n");
  }

  renderCall(tool: Tool, args: ToolArgs, _id: number): string {
    return `$ ${tool.name} ${cliFlags(args)}`.trim();
  }

  renderResult(tool: Tool, result: unknown, _id: number): string {
    return asStdout(result);
  }
}
