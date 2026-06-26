import { Level, type Technique } from '../types.js';

/**
 * De-duplication of repeated content.
 *
 * RAG pipelines and agent tool-loops are notorious for stuffing the same
 * chunk / log line into context many times. We drop later exact duplicates of
 * "substantial" lines while keeping the first occurrence.
 *
 * To stay safe on source code we only de-duplicate lines whose trimmed length
 * exceeds a threshold, so structural lines like `}`, `},` or `return;` are
 * never collapsed.
 */
const MIN_LEN = 24;

export const dedup: Technique = {
  name: 'dedup',
  lossy: false,
  minLevel: Level.Lossless,
  apply(text) {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const line of text.split('\n')) {
      const key = line.trim();
      if (key.length >= MIN_LEN) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      out.push(line);
    }
    return out.join('\n');
  },
};
