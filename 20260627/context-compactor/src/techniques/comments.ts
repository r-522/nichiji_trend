import { Level, type Technique, type TechniqueContext } from '../types.js';
import { splitSegments } from '../text.js';

/**
 * Code-aware comment stripping.
 *
 * The single biggest win Headroom-style compressors report is on *code* context
 * (a reported ~92% cut on code search). Comments, license headers and blank
 * lines are pure overhead for most retrieval / reasoning tasks, so we remove:
 *
 *   - whole-line `//` and `#` comments,
 *   - trailing `// ...` comments (outside of strings — best-effort),
 *   - `/* ... *\/` block comments,
 *   - runs of blank lines inside code.
 *
 * By default this only runs *inside* fenced ``` code blocks, so prose like
 * markdown headings (`# Title`) is never harmed. With `ctx.code` the whole
 * input is treated as a single code block.
 */
function stripCode(code: string): string {
  // Remove block comments first.
  let s = code.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: string[] = [];
  for (const raw of s.split('\n')) {
    const trimmed = raw.trim();
    if (trimmed === '') {
      out.push('');
      continue;
    }
    // Whole-line comment.
    if (trimmed.startsWith('//') || trimmed.startsWith('#')) continue;
    // Trailing `//` comment: only strip when there is no quote before it,
    // to avoid mangling string literals containing `//` (e.g. URLs).
    let line = raw;
    const idx = line.indexOf('//');
    if (idx > 0 && !/["'`]/.test(line.slice(0, idx))) {
      line = line.slice(0, idx).replace(/\s+$/, '');
    }
    out.push(line);
  }
  // Collapse blank-line runs introduced by removed comments.
  return out.join('\n').replace(/\n{2,}/g, '\n');
}

export const comments: Technique = {
  name: 'comments',
  lossy: false,
  minLevel: Level.Lossless,
  apply(text: string, ctx: TechniqueContext) {
    if (ctx.code) return stripCode(text);
    return splitSegments(text)
      .map((seg) => (seg.code ? stripCode(seg.text) : seg.text))
      .join('\n');
  },
};
