import type { AgentCard } from "../types.ts";
import type { AgentExecutor, RequestContext } from "../executor.ts";
import { messageText } from "../parts.ts";
import { textPart, dataPart } from "../parts.ts";

/**
 * Safe arithmetic evaluator (shunting-yard). Supports + - * / % ^, parentheses
 * and unary minus. Deliberately does NOT use eval(), so it is safe on untrusted
 * input arriving over A2A.
 */
export function evalArithmetic(expr: string): number {
  const tokens = expr.match(/\d+\.?\d*|[()+\-*/%^]/g);
  if (!tokens) throw new Error(`No arithmetic expression found in: "${expr}"`);

  const prec: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 3 };
  const rightAssoc = new Set(["^"]);
  const output: (number | string)[] = [];
  const ops: string[] = [];
  let prev: string | null = null;

  for (const tok of tokens) {
    if (/^\d/.test(tok)) {
      output.push(Number(tok));
    } else if (tok === "(") {
      ops.push(tok);
    } else if (tok === ")") {
      while (ops.length && ops[ops.length - 1] !== "(") output.push(ops.pop()!);
      if (ops.pop() !== "(") throw new Error("Mismatched parentheses");
    } else {
      // Unary minus: '-' at start or after another operator / '('.
      let op = tok;
      if (op === "-" && (prev === null || prev === "(" || prec[prev] !== undefined)) {
        output.push(0);
      }
      while (
        ops.length &&
        ops[ops.length - 1] !== "(" &&
        (prec[ops[ops.length - 1]] > prec[op] ||
          (prec[ops[ops.length - 1]] === prec[op] && !rightAssoc.has(op)))
      ) {
        output.push(ops.pop()!);
      }
      ops.push(op);
    }
    prev = tok;
  }
  while (ops.length) {
    const op = ops.pop()!;
    if (op === "(") throw new Error("Mismatched parentheses");
    output.push(op);
  }

  const stack: number[] = [];
  for (const tok of output) {
    if (typeof tok === "number") {
      stack.push(tok);
      continue;
    }
    const b = stack.pop();
    const a = stack.pop();
    if (a === undefined || b === undefined) throw new Error("Malformed expression");
    switch (tok) {
      case "+": stack.push(a + b); break;
      case "-": stack.push(a - b); break;
      case "*": stack.push(a * b); break;
      case "/": stack.push(a / b); break;
      case "%": stack.push(a % b); break;
      case "^": stack.push(a ** b); break;
      default: throw new Error(`Unknown operator ${tok}`);
    }
  }
  if (stack.length !== 1) throw new Error("Malformed expression");
  return stack[0];
}

class MathExecutor implements AgentExecutor {
  async execute(ctx: RequestContext): Promise<void> {
    const expr = messageText(ctx.message);
    const result = evalArithmetic(expr);
    ctx.updater.addArtifact(
      [textPart(String(result)), dataPart({ expression: expr, result })],
      "arithmetic-result",
      `Evaluation of "${expr}"`,
    );
    ctx.updater.complete(`Computed ${expr} = ${result}`);
  }
}

export const mathAgentCard: AgentCard = {
  protocolVersion: "0.3.0",
  name: "Math Agent",
  description: "Evaluates arithmetic expressions safely (no eval).",
  url: "http://127.0.0.1:0/",
  version: "1.0.0",
  provider: { organization: "a2a-agent-mesh" },
  capabilities: { streaming: false, pushNotifications: false },
  defaultInputModes: ["text/plain"],
  defaultOutputModes: ["text/plain", "application/json"],
  skills: [
    {
      id: "arithmetic",
      name: "Arithmetic Evaluation",
      description: "Evaluate an arithmetic expression with + - * / % ^ and parentheses.",
      tags: ["math", "calculator", "arithmetic"],
      examples: ["2 + 3 * 4", "(10 - 2) / 4", "2 ^ 10"],
    },
  ],
};

export const mathExecutor = new MathExecutor();
