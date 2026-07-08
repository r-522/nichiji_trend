import type { Task } from "./types.ts";

/** In-memory persistence for Tasks. A real server would back this with a DB. */
export class InMemoryTaskStore {
  private tasks = new Map<string, Task>();

  save(task: Task): void {
    this.tasks.set(task.id, task);
  }

  get(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  has(id: string): boolean {
    return this.tasks.has(id);
  }

  list(): Task[] {
    return [...this.tasks.values()];
  }
}
