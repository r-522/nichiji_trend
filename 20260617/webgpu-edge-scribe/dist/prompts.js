export const TASKS = [
    { id: "summarize", label: "Summarize" },
    {
        id: "rewrite",
        label: "Rewrite",
        argLabel: "Tone / style",
        argPlaceholder: "e.g. concise and professional",
    },
    {
        id: "translate",
        label: "Translate",
        argLabel: "Target language",
        argPlaceholder: "e.g. Japanese",
    },
    {
        id: "ask",
        label: "Ask about text",
        argLabel: "Your question",
        argPlaceholder: "e.g. What is the main risk mentioned?",
    },
];
const SYSTEM_PROMPT = "You are Edge Scribe, a careful writing assistant that runs entirely on the " +
    "user's device. You never invent facts that are not in the supplied text. " +
    "Respond with only the requested output — no preamble, no apologies.";
/**
 * Build the chat messages for a given task.
 *
 * @param task The selected task.
 * @param text The user's source text (required for every task).
 * @param arg  Task-specific argument (tone, language, question). May be empty.
 */
export function buildMessages(task, text, arg) {
    const source = text.trim();
    if (!source) {
        throw new Error("Source text is required.");
    }
    const instruction = buildInstruction(task, arg.trim());
    return [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `${instruction}\n\n--- TEXT ---\n${source}\n--- END TEXT ---` },
    ];
}
function buildInstruction(task, arg) {
    switch (task) {
        case "summarize":
            return "Summarize the following text in 3 short bullet points.";
        case "rewrite": {
            const tone = arg || "clear and concise";
            return `Rewrite the following text to be ${tone}. Preserve its meaning.`;
        }
        case "translate": {
            const lang = arg || "English";
            return `Translate the following text into ${lang}. Output only the translation.`;
        }
        case "ask": {
            const question = arg || "What is the main point?";
            return `Answer this question using only the text below: "${question}"`;
        }
        default: {
            // Exhaustiveness guard — a new TaskId without a branch is a compile error.
            const _never = task;
            throw new Error(`Unknown task: ${String(_never)}`);
        }
    }
}
//# sourceMappingURL=prompts.js.map