# WebMCP Task Board

An **agent-ready web app**: a task board that publishes its actions to AI
agents through the emerging **WebMCP** browser API
(`navigator.modelContext`). Instead of forcing an agent to visually parse the
page and click buttons, the page hands the agent a set of typed, documented
**tools** — `addTask`, `listTasks`, `completeTask`, `deleteTask`, `boardSummary`…

Written in **JavaScript (ES Modules)** with **zero dependencies**. The same
modules run in the browser *and* in a headless Node test harness.

![screenshot](./screenshot.png)

## Why this exists

WebMCP is a W3C Web Machine Learning CG proposal (developed by Google and
Microsoft) that Google shipped as an **Early Preview in Chrome 146
(Feb 2026)**. It is the "server side" of the agentic web: any website can
declare structured tools, and a browser agent (Gemini in Chrome, Claude, etc.)
discovers and calls them directly — reliably, with typed arguments, instead of
brittle DOM scraping and pixel-clicking.

The page-facing API is tiny:

```js
navigator.modelContext.registerTool(toolDefinition);     // add one tool
navigator.modelContext.provideContext({ tools: [...] });  // replace the set
```

A tool definition:

```js
navigator.modelContext.registerTool({
  name: "addTask",
  description: "Add a new task to the board.",
  inputSchema: {
    type: "object",
    properties: {
      title: { type: "string", minLength: 1 },
      priority: { type: "string", enum: ["low", "medium", "high"] },
    },
    required: ["title"],
  },
  async execute({ title, priority = "medium" }) {
    const task = store.add(title, priority);
    return { content: [{ type: "text", text: `Added task #${task.id}` }] };
  },
});
```

Because WebMCP only ships in Chrome Canary behind a flag today, this project
includes a small **polyfill** (`src/webmcp-runtime.js`) that implements
`navigator.modelContext` — plus the browser-side mediation (a tool registry and
JSON-Schema argument validation) and an **agent interface** (`listTools()` /
`callTool()`). If a real `navigator.modelContext` is present, the polyfill
detects it and steps aside.

## Run it

```bash
# 1. Static demo in the browser (zero deps)
node server.mjs          # or: npm start
#    open http://localhost:8080/

# 2. Headless proof of the full round trip (page → agent → tool)
npm test                 # node test/harness.mjs  → 9 checks
```

No `npm install` needed — there are no dependencies.

## What the demo shows

- **Left panel — the human board.** Add / complete / reopen / delete tasks.
- **Right panel — a simulated AI agent.** It has *no* direct access to the
  board. It can only `listTools()` and `callTool()` through WebMCP. Type
  natural language (`add "write the blog post" with high priority`,
  `mark #1 done`, `what's the status?`) and watch it pick a tool, call it, and
  mutate the **same** shared state a human click would.

Swap the toy rule-based agent (`src/agent.js`) for a real LLM and nothing else
changes — that decoupling is the whole point of WebMCP.

## Project layout

```
webmcp-taskboard/
├── package.json            # type:module, start + test scripts, no deps
├── server.mjs              # tiny zero-dep static server
├── src/
│   ├── webmcp-runtime.js   # navigator.modelContext polyfill + registry
│   │                       #   + JSON-Schema validation + agent interface
│   ├── store.js            # framework-free task domain model
│   ├── register-tools.js   # publishes the board's 6 WebMCP tools
│   └── agent.js            # rule-based stand-in for an LLM browser agent
├── public/
│   ├── index.html          # UI: board + agent console
│   ├── styles.css
│   └── main.js             # DOM wiring (browser entry point)
└── test/
    └── harness.mjs         # headless end-to-end checks (node:assert)
```

## Design notes

- **One shared store.** Agent tool calls and human clicks both go through the
  same `TaskStore`, so their effects are identical and always consistent.
- **Trust boundary.** The page can only *register* tools; it cannot enumerate
  or invoke them. The agent side does discovery and invocation. The "browser"
  (the runtime) validates every agent argument against the tool's `inputSchema`
  **before** page code runs — mirroring the real spec's security model.
- **Safe by construction.** Tool results follow MCP's `{ content: [{type,text}] }`
  shape; the DOM renderer uses `textContent`, never `innerHTML`, for user data.

## License

MIT.
