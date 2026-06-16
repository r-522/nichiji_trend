import { TASKS, buildMessages } from "./prompts.js";
import { createEngine, isWebGpuAvailable } from "./engine.js";
function $(id) {
    const el = document.getElementById(id);
    if (!el)
        throw new Error(`Missing #${id} in DOM`);
    return el;
}
export function mountApp() {
    const engine = createEngine();
    const taskSelect = $("task");
    const argLabel = $("argLabel");
    const argInput = $("arg");
    const source = $("source");
    const output = $("output");
    const runBtn = $("run");
    const status = $("status");
    const bar = $("bar");
    // Populate task dropdown from the single source of truth.
    for (const t of TASKS) {
        const opt = document.createElement("option");
        opt.value = t.id;
        opt.textContent = t.label;
        taskSelect.appendChild(opt);
    }
    const syncArgField = () => {
        const task = TASKS.find((t) => t.id === taskSelect.value);
        if (task?.argLabel) {
            argLabel.textContent = task.argLabel;
            argInput.placeholder = task.argPlaceholder ?? "";
            argLabel.classList.remove("hidden");
            argInput.classList.remove("hidden");
        }
        else {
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
    const setBusy = (busy) => {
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
            const messages = buildMessages(taskSelect.value, source.value, argInput.value);
            await engine.chat(messages, {
                onToken: (_delta, full) => {
                    output.textContent = full;
                },
            });
            status.textContent = "Done. Nothing left your device.";
        }
        catch (err) {
            output.textContent = `Error: ${err.message}`;
            status.textContent = "Failed.";
        }
        finally {
            setBusy(false);
        }
    });
}
//# sourceMappingURL=ui.js.map