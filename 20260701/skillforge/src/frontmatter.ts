/**
 * A small, dependency-free parser for the subset of YAML used in SKILL.md
 * frontmatter. We intentionally support only what the open standard needs:
 *   - `key: value` scalars (optionally quoted)
 *   - block sequences:           key:\n  - a\n  - b
 *   - inline flow sequences:     key: [a, b, c]
 *   - one level of nested map:   scripts:\n  name: path/to.js
 *
 * This is deliberately not a general YAML engine; it is predictable and safe
 * for the small, well-formed documents that SKILL.md files contain.
 */

export interface ParsedDocument {
  frontmatter: Record<string, unknown>;
  body: string;
}

/** Strip matching surrounding single/double quotes from a scalar. */
function unquote(raw: string): string {
  const s = raw.trim();
  if (s.length >= 2) {
    const first = s[0];
    const last = s[s.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return s.slice(1, -1);
    }
  }
  return s;
}

/** Coerce a bare scalar into a boolean/number/string as appropriate. */
function coerceScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === "") return "";
  if (s === "true") return true;
  if (s === "false") return false;
  if (s === "null" || s === "~") return null;
  // Only treat as a number if the whole token is numeric (keeps "1.2.3" a string).
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return unquote(s);
}

/** Parse an inline flow sequence like `[a, "b c", 3]`. */
function parseInlineList(raw: string): unknown[] {
  const inner = raw.trim().slice(1, -1).trim();
  if (inner === "") return [];
  return inner.split(",").map((part) => coerceScalar(part.trim()));
}

/** Count leading spaces (indentation) of a line. */
function indentOf(line: string): number {
  let n = 0;
  while (n < line.length && line[n] === " ") n++;
  return n;
}

/**
 * Split a raw SKILL.md file into its frontmatter object and Markdown body.
 * Frontmatter is the block delimited by a leading `---` and a closing `---`.
 * If no frontmatter is present, returns an empty object and the full text.
 */
export function parseDocument(raw: string): ParsedDocument {
  const text = raw.replace(/\r\n/g, "\n");
  const lines = text.split("\n");

  if (lines[0]?.trim() !== "---") {
    return { frontmatter: {}, body: text.trim() };
  }

  // Find the closing delimiter.
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]?.trim() === "---") {
      end = i;
      break;
    }
  }
  if (end === -1) {
    // Unterminated frontmatter: treat the whole thing as body.
    return { frontmatter: {}, body: text.trim() };
  }

  const fmLines = lines.slice(1, end);
  const body = lines.slice(end + 1).join("\n").trim();
  return { frontmatter: parseFrontmatterLines(fmLines), body };
}

/** Parse the lines between the `---` delimiters into a plain object. */
function parseFrontmatterLines(lines: string[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();
    // Skip blank lines and comments.
    if (trimmed === "" || trimmed.startsWith("#")) {
      i++;
      continue;
    }

    const colon = line.indexOf(":");
    if (colon === -1) {
      i++;
      continue;
    }

    const key = line.slice(0, colon).trim();
    const rest = line.slice(colon + 1).trim();
    const baseIndent = indentOf(line);

    if (rest === "") {
      // Could be a block sequence or a nested map on following indented lines.
      const block: string[] = [];
      let j = i + 1;
      while (j < lines.length) {
        const next = lines[j]!;
        if (next.trim() === "") {
          j++;
          continue;
        }
        if (indentOf(next) <= baseIndent) break;
        block.push(next);
        j++;
      }

      if (block.length > 0 && block.every((b) => b.trim().startsWith("- "))) {
        result[key] = block.map((b) => coerceScalar(b.trim().slice(2)));
      } else if (block.length > 0) {
        // Nested one-level map (e.g. `scripts:`).
        const nested: Record<string, unknown> = {};
        for (const b of block) {
          const c = b.indexOf(":");
          if (c === -1) continue;
          nested[b.slice(0, c).trim()] = coerceScalar(b.slice(c + 1));
        }
        result[key] = nested;
      } else {
        result[key] = "";
      }
      i = j;
      continue;
    }

    // Inline value on the same line.
    if (rest.startsWith("[") && rest.endsWith("]")) {
      result[key] = parseInlineList(rest);
    } else {
      result[key] = coerceScalar(rest);
    }
    i++;
  }

  return result;
}
