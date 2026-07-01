// register-tools.js
//
// Publishes the task board's capabilities to any AI agent through WebMCP.
// This is the whole point of the standard: instead of the agent guessing which
// DOM node is the "Add" button, the page hands it a typed, documented tool.
//
// Each tool's `execute` runs against the *same* TaskStore the human UI uses, so
// an agent action and a click are indistinguishable to the rest of the app.

/**
 * @param {import('./store.js').TaskStore} store
 * @param {{registerTool: Function, provideContext: Function}} modelContext
 *        typically `navigator.modelContext`
 */
export function registerTaskBoardTools(store, modelContext) {
  const text = (t) => ({ content: [{ type: "text", text: t }] });
  const fmt = (t) =>
    `#${t.id} [${t.status === "done" ? "x" : " "}] (${t.priority}) ${t.title}`;

  const tools = [
    {
      name: "addTask",
      description:
        "Add a new task to the board. Returns the created task id. Use this " +
        "when the user wants to remember, capture, or schedule something to do.",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string", minLength: 1, description: "What to do." },
          priority: {
            type: "string",
            enum: ["low", "medium", "high"],
            description: "Task priority. Defaults to medium.",
          },
        },
        required: ["title"],
      },
      async execute({ title, priority = "medium" }) {
        const task = store.add(title, priority);
        return text(`Added task ${fmt(task)}`);
      },
    },
    {
      name: "listTasks",
      description:
        "List tasks on the board, optionally filtered by status and/or " +
        "priority. Use this to answer questions like 'what's left to do?'.",
      inputSchema: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["todo", "done"] },
          priority: { type: "string", enum: ["low", "medium", "high"] },
        },
      },
      async execute({ status, priority } = {}) {
        const rows = store.list({ status, priority });
        if (rows.length === 0) return text("No matching tasks.");
        return text(rows.map(fmt).join("\n"));
      },
    },
    {
      name: "completeTask",
      description: "Mark a task as done, given its numeric id.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "integer", minimum: 1 } },
        required: ["id"],
      },
      async execute({ id }) {
        const task = store.complete(id);
        return text(`Completed ${fmt(task)}`);
      },
    },
    {
      name: "reopenTask",
      description: "Move a completed task back to todo, given its numeric id.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "integer", minimum: 1 } },
        required: ["id"],
      },
      async execute({ id }) {
        const task = store.reopen(id);
        return text(`Reopened ${fmt(task)}`);
      },
    },
    {
      name: "deleteTask",
      description: "Permanently delete a task from the board, given its id.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "integer", minimum: 1 } },
        required: ["id"],
      },
      async execute({ id }) {
        const task = store.remove(id);
        return text(`Deleted #${task.id} "${task.title}"`);
      },
    },
    {
      name: "boardSummary",
      description:
        "Return a one-line summary of how many tasks are open vs. done. " +
        "Good for a quick status check.",
      inputSchema: { type: "object", properties: {} },
      async execute() {
        const { total, open, done } = store.stats();
        return text(`${total} tasks — ${open} open, ${done} done.`);
      },
    },
  ];

  // provideContext replaces the whole set atomically, which is exactly what you
  // want on initial page load. registerTool would be used to add tools later as
  // app state unlocks new capabilities (e.g. after sign-in).
  modelContext.provideContext({ tools });
  return tools;
}
