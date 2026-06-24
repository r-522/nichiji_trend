/**
 * Calc agent — an A2A worker that evaluates arithmetic expressions.
 *
 * Skill `calculate`: given text containing an arithmetic expression
 * (`+ - * / % ^`, parentheses, decimals), returns the numeric result as
 * both a human-readable artifact and a structured DataPart.
 *
 * The evaluator is a hand-written shunting-yard parser — no `eval`, so
 * untrusted input from a peer agent can never execute code.
 */
import { newId } from "../ids.ts";
import { A2AServer } from "../a2a-server.ts";
import type { AgentExecutor, ExecutionContext } from "../a2a-server.ts";
import { textOfParts } from "../a2a-client.ts";
import type { AgentCard } from "../types.ts";

export function calcCard(url: string): AgentCard {
  return {
    protocolVersion: "0.3.0",
    name: "Calc Agent",
    description: "Evaluates arithmetic expressions safely.",
    url,
    preferredTransport: "JSONRPC",
    version: "1.0.0",
    capabilities: { streaming: true, stateTransitionHistory: true },
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["text/plain", "application/json"],
    provider: { organization: "a2a-agent-mesh" },
    skills: [
      {
        id: "calculate",
        name: "calculate",
        description:
          "Evaluate an arithmetic expression with + - * / % ^ and parentheses.",
        tags: ["math", "arithmetic"],
        examples: ["3 + 4 * 2", "(10 - 2) / 4", "2 ^ 10"],
      },
    ],
  };
}

const calcExecutor: AgentExecutor = async function* (ctx: ExecutionContext) {
  const input = textOfParts(ctx.message.parts).trim();
  yield { kind: "status", state: "working", text: `evaluating "${input}"` };

  const expr = extractExpression(input);
  if (!expr) {
    yield {
      kind: "status",
      state: "failed",
      text: "no arithmetic expression found in input",
    };
    return;
  }

  const value = evaluate(expr);
  yield {
    kind: "artifact",
    artifact: {
      artifactId: newId("art"),
      name: "calculation",
      parts: [
        { kind: "text", text: `${expr} = ${value}` },
        { kind: "data", data: { expression: expr, result: value } },
      ],
    },
  };
  yield { kind: "status", state: "completed", text: `result: ${value}` };
};

export function buildCalcServer(url: string): A2AServer {
  return new A2AServer(calcCard(url), calcExecutor);
}

/* ------------------------- expression engine ------------------------- */

/** Grab the longest run of characters that look like an arithmetic expression. */
export function extractExpression(text: string): string | null {
  const matches = text.match(/[-+*/%^().\d\s]+/g);
  if (!matches) return null;
  const best = matches
    .map((m) => m.trim())
    // Strip dangling operators / lone decimal points at either end.
    .map((m) => m.replace(/^[\s+*/%^.]+/, "").replace(/[\s+\-*/%^.]+$/, ""))
    .filter((m) => /\d/.test(m))
    .sort((a, b) => b.length - a.length)[0];
  return best ?? null;
}

type Token = { type: "num"; value: number } | { type: "op"; value: string } | { type: "paren"; value: "(" | ")" };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === " ") {
      i++;
    } else if (/[0-9.]/.test(ch)) {
      let num = "";
      while (i < expr.length && /[0-9.]/.test(expr[i])) num += expr[i++];
      tokens.push({ type: "num", value: Number(num) });
    } else if ("+-*/%^".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
    } else if (ch === "(" || ch === ")") {
      tokens.push({ type: "paren", value: ch });
      i++;
    } else {
      throw new Error(`unexpected character: ${ch}`);
    }
  }
  return tokens;
}

const PRECEDENCE: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 3 };
const RIGHT_ASSOC = new Set(["^"]);

/** Evaluate via shunting-yard to RPN, then fold the RPN stack. */
export function evaluate(expr: string): number {
  const tokens = tokenize(expr);
  const output: Token[] = [];
  const ops: Token[] = [];

  for (const tok of tokens) {
    if (tok.type === "num") {
      output.push(tok);
    } else if (tok.type === "op") {
      while (
        ops.length &&
        ops[ops.length - 1].type === "op" &&
        (RIGHT_ASSOC.has(tok.value)
          ? PRECEDENCE[(ops[ops.length - 1] as { value: string }).value] > PRECEDENCE[tok.value]
          : PRECEDENCE[(ops[ops.length - 1] as { value: string }).value] >= PRECEDENCE[tok.value])
      ) {
        output.push(ops.pop()!);
      }
      ops.push(tok);
    } else if (tok.value === "(") {
      ops.push(tok);
    } else {
      while (ops.length && !(ops[ops.length - 1].type === "paren")) {
        output.push(ops.pop()!);
      }
      if (!ops.length) throw new Error("mismatched parentheses");
      ops.pop(); // discard "("
    }
  }
  while (ops.length) {
    const op = ops.pop()!;
    if (op.type === "paren") throw new Error("mismatched parentheses");
    output.push(op);
  }

  const stack: number[] = [];
  for (const tok of output) {
    if (tok.type === "num") {
      stack.push(tok.value);
    } else {
      const b = stack.pop();
      const a = stack.pop();
      if (a === undefined || b === undefined) throw new Error("invalid expression");
      stack.push(apply((tok as { value: string }).value, a, b));
    }
  }
  if (stack.length !== 1) throw new Error("invalid expression");
  return stack[0];
}

function apply(op: string, a: number, b: number): number {
  switch (op) {
    case "+": return a + b;
    case "-": return a - b;
    case "*": return a * b;
    case "/": return a / b;
    case "%": return a % b;
    case "^": return a ** b;
    default: throw new Error(`unknown operator: ${op}`);
  }
}
