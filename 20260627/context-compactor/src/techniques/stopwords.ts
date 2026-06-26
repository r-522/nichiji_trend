import { Level, type Technique } from '../types.js';
import { splitSegments } from '../text.js';

/**
 * Stop-word thinning (Level.Medium, lossy on prose only).
 *
 * This is the "Selective Context" idea in its cheapest form: low-information
 * function words contribute little signal but cost tokens. We drop a small,
 * conservative set of stop-words from prose. Code, numbers, and capitalised
 * words (likely proper nouns / identifiers) are preserved.
 *
 * Kept deliberately small — over-aggressive stop-word removal hurts more than
 * it helps, so negations ("not", "no") and quantifiers are never removed.
 */
const STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with',
  'and', 'or', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'that', 'this', 'these', 'those', 'it', 'its', 'into', 'from', 'than',
  'then', 'so', 'such', 'about', 'over', 'also', 'just', 'very',
]);

function thin(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      // Split into alternating [word, separator, word, separator, ...].
      const parts = line.split(/(\s+)/);
      const kept: string[] = [];
      for (let i = 0; i < parts.length; i += 2) {
        const word = parts[i] ?? '';
        const sep = parts[i + 1] ?? '';
        // Only drop a token that is *exactly* a lower-case stop-word, so
        // punctuation-attached or capitalised tokens are always preserved.
        const isStop =
          word.length > 0 &&
          /^[a-z]+$/.test(word) &&
          STOPWORDS.has(word);
        if (isStop) continue; // drop the word and its trailing separator
        kept.push(word + sep);
      }
      return kept
        .join('')
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/ {2,}/g, ' ')
        .replace(/[ \t]+$/g, '');
    })
    .join('\n');
}

export const stopwords: Technique = {
  name: 'stopwords',
  lossy: true,
  minLevel: Level.Medium,
  apply(text) {
    return splitSegments(text)
      .map((seg) => (seg.code ? seg.text : thin(seg.text)))
      .join('\n');
  },
};
