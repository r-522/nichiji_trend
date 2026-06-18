/**
 * Runnable demo: walk a multi-session conversation through the memory layer and
 * show consolidation (ADD / UPDATE / SKIP) and cross-session retrieval.
 *
 *   npx tsx src/demo.ts
 */

import { MemoryLayer } from "./memory.js";
import type { MemoryScope, Message } from "./types.js";

function banner(title: string): void {
  console.log("\n" + "=".repeat(64));
  console.log(title);
  console.log("=".repeat(64));
}

const memory = new MemoryLayer();
const user: MemoryScope = { userId: "u_hiro", agentId: "assistant" };

// ---- Session 1: the user tells the agent about themselves --------------------
banner("Session 1 — ingest");
const session1: Message[] = [
  { role: "user", content: "Hi! My name is Hiro and I live in Kyoto." },
  { role: "user", content: "I work at a robotics startup and I prefer TypeScript over Python." },
  { role: "assistant", content: "Nice to meet you, Hiro!" },
  { role: "user", content: "I love filter coffee and I usually code late at night." },
];

// Durable memories are keyed at the user/agent level so they persist across
// sessions (the whole point of a long-term memory layer).
for (const outcome of memory.add(session1, user)) {
  const sim = outcome.similarity !== undefined ? ` (sim=${outcome.similarity.toFixed(3)})` : "";
  console.log(`  [${outcome.action.toUpperCase()}]${sim} ${outcome.record.text}`);
}
console.log(`  stored memories: ${memory.count()}`);

// ---- Session 2: restated / refined facts trigger consolidation ---------------
banner("Session 2 — consolidation (UPDATE / SKIP)");
const session2: Message[] = [
  // Identical to an existing memory -> SKIP (reinforce, no new record).
  { role: "user", content: "My name is Hiro." },
  // Same topic, refined wording -> UPDATE (replace text, keep identity).
  { role: "user", content: "I really prefer TypeScript over Python these days." },
  // Brand-new fact -> ADD.
  { role: "user", content: "I recently started learning Zig." },
];

for (const outcome of memory.add(session2, user)) {
  const sim = outcome.similarity !== undefined ? ` (sim=${outcome.similarity.toFixed(3)})` : "";
  console.log(`  [${outcome.action.toUpperCase()}]${sim} ${outcome.record.text}`);
}
console.log(`  stored memories: ${memory.count()}`);

// ---- Session 3: retrieval injects only the relevant memories -----------------
banner("Session 3 — hybrid retrieval + context injection");
const queries = [
  "What programming languages does the user like?",
  "Where is the user based?",
  "Tell me about the user's coffee habit.",
];

for (const q of queries) {
  console.log(`\nQ: ${q}`);
  for (const hit of memory.search(q, user, 3)) {
    console.log(
      `   ${hit.score.toFixed(3)}  [sem=${hit.semantic.toFixed(2)} kw=${hit.keyword.toFixed(2)} ent=${hit.entity.toFixed(2)}]  ${hit.record.text}`,
    );
  }
}

banner("Context block injected into the next model call");
console.log(memory.buildContext("What languages and tools does the user prefer?", user, 4));

banner("Final memory snapshot");
for (const rec of memory.list(user)) {
  console.log(`  (${rec.kind}, reinforced x${rec.reinforced}) ${rec.text}`);
}
