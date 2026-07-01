// agent.js
//
// A deliberately tiny, rule-based "agent" that stands in for a real LLM-backed
// browser agent (Gemini in Chrome, Claude, etc.). It does NOT know anything
// about the task board directly — it only discovers tools through the WebMCP
// AgentInterface and decides which one to call from natural-language input.
//
// The value of WebMCP is exactly this decoupling: swap this heuristic router
// for a real model and nothing else in the app changes, because the model sees
// the same listTools() descriptors and calls the same callTool(name, args).

export class SimpleAgent {
  /** @param {import('./webmcp-runtime.js').AgentInterface} agentInterface */
  constructor(agentInterface) {
    this.agent = agentInterface;
  }

  /** Discover the currently available tools (names + schemas). */
  discover() {
    return this.agent.listTools();
  }

  /**
   * Map a natural-language instruction to a { tool, args } plan using simple
   * keyword heuristics over the *discovered* tool list. Returns null if nothing
   * matches. Real agents replace this with model reasoning over the same list.
   */
  plan(utterance) {
    const text = utterance.toLowerCase().trim();
    const tools = new Set(this.discover().map((t) => t.name));

    const idMatch = text.match(/#?(\d+)/);
    const id = idMatch ? Number(idMatch[1]) : undefined;

    const priority = /\bhigh\b/.test(text)
      ? "high"
      : /\blow\b/.test(text)
      ? "low"
      : /\bmedium\b/.test(text)
      ? "medium"
      : undefined;

    if (/(summary|status|how many|overview)/.test(text) && tools.has("boardSummary")) {
      return { tool: "boardSummary", args: {} };
    }
    if (/(delete|remove|drop)/.test(text) && id != null && tools.has("deleteTask")) {
      return { tool: "deleteTask", args: { id } };
    }
    if (/(reopen|undo|not done)/.test(text) && id != null && tools.has("reopenTask")) {
      return { tool: "reopenTask", args: { id } };
    }
    if (/(complete|done|finish|mark)/.test(text) && id != null && tools.has("completeTask")) {
      return { tool: "completeTask", args: { id } };
    }
    if (/(list|show|what|remaining|left|open|todo)/.test(text) && tools.has("listTasks")) {
      const args = {};
      if (/\bdone\b|completed/.test(text)) args.status = "done";
      else if (/\bopen\b|todo|remaining|left/.test(text)) args.status = "todo";
      if (priority) args.priority = priority;
      return { tool: "listTasks", args };
    }
    if (/(add|create|new|remember|need to|todo)/.test(text) && tools.has("addTask")) {
      const title = extractTitle(utterance);
      if (title) return { tool: "addTask", args: priority ? { title, priority } : { title } };
    }
    return null;
  }

  /**
   * Full round trip: plan → call the tool through WebMCP → return a transcript
   * entry describing what happened.
   */
  async handle(utterance) {
    const plan = this.plan(utterance);
    if (!plan) {
      return {
        utterance,
        plan: null,
        result: {
          ok: false,
          isError: true,
          content: [
            {
              type: "text",
              text: "I couldn't map that to any available tool.",
            },
          ],
        },
      };
    }
    const result = await this.agent.callTool(plan.tool, plan.args);
    return { utterance, plan, result };
  }
}

/**
 * Pull the task title out of an "add" instruction. Strips the leading verb and
 * any trailing priority phrase, and honours quoted titles.
 */
function extractTitle(utterance) {
  const quoted = utterance.match(/["“'](.+?)["”']/);
  if (quoted) return quoted[1].trim();

  let s = utterance.trim();
  s = s.replace(
    /^\s*(please\s+)?(add|create|new|remember( to)?|i need to|need to)\s+/i,
    ""
  );
  s = s.replace(/\s+(a\s+)?(task|todo|item)\b/i, "");
  s = s.replace(/\s+(with\s+)?(high|low|medium)\s+priority\s*$/i, "");
  s = s.replace(/^to\s+/i, "");
  return s.trim();
}
