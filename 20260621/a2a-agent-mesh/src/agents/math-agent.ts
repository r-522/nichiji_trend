/**
 * Math Agent — a leaf A2A agent exposing a single "calculate" skill.
 *
 * It evaluates simple arithmetic expressions (e.g. "12 * (3 + 4)") and
 * streams intermediate progress so streaming clients can observe the work.
 */

import { A2AServer, type ExecutionContext } from "../server.ts";
import type { AgentCard } from "../types.ts";

export const MATH_AGENT_CARD: AgentCard = {
  protocolVersion: "1.0",
  name: "Math Agent",
  description: "Evaluates arithmetic expressions safely.",
  url: "http://127.0.0.1:4001/",
  version: "1.0.0",
  capabilities: {
    streaming: true,
    pushNotifications: false,
    stateTransitionHistory: true,
  },
  defaultInputModes: ["text/plain"],
  defaultOutputModes: ["text/plain"],
  skills: [
    {
      id: "calculate",
      name: "Calculate",
      description: "Evaluate an arithmetic expression with + - * / and parentheses.",
      tags: ["math", "arithmetic", "calculator"],
      examples: ["2 + 2", "12 * (3 + 4)", "(100 - 28) / 9"],
    },
  ],
};

/**
 * A deliberately small, safe arithmetic evaluator (no `eval`).
 * Recursive-descent parser over +, -, *, /, parentheses and decimals.
 */
export function evaluateExpression(input: string): number {
  let pos = 0;
  const src = input.replace(/\s+/g, "");

  function peek(): string {
    return src[pos] ?? "";
  }

  function parseExpr(): number {
    let value = parseTerm();
    while (peek() === "+" || peek() === "-") {
      const op = src[pos++];
      const rhs = parseTerm();
      value = op === "+" ? value + rhs : value - rhs;
    }
    return value;
  }

  function parseTerm(): number {
    let value = parseFactor();
    while (peek() === "*" || peek() === "/") {
      const op = src[pos++];
      const rhs = parseFactor();
      if (op === "/" && rhs === 0) throw new Error("division by zero");
      value = op === "*" ? value * rhs : value / rhs;
    }
    return value;
  }

  function parseFactor(): number {
    if (peek() === "(") {
      pos++; // consume "("
      const value = parseExpr();
      if (peek() !== ")") throw new Error("missing closing parenthesis");
      pos++; // consume ")"
      return value;
    }
    if (peek() === "-") {
      pos++;
      return -parseFactor();
    }
    return parseNumber();
  }

  function parseNumber(): number {
    const start = pos;
    while (/[0-9.]/.test(peek())) pos++;
    const token = src.slice(start, pos);
    if (token === "") throw new Error(`unexpected token at position ${pos}`);
    const n = Number(token);
    if (Number.isNaN(n)) throw new Error(`invalid number: ${token}`);
    return n;
  }

  const result = parseExpr();
  if (pos !== src.length) throw new Error(`unexpected token: '${src.slice(pos)}'`);
  return result;
}

const executor = async (ctx: ExecutionContext): Promise<void> => {
  const text = ctx.userMessage.parts
    .map((p) => (p.kind === "text" ? p.text : ""))
    .join(" ")
    .trim();

  ctx.updateStatus("working", `Parsing expression: "${text}"`);
  // Yield once so streaming subscribers can observe the "working" update.
  await new Promise((r) => setTimeout(r, 10));

  if (ctx.isCancelled()) return;

  try {
    const result = evaluateExpression(text);
    ctx.reply(`${text} = ${result}`, "result");
    ctx.updateStatus("completed", "Calculation finished.");
  } catch (err) {
    ctx.updateStatus("failed", `Could not evaluate "${text}": ${String(err)}`);
  }
};

export function createMathAgent(): A2AServer {
  return new A2AServer(MATH_AGENT_CARD, executor);
}
