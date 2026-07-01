// public/main.js — browser entry point.
//
// Wires the shared TaskStore to the DOM, registers the board's WebMCP tools,
// and drives the simulated agent panel. The exact same modules run in the Node
// harness (test/harness.mjs); only this file touches the DOM.

import { installWebMCP } from "../src/webmcp-runtime.js";
import { TaskStore } from "../src/store.js";
import { registerTaskBoardTools } from "../src/register-tools.js";
import { SimpleAgent } from "../src/agent.js";

const $ = (sel) => document.querySelector(sel);

// 1) Install WebMCP. If Chrome Canary already exposes navigator.modelContext,
//    installWebMCP() detects it (native=true); otherwise our polyfill is used.
const { modelContext, agent, native } = installWebMCP(window);

// 2) Shared application state, seeded with a couple of tasks.
const store = new TaskStore([
  { title: "Read the WebMCP explainer", priority: "medium" },
  { title: "Add navigator.modelContext to our app", priority: "high" },
]);

// 3) Publish the board's capabilities as WebMCP tools.
registerTaskBoardTools(store, modelContext);

// 4) A stand-in agent that only talks through the WebMCP agent interface.
const bot = new SimpleAgent(agent);

// ---- status badge -------------------------------------------------------
const status = $("#mcp-status");
if (native) {
  status.textContent = "✓ native navigator.modelContext detected";
  status.classList.add("ok");
} else {
  status.textContent = "▸ using WebMCP polyfill (works in every browser)";
  status.classList.add("poly");
}

// ---- board rendering ----------------------------------------------------
const list = $("#task-list");
const summaryEl = $("#summary");
const filterStatus = $("#filter-status");

function render() {
  const statusFilter = filterStatus.value || undefined;
  const rows = store.list(statusFilter ? { status: statusFilter } : {});
  list.innerHTML = "";
  for (const t of rows) {
    const li = document.createElement("li");
    li.className = `task-item ${t.status === "done" ? "done" : ""}`;
    li.innerHTML = `
      <span class="id">#${t.id}</span>
      <span class="pill ${t.priority}">${t.priority}</span>
      <span class="title"></span>
      <span class="actions">
        <button data-act="toggle" data-id="${t.id}">${t.status === "done" ? "reopen" : "done"}</button>
        <button data-act="delete" data-id="${t.id}">delete</button>
      </span>`;
    li.querySelector(".title").textContent = t.title; // textContent = XSS-safe
    list.appendChild(li);
  }
  const { total, open, done } = store.stats();
  summaryEl.textContent = `${total} tasks · ${open} open · ${done} done`;
}

store.subscribe(render);
filterStatus.addEventListener("change", render);
render();

list.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const id = Number(btn.dataset.id);
  if (btn.dataset.act === "delete") store.remove(id);
  else {
    const task = store.tasks.find((t) => t.id === id);
    task.status === "done" ? store.reopen(id) : store.complete(id);
  }
});

// ---- add form -----------------------------------------------------------
$("#add-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("#title").value.trim();
  if (!title) return;
  store.add(title, $("#priority").value);
  $("#title").value = "";
  $("#title").focus();
});

// ---- discovered tools list ----------------------------------------------
const toolList = $("#tool-list");
const toolCount = $("#tool-count");
function renderTools() {
  const tools = agent.listTools();
  toolCount.textContent = tools.length;
  toolList.innerHTML = "";
  for (const t of tools) {
    const li = document.createElement("li");
    li.innerHTML = `<code>${t.name}</code> — `;
    li.appendChild(document.createTextNode(t.description));
    toolList.appendChild(li);
  }
}
agent.onToolsChanged(renderTools);
renderTools();

// ---- agent console ------------------------------------------------------
const transcript = $("#transcript");
function addTurn({ utterance, plan, result }) {
  const div = document.createElement("div");
  div.className = `turn ${result.isError ? "error" : ""}`;
  const call = plan
    ? `→ ${plan.tool}(${JSON.stringify(plan.args)})`
    : "→ (no matching tool)";
  const user = document.createElement("div");
  user.className = "user";
  user.textContent = `you: ${utterance}`;
  const callLine = document.createElement("div");
  callLine.className = "call";
  callLine.textContent = call;
  const out = document.createElement("div");
  out.className = "out";
  out.textContent = result.content.map((c) => c.text).join("\n");
  div.append(user, callLine, out);
  transcript.appendChild(div);
  transcript.scrollTop = transcript.scrollHeight;
}

$("#agent-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = $("#agent-input");
  const utterance = input.value.trim();
  if (!utterance) return;
  input.value = "";
  const turn = await bot.handle(utterance);
  addTurn(turn);
});
