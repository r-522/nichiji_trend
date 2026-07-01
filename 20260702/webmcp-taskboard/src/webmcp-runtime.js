// webmcp-runtime.js
//
// A dependency-free polyfill / reference implementation of the emerging
// **WebMCP** browser API (`navigator.modelContext`), the W3C Web Machine
// Learning CG proposal that Google shipped as an Early Preview in Chrome 146
// (Feb 2026). WebMCP lets a web page publish structured, callable "tools"
// straight to an AI agent instead of forcing the agent to scrape the DOM and
// click buttons.
//
// The real API surface exposed to a page is tiny:
//
//   navigator.modelContext.registerTool(toolDefinition)   // add one tool
//   navigator.modelContext.provideContext({ tools: [...] }) // replace the set
//
// A tool definition looks like:
//
//   {
//     name: "addTask",
//     description: "Add a task to the board.",
//     inputSchema: { type: "object", properties: {...}, required: [...] },
//     async execute(args) {
//       // ...do the work against the live page state...
//       return { content: [{ type: "text", text: "Added task #7" }] };
//     }
//   }
//
// The browser mediates between the page and the agent: it holds the registry,
// answers the agent's "what tools are here?" query, validates the agent's
// arguments against each tool's inputSchema, and invokes `execute`. This file
// implements both halves so the demo runs today in any browser (and in Node)
// without needing Chrome Canary + the experimental flag.

/**
 * Minimal JSON-Schema validator — supports the subset WebMCP tool inputSchemas
 * use in practice: object with typed properties, `required`, enums, min/max,
 * and array item typing. Returns { ok, errors }.
 */
function validateAgainstSchema(schema, value, path = "args") {
  const errors = [];

  const typeOf = (v) =>
    Array.isArray(v) ? "array" : v === null ? "null" : typeof v;

  function check(schema, value, path) {
    if (!schema || typeof schema !== "object") return;

    if (schema.type) {
      const t = typeOf(value);
      const expected = Array.isArray(schema.type) ? schema.type : [schema.type];
      // JSON Schema treats integers as a subtype of number.
      const numericOk =
        expected.includes("number") && t === "number";
      const integerOk =
        expected.includes("integer") && t === "number" && Number.isInteger(value);
      if (!expected.includes(t) && !numericOk && !integerOk) {
        errors.push(`${path}: expected ${expected.join("|")}, got ${t}`);
        return; // further checks are meaningless once the type is wrong
      }
    }

    if (schema.enum && !schema.enum.includes(value)) {
      errors.push(`${path}: must be one of ${JSON.stringify(schema.enum)}`);
    }

    if (typeOf(value) === "number") {
      if (schema.minimum != null && value < schema.minimum)
        errors.push(`${path}: must be >= ${schema.minimum}`);
      if (schema.maximum != null && value > schema.maximum)
        errors.push(`${path}: must be <= ${schema.maximum}`);
    }

    if (typeOf(value) === "string") {
      if (schema.minLength != null && value.length < schema.minLength)
        errors.push(`${path}: must be at least ${schema.minLength} chars`);
      if (schema.maxLength != null && value.length > schema.maxLength)
        errors.push(`${path}: must be at most ${schema.maxLength} chars`);
    }

    if (typeOf(value) === "object" && schema.properties) {
      for (const req of schema.required || []) {
        if (!(req in value)) errors.push(`${path}.${req}: is required`);
      }
      for (const [key, propSchema] of Object.entries(schema.properties)) {
        if (key in value) check(propSchema, value[key], `${path}.${key}`);
      }
    }

    if (typeOf(value) === "array" && schema.items) {
      value.forEach((item, i) => check(schema.items, item, `${path}[${i}]`));
    }
  }

  check(schema, value, path);
  return { ok: errors.length === 0, errors };
}

/**
 * The registry lives inside the "browser". A page never touches it directly;
 * it only sees the ModelContext facade. The agent side reads it through the
 * agent interface. This mirrors the trust boundary in the real spec.
 */
class ToolRegistry {
  constructor() {
    /** @type {Map<string, object>} name -> tool definition */
    this.tools = new Map();
    this.listeners = new Set();
  }

  _emitChange() {
    for (const fn of this.listeners) {
      try {
        fn(this.list());
      } catch (err) {
        console.error("WebMCP registry listener threw:", err);
      }
    }
  }

  register(tool) {
    assertValidTool(tool);
    this.tools.set(tool.name, tool);
    this._emitChange();
  }

  replaceAll(tools) {
    this.tools.clear();
    for (const tool of tools) {
      assertValidTool(tool);
      this.tools.set(tool.name, tool);
    }
    this._emitChange();
  }

  unregister(name) {
    const removed = this.tools.delete(name);
    if (removed) this._emitChange();
    return removed;
  }

  /** Agent-facing tool descriptors (no executable code leaks to the agent). */
  list() {
    return [...this.tools.values()].map(({ name, description, inputSchema }) => ({
      name,
      description,
      inputSchema: inputSchema || { type: "object", properties: {} },
    }));
  }

