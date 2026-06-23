/**
 * harness.ts
 *
 * A tiny agent harness. Given a tool registry, a channel, and a scenario (an
 * ordered list of tool calls a hypothetical agent decides to make), it:
 *
 *   1. actually executes each tool (mock handlers, deterministic), and
 *   2. accounts the context tokens the channel spends along the way.
 *
 * Token accounting models a realistic detail of LLM agent loops: the resident
 * tool catalogue is re-presented to the model on *every* turn (one turn per
 * tool call in this simplified model). MCP catalogues are large, so this
 * "resident tax" is where the headline cost gap comes from. We report both the
 * one-time catalogue cost and the amortized cost across all turns.
 */

import type { Channel } from "./channel.ts";
import { estimateTokens } from "./tokenizer.ts";
import type { ToolArgs, ToolRegistry } from "./tools.ts";

export interface ScenarioStep {
  readonly tool: string;
  readonly args: ToolArgs;
}

export type Scenario = readonly ScenarioStep[];

export interface StepResult {
  readonly tool: string;
  readonly callTokens: number;
  readonly resultTokens: number;
  readonly output: unknown;
}

export interface ChannelReport {
  readonly channel: string;
  /** Tokens for one copy of the tool catalogue. */
  readonly catalogueTokens: number;
  readonly steps: readonly StepResult[];
  readonly turns: number;
  /** Sum of all call + result tokens across the scenario. */
  readonly interactionTokens: number;
  /** catalogueTokens + interactionTokens (catalogue counted once). */
  readonly totalSingleCopy: number;
  /** catalogueTokens * turns + interactionTokens (resident on every turn). */
  readonly totalAmortized: number;
}

export function runScenario(
  registry: ToolRegistry,
  channel: Channel,
  scenario: Scenario,
): ChannelReport {
  const catalogueTokens = estimateTokens(channel.renderCatalogue(registry));

  const steps: StepResult[] = [];
  let interactionTokens = 0;

  scenario.forEach((step, index) => {
    const tool = registry.get(step.tool);
    if (!tool) throw new Error(`unknown tool in scenario: ${step.tool}`);
    const id = index + 1;

    const output = tool.run(step.args);
    const callTokens = estimateTokens(channel.renderCall(tool, step.args, id));
    const resultTokens = estimateTokens(channel.renderResult(tool, output, id));

    interactionTokens += callTokens + resultTokens;
    steps.push({ tool: tool.name, callTokens, resultTokens, output });
  });

  const turns = scenario.length;
  return {
    channel: channel.name,
    catalogueTokens,
    steps,
    turns,
    interactionTokens,
    totalSingleCopy: catalogueTokens + interactionTokens,
    totalAmortized: catalogueTokens * turns + interactionTokens,
  };
}

export interface Comparison {
  readonly mcp: ChannelReport;
  readonly cli: ChannelReport;
  /** How many times more tokens MCP spends, by the amortized measure. */
  readonly amortizedRatio: number;
  readonly singleCopyRatio: number;
  readonly tokensSaved: number;
}

export function compare(mcp: ChannelReport, cli: ChannelReport): Comparison {
  return {
    mcp,
    cli,
    amortizedRatio: round(mcp.totalAmortized / cli.totalAmortized),
    singleCopyRatio: round(mcp.totalSingleCopy / cli.totalSingleCopy),
    tokensSaved: mcp.totalAmortized - cli.totalAmortized,
  };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
