/**
 * Calc agent — evaluates a safe arithmetic expression and returns the result.
 *
 * The expression is parsed by a tiny recursive-descent evaluator (no `eval`),
 * so the agent does real, deterministic work without any external service.
 */

import { A2AServer, HandlerResult } from "../server.js";
import { AgentCard, Message } from "../types.js";

export const calcCard: AgentCard = {
  protocolVersion: "0.3.0",
  name: "calc-agent",
  description: "Evaluates basic arithmetic expressions (+ - * / and parentheses).",
  url: "http://127.0.0.1:0/",
  version: "1.0.0",
  capabilities: { streaming: false, pushNotifications: false },
  defaultInputModes: ["text"],
  defaultOutputModes: ["data", "text"],
  skills: [
    {
      id: "evaluate-expression",
      name: "Evaluate expression",
      description: "Computes the numeric value of an arithmetic expression.",
      tags: ["math", "compute", "arithmetic"],
      examples: ["2 + 2", "(3 + 4) * 5", "10 / 4 - 1"],
    },
  ],
};

/** Tokenize + evaluate `+ - * /` with parentheses and decimals. */
export function evaluate(expr: string): number {
  const tokens = expr.match(/\d+\.?\d*|[()+\-*/]/g);
  if (!tokens) throw new Error("no arithmetic tokens found");
  let pos = 0;

  const peek = () => tokens[pos];
  const eat = () => tokens[pos++];

  // expression := term (("+" | "-") term)*
  function parseExpr(): number {
    let value = parseTerm();
    while (peek() === "+" || peek() === "-") {
      value = eat() === "+" ? value + parseTerm() : value - parseTerm();
    }
    return value;
  }
  // term := factor (("*" | "/") factor)*
  function parseTerm(): number {
    let value = parseFactor();
    while (peek() === "*" || peek() === "/") {
      const op = eat();
      const rhs = parseFactor();
      if (op === "/") {
        if (rhs === 0) throw new Error("division by zero");
        value /= rhs;
      } else {
        value *= rhs;
      }
    }
    return value;
  }
  // factor := number | "(" expression ")" | "-" factor
  function parseFactor(): number {
    const tok = eat();
    if (tok === "(") {
      const value = parseExpr();
      if (eat() !== ")") throw new Error("missing closing parenthesis");
      return value;
    }
    if (tok === "-") return -parseFactor();
    const n = Number(tok);
    if (Number.isNaN(n)) throw new Error(`unexpected token: ${tok}`);
    return n;
  }

  const result = parseExpr();
  if (pos !== tokens.length) throw new Error("trailing tokens after expression");
  return result;
}

export function handleCalc(message: Message): HandlerResult {
  const text = message.parts
    .map((p) => (p.kind === "text" ? p.text : ""))
    .join(" ")
    .trim();
  const value = evaluate(text);
  return {
    artifactName: "calculation",
    parts: [
      { kind: "data", data: { expression: text, result: value } },
      { kind: "text", text: `${text} = ${value}` },
    ],
  };
}

export function createCalcAgent(): A2AServer {
  return new A2AServer(structuredClone(calcCard), handleCalc);
}
