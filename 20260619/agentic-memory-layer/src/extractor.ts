/**
 * Memory extraction: turn raw conversation turns into candidate memories.
 *
 * Production systems use an LLM "extraction" call to decide what is worth
 * remembering. Here we use transparent heuristics so the behaviour is
 * deterministic and inspectable — split into clauses, keep only the
 * memory-worthy ones, classify them, and pull out salient entities.
 */

import { tokenize } from "./embedding.js";
import type { MemoryKind } from "./types.js";

export interface Candidate {
  text: string;
  kind: MemoryKind;
  entities: string[];
}

/** Cues that mark a clause as worth storing, with the kind they imply. */
const KIND_CUES: { re: RegExp; kind: MemoryKind }[] = [
  { re: /\b(my name is|i am called|call me|i'm)\b/, kind: "identity" },
  { re: /\b(i live in|i work at|i'm based in|my role is|i am a|i'm a)\b/, kind: "identity" },
  { re: /\b(i prefer|i like|i love|i hate|i dislike|i enjoy|i want|i'd rather|favorite|favourite)\b/, kind: "preference" },
  { re: /\b(i (just|recently)|yesterday|today|last week|we shipped|i finished|i started)\b/, kind: "event" },
];

/** Light entity extraction: capitalized words + known tech tokens. */
function extractEntities(raw: string): string[] {
  const out = new Set<string>();
  // Capitalized words / proper nouns (skip the sentence-initial pronoun "I").
  const caps = raw.match(/\b[A-Z][a-zA-Z0-9+.#-]{1,}\b/g) ?? [];
  for (const c of caps) {
    if (c === "I") continue;
    out.add(c.toLowerCase());
  }
  // Salient lowercase content tokens as a fallback signal for entity overlap.
  for (const t of tokenize(raw)) out.add(t);
  return [...out];
}

/** Split a message into clause-like fragments. */
function splitClauses(content: string): string[] {
  return content
    .split(/(?<=[.!?])\s+|[;\n]+|,?\s+\band\b\s+/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Extract candidate memories from a single user message. Only user turns carry
 * durable facts about the user, so callers should pass user content here.
 */
export function extractMemories(content: string): Candidate[] {
  const candidates: Candidate[] = [];
  for (const clause of splitClauses(content)) {
    const lc = clause.toLowerCase();
    let kind: MemoryKind | null = null;
    for (const cue of KIND_CUES) {
      if (cue.re.test(lc)) {
        kind = cue.kind;
        break;
      }
    }
    // A clause with no explicit cue but stated as a first-person assertion is
    // still kept as a generic fact, so we don't silently drop information.
    if (!kind && /\bi\b|\bmy\b/.test(lc) && tokenize(clause).length >= 3) {
      kind = "fact";
    }
    if (!kind) continue;

    const text = normalizeClause(clause);
    candidates.push({ text, kind, entities: extractEntities(clause) });
  }
  return dedupeByText(candidates);
}

/** Normalize a clause into a compact, storable statement. */
function normalizeClause(clause: string): string {
  let t = clause.trim().replace(/\s+/g, " ");
  // Capitalize first letter, drop a trailing period for storage tidiness.
  t = t.charAt(0).toUpperCase() + t.slice(1);
  return t.replace(/[.\s]+$/, "");
}

function dedupeByText(items: Candidate[]): Candidate[] {
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const c of items) {
    const key = c.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}
