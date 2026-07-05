/**
 * actions.ts — the action vocabulary the agent can emit.
 *
 * The model's job each turn is to look at the dehydrated page and pick exactly
 * one of these. `index` always refers to a FlatDomTree index from the last
 * observation, which is what makes the loop robust: no CSS selectors, no
 * pixel coordinates — just the integer the model was shown.
 */

export type Action =
  | { kind: "click"; index: number }
  | { kind: "type"; index: number; text: string }
  | { kind: "check"; index: number; value: boolean }
  | { kind: "select"; index: number; option: string }
  | { kind: "scroll"; direction: "up" | "down" }
  | { kind: "finish"; answer: string }
  | { kind: "fail"; reason: string };

export function describeAction(a: Action): string {
  switch (a.kind) {
    case "click":
      return `click #${a.index}`;
    case "type":
      return `type "${a.text}" into #${a.index}`;
    case "check":
      return `${a.value ? "check" : "uncheck"} #${a.index}`;
    case "select":
      return `select "${a.option}" in #${a.index}`;
    case "scroll":
      return `scroll ${a.direction}`;
    case "finish":
      return `finish: ${a.answer}`;
    case "fail":
      return `fail: ${a.reason}`;
  }
}
