import { Level, type Technique } from '../types.js';
import { splitSegments } from '../text.js';

/**
 * Filler-phrase compaction (Level.Light, mildly lossy on prose only).
 *
 * Removes verbose connective tissue that LLMs ignore anyway and rewrites a few
 * common wordy constructs into shorter equivalents. Only applied to prose
 * segments — fenced code is left untouched.
 */
const REWRITES: Array<[RegExp, string]> = [
  [/\bin order to\b/gi, 'to'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bat this point in time\b/gi, 'now'],
  [/\bin the event that\b/gi, 'if'],
  [/\bfor the purpose of\b/gi, 'for'],
  [/\bwith regard to\b/gi, 'about'],
  [/\ba large number of\b/gi, 'many'],
  [/\bit should be noted that\b/gi, ''],
  [/\bit is important to note that\b/gi, ''],
  [/\bplease note that\b/gi, ''],
  [/\bas you can see\b/gi, ''],
  [/\bneedless to say,?\b/gi, ''],
  [/\bbasically\b/gi, ''],
  [/\bactually\b/gi, ''],
  [/\bessentially\b/gi, ''],
];

function compactProse(text: string): string {
  let s = text;
  for (const [re, to] of REWRITES) s = s.replace(re, to);
  return (
    s
      .replace(/ {2,}/g, ' ')
      // Drop an orphaned comma left after a removed sentence-initial phrase
      // (e.g. ". , this" -> ". this", or a line starting with ", ").
      .replace(/([.!?])\s*,\s*/g, '$1 ')
      .replace(/^[ \t]*,[ \t]*/gm, '')
      // Remove any remaining spaces before punctuation.
      .replace(/ ([,.;:!?])/g, '$1')
  );
}

export const fillers: Technique = {
  name: 'fillers',
  lossy: true,
  minLevel: Level.Light,
  apply(text) {
    return splitSegments(text)
      .map((seg) => (seg.code ? seg.text : compactProse(seg.text)))
      .join('\n');
  },
};
