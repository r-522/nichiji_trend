/**
 * Planner abstraction.
 *
 * The `Planner` is the *expensive* component APC tries to avoid calling: in a
 * real system it is a frontier LLM doing multi-step planning. This file ships
 * a fully-offline `MockPlanner` (deterministic, skill-based) so the project
 * runs and is testable without any API keys, plus the interface you would
 * implement to plug in a real model (e.g. Claude).
 */

import { PlanStep } from "./types";

/** What a planner returns for a task. */
export interface PlannerResult {
  steps: PlanStep[];
  /** Literal entity values that should become template slots. */
  entities: string[];
  /** Tokens charged for producing this plan. */
  costTokens: number;
  /** Simulated planning latency in ms. */
  latencyMs: number;
}

export interface Planner {
  /** Produce a fresh plan for a task (the costly path). */
  plan(task: string): Promise<PlannerResult> | PlannerResult;
  /**
   * Estimate what a *fresh* plan would cost, used for baseline accounting on
   * cache hits (where we never actually call `plan`).
   */
  estimate(task: string): { costTokens: number; latencyMs: number };
}

/** A hand-written "skill" the mock planner knows how to plan for. */
interface Skill {
  name: string;
  /** Returns extracted [entities] if this skill applies, else null. */
  match(task: string): string[] | null;
  /** Build the plan steps given the extracted entities. */
  build(entities: string[]): PlanStep[];
}

const SKILLS: Skill[] = [
  {
    name: "weather",
    match(task) {
      const m = /weather\s+(?:in|for)\s+([a-z][a-z\s]*?)(?:\s+and\b|[,.]|$)/i.exec(
        task,
      );
      return m ? [m[1].trim()] : null;
    },
    build([city]) {
      return [
        { tool: "web_search", arg: `weather forecast ${city} next 24 hours` },
        { tool: "extract", arg: `temperature and rain chance for ${city}` },
        { tool: "summarize", arg: `concise weather briefing for ${city}` },
      ];
    },
  },
  {
    name: "stock",
    match(task) {
      const m = /stock\s+price\s+(?:of|for)\s+([a-z][a-z\s]*?)(?:\s+and\b|[,.]|$)/i.exec(
        task,
      );
      return m ? [m[1].trim()] : null;
    },
    build([company]) {
      return [
        { tool: "web_search", arg: `latest stock price ${company}` },
        { tool: "extract", arg: `current price and daily change for ${company}` },
        { tool: "summarize", arg: `market snapshot for ${company}` },
      ];
    },
  },
  {
    name: "wiki_summary",
    match(task) {
      const m = /summarize\s+(?:the\s+)?(?:wikipedia\s+)?article\s+(?:about|on)\s+([a-z][a-z\s]*?)(?:\s+and\b|[,.]|$)/i.exec(
        task,
      );
      return m ? [m[1].trim()] : null;
    },
    build([topic]) {
      return [
        { tool: "wiki_fetch", arg: `Wikipedia article about ${topic}` },
        { tool: "summarize", arg: `three-sentence summary of ${topic}` },
      ];
    },
  },
  {
    name: "restaurants",
    match(task) {
      const m = /find\s+([a-z][a-z\s]*?)\s+restaurants\s+in\s+([a-z][a-z\s]*?)(?:\s+and\b|[,.]|$)/i.exec(
        task,
      );
      return m ? [m[1].trim(), m[2].trim()] : null;
    },
    build([cuisine, city]) {
      return [
        { tool: "web_search", arg: `top ${cuisine} restaurants in ${city}` },
        { tool: "extract", arg: `name and rating of ${cuisine} places in ${city}` },
        { tool: "rank", arg: `best ${cuisine} restaurants in ${city} by rating` },
      ];
    },
  },
];

export interface MockPlannerOptions {
  /** Base token cost for a fresh plan. Default 1200. */
  baseCostTokens?: number;
  /** Extra tokens charged per ~4 characters of task. Default on. */
  costPerChar?: number;
  /** Base latency in ms for a fresh plan. Default 800. */
  baseLatencyMs?: number;
}

/**
 * Deterministic, offline planner. Costs scale with task length so that
 * baseline accounting is stable and reproducible (no wall-clock, no network).
 */
export class MockPlanner implements Planner {
  private baseCost: number;
  private costPerChar: number;
  private baseLatency: number;

  constructor(opts: MockPlannerOptions = {}) {
    this.baseCost = opts.baseCostTokens ?? 1200;
    this.costPerChar = opts.costPerChar ?? 6;
    this.baseLatency = opts.baseLatencyMs ?? 800;
  }

  estimate(task: string): { costTokens: number; latencyMs: number } {
    const costTokens = this.baseCost + task.length * this.costPerChar;
    const latencyMs = this.baseLatency + task.length * 3;
    return { costTokens, latencyMs };
  }

  plan(task: string): PlannerResult {
    const { costTokens, latencyMs } = this.estimate(task);
    for (const skill of SKILLS) {
      const entities = skill.match(task);
      if (entities) {
        return { steps: skill.build(entities), entities, costTokens, latencyMs };
      }
    }
    // Fallback generic plan (no recognised skill, no slots).
    return {
      steps: [
        { tool: "web_search", arg: task },
        { tool: "summarize", arg: `answer for: ${task}` },
      ],
      entities: [],
      costTokens,
      latencyMs,
    };
  }
}
