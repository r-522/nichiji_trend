// store.js
//
// The plain domain model for the task board. Deliberately framework-free and
// DOM-free so it runs identically in the browser and in the Node test harness.
// WebMCP tools (register-tools.js) are thin wrappers around these methods, and
// the human UI (public/main.js) drives the exact same store — so an agent and a
// person operate on one shared, consistent state.

export const PRIORITIES = ["low", "medium", "high"];
export const STATUSES = ["todo", "done"];

export class TaskStore {
  constructor(seed = []) {
    /** @type {Array<{id:number,title:string,priority:string,status:string,createdAt:number}>} */
    this.tasks = [];
    this._nextId = 1;
    this._clock = 0; // deterministic "time" so the harness is reproducible
    this._subscribers = new Set();
    for (const t of seed) this.add(t.title, t.priority ?? "medium");
  }

  subscribe(fn) {
    this._subscribers.add(fn);
    return () => this._subscribers.delete(fn);
  }

  _notify() {
    for (const fn of this._subscribers) fn(this.list());
  }

  add(title, priority = "medium") {
    title = String(title ?? "").trim();
    if (!title) throw new Error("title cannot be empty");
    if (!PRIORITIES.includes(priority))
      throw new Error(`priority must be one of ${PRIORITIES.join(", ")}`);
    const task = {
      id: this._nextId++,
      title,
      priority,
      status: "todo",
      createdAt: this._clock++,
    };
    this.tasks.push(task);
    this._notify();
    return task;
  }

  complete(id) {
    const task = this._require(id);
    task.status = "done";
    this._notify();
    return task;
  }

  reopen(id) {
    const task = this._require(id);
    task.status = "todo";
    this._notify();
    return task;
  }

  remove(id) {
    const idx = this.tasks.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error(`no task with id ${id}`);
    const [removed] = this.tasks.splice(idx, 1);
    this._notify();
    return removed;
  }

  /** Filter by status and/or priority; returns a shallow copy. */
  list({ status, priority } = {}) {
    return this.tasks.filter(
      (t) =>
        (status ? t.status === status : true) &&
        (priority ? t.priority === priority : true)
    );
  }

  stats() {
    const total = this.tasks.length;
    const done = this.tasks.filter((t) => t.status === "done").length;
    return { total, done, open: total - done };
  }

  _require(id) {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) throw new Error(`no task with id ${id}`);
    return task;
  }
}
