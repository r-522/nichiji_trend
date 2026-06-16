/**
 * DOM wiring. The only module that touches the browser document.
 *
 * It depends on the engine *interface*, never a concrete engine, so the exact
 * same UI logic drives the WebGPU model and the mock.
 */
import type { LlmEngine, TaskId } from "./types.js";
import { TASKS, buildMessages } from "./prompts.js";
import { createEngine, isWebGpuAvailable } from "./engine.js";

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} in DOM`);
  return el as T;
}

export function mountApp(): void {
  const engine: LlmEngine = createEngine();

  const taskSelect = $<HTMLSelectElement>("task");
  const argLabel = $<HTMLLabelElement>("argLabel");
  const argInput = $<HTMLInputElement>("arg");
  const source = $<HTMLTextAreaElement>("source");
  const output = $<HTMLPreElement>("output");
  const runBtn = $<HTMLButtonElement>("run");
  const status = $<HTMLDivElement>("status");
  const bar = $<HTMLDivElement>("bar");

  // Populate task dropdown from the single source of truth.
  for (const t of TASKS) {
    const opt = document.createElement("option");
    opt.value = t.id;
    opt.textContent = t.label;
    taskSelect.appendChild(opt);
  }

  const syncArgField = (): void => {
    const task = TASKS.find((t) => t.id === taskSelect.value);
    if (task?.argLabel) {
      argLabel.textContent = task.argLabel;
      argInput.placeholder = task.argPlaceholder ?? "";
      argLabel.classList.remove("hidden");
      argInput.classList.remove("hidden");
    } else {
      argLabel.classList.add("hidden");
      argInput.classList.add("hidden");
      argInput.value = "";
    }
  };
  taskSelect.addEventListener("change", syncArgField);
  syncArgField();

  // Honest banner about where inference is running.
  status.textContent = isWebGpuAvailable()
    ? `WebGPU detected — model "${engine.id}" runs 100% on your device.`
    : "WebGPU not available — running deterministic mock engine (no model).";

  const setBusy = (busy: boolean): void => {
    runBtn.disabled = busy;
    runBtn.textContent = busy ? "Working…" : "Run";
  };

  runBtn.addEventListener("click", async () => {
    setBusy(true);
    output.textContent = "";
    try {
      if (!engine.ready()) {
        status.textContent = "Loading model… (first run downloads & caches weights)";
        bar.style.width = "0%";
        await engine.init((r) => {
          bar.style.width = `${Math.round(r.progress * 100)}%`;
          status.textContent = r.text;
        });
        bar.style.width = "100%";
      }
      status.textContent = "Generating on-device…";
      const messages = buildMessages(taskSelect.value as TaskId, source.value, argInput.value);
      await engine.chat(messages, {
        onToken: (_delta, full) => {
          output.textContent = full;
        },
      });
      status.textContent = "Done. Nothing left your device.";
    } catch (err) {
      output.textContent = `Error: ${(err as Error).message}`;
      status.textContent = "Failed.";
    } finally {
      setBusy(false);
    }
  });
}