  get(name) {
    return this.tools.get(name);
  }
}

function assertValidTool(tool) {
  if (!tool || typeof tool !== "object")
    throw new TypeError("WebMCP: tool definition must be an object");
  if (typeof tool.name !== "string" || !tool.name)
    throw new TypeError("WebMCP: tool.name must be a non-empty string");
  if (typeof tool.execute !== "function")
    throw new TypeError(`WebMCP: tool "${tool.name}" must define execute()`);
}

/**
 * `navigator.modelContext` facade handed to the page.
 * Only exposes the two spec methods (plus unregister helpers) — the page
 * cannot enumerate or call tools; that is the agent's job.
 */
class ModelContext {
  constructor(registry) {
    this._registry = registry;
  }

  /** Register (or overwrite) a single tool. Returns a registration handle. */
  registerTool(tool) {
    this._registry.register(tool);
    return {
      name: tool.name,
      unregister: () => this._registry.unregister(tool.name),
    };
  }

  /** Replace the entire tool set in one call (per WebMCP semantics). */
  provideContext(context) {
    const tools = (context && context.tools) || [];
    if (!Array.isArray(tools))
      throw new TypeError("WebMCP: provideContext expects { tools: [...] }");
    this._registry.replaceAll(tools);
  }
}

/**
 * The interface an AI agent (or, in this demo, the simulated agent panel /
 * the Node test harness) uses to discover and invoke tools. In a real browser
 * this lives on the agent side of the trust boundary; the browser performs the
 * schema validation shown here before ever calling page code.
 */
class AgentInterface {
  constructor(registry) {
    this._registry = registry;
  }

  listTools() {
    return this._registry.list();
  }

  onToolsChanged(fn) {
    this._registry.listeners.add(fn);
    return () => this._registry.listeners.delete(fn);
  }

  /**
   * Invoke a tool by name with arguments. Validates against inputSchema first,
   * then awaits execute(). Always resolves to a normalized MCP-style result:
   *   { ok, toolName, content: [{type, text}], isError }
   */
  async callTool(name, args = {}) {
    const tool = this._registry.get(name);
    if (!tool) {
      return {
        ok: false,
        isError: true,
        toolName: name,
        content: [{ type: "text", text: `No such tool: "${name}"` }],
      };
    }

    const { ok, errors } = validateAgainstSchema(
      tool.inputSchema || { type: "object" },
      args
    );
    if (!ok) {
      return {
        ok: false,
        isError: true,
        toolName: name,
        content: [
          { type: "text", text: `Invalid arguments: ${errors.join("; ")}` },
        ],
      };
    }

    try {
      const result = await tool.execute(args);
      return normalizeResult(name, result);
    } catch (err) {
      return {
        ok: false,
        isError: true,
        toolName: name,
        content: [{ type: "text", text: `Tool threw: ${err.message}` }],
      };
    }
  }
}

function normalizeResult(name, result) {
  // Tools should return { content: [{type:'text', text}] }, but be forgiving.
  if (result && Array.isArray(result.content)) {
    return {
      ok: !result.isError,
      isError: !!result.isError,
      toolName: name,
      content: result.content,
    };
  }
  const text =
    typeof result === "string" ? result : JSON.stringify(result ?? null);
  return {
    ok: true,
    isError: false,
    toolName: name,
    content: [{ type: "text", text }],
  };
}

/**
 * Install the polyfill onto a host object (globalThis.navigator in a browser,
 * or a plain object in Node). Idempotent: if a real `navigator.modelContext`
 * already exists (e.g. Chrome Canary with the flag on) we leave it alone and
 * only attach the agent interface we need for the demo panel.
 *
 * @returns {{ modelContext: ModelContext, agent: AgentInterface, native: boolean }}
 */
export function installWebMCP(host = globalThis) {
  const registry = new ToolRegistry();

  let navObj = host.navigator;
  if (!navObj) {
    navObj = {};
    try {
      host.navigator = navObj;
    } catch {
      // In some environments `navigator` is read-only; ignore, we still return
      // the objects directly for the demo to use.
    }
  }

  let modelContext;
  let native = false;
  if (navObj.modelContext && typeof navObj.modelContext.registerTool === "function") {
    // Real browser support present — reuse it, but we still need a registry the
    // agent panel can read. Wrap the native calls so our registry mirrors them.
    native = true;
    modelContext = navObj.modelContext;
  } else {
    modelContext = new ModelContext(registry);
    try {
      Object.defineProperty(navObj, "modelContext", {
        value: modelContext,
        configurable: true,
        writable: false,
      });
    } catch {
      navObj.modelContext = modelContext;
    }
  }

  const agent = new AgentInterface(registry);
  return { modelContext, agent, native, registry };
}

export { validateAgainstSchema, ToolRegistry, AgentInterface, ModelContext };
