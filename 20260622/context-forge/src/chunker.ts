// Sentence-aware chunking with overlap.
//
// Chunk granularity is a first-class context-engineering decision: too large
// and you waste budget on irrelevant tokens, too small and you fragment ideas.
// We pack sentences greedily up to a target token size and carry a small
// overlap so cross-sentence context isn't lost at boundaries.

import type { Chunk, Document } from "./types.ts";
import { estimateTokens } from "./tokenizer.ts";

export interface ChunkOptions {
  targetTokens: number;
  overlapSentences: number;
}

const DEFAULTS: ChunkOptions = { targetTokens: 80, overlapSentences: 1 };

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function chunkDocument(
  doc: Document,
  opts: Partial<ChunkOptions> = {},
): Chunk[] {
  const { targetTokens, overlapSentences } = { ...DEFAULTS, ...opts };
  const sentences = splitSentences(doc.text);
  const chunks: Chunk[] = [];

  let buffer: string[] = [];
  let bufferTokens = 0;
  let ordinal = 0;

  const flush = () => {
    if (buffer.length === 0) return;
    const text = buffer.join(" ");
    chunks.push({
      id: `${doc.id}#${ordinal}`,
      docId: doc.id,
      title: doc.title,
      text,
      ordinal,
      tokens: estimateTokens(text),
    });
    ordinal++;
    // Keep the last N sentences as overlap for the next chunk.
    const carry = overlapSentences > 0 ? buffer.slice(-overlapSentences) : [];
    buffer = [...carry];
    bufferTokens = carry.reduce((n, s) => n + estimateTokens(s), 0);
  };

  for (const sentence of sentences) {
    const t = estimateTokens(sentence);
    if (bufferTokens + t > targetTokens && buffer.length > 0) flush();
    buffer.push(sentence);
    bufferTokens += t;
  }
  flush();
  return chunks;
}

export function chunkAll(
  docs: Document[],
  opts: Partial<ChunkOptions> = {},
): Chunk[] {
  return docs.flatMap((d) => chunkDocument(d, opts));
}
