import type { LlmsDocument, LlmsLink, LlmsSection } from "./types.js";

/** Matches an ATX heading and captures its level (`#` count) and text. */
const HEADING_RE = /^(#{1,6})\s+(.*?)\s*#*\s*$/;

/** Matches a markdown list item and captures its content after the bullet. */
const LIST_ITEM_RE = /^\s*[-*+]\s+(.*)$/;

/**
 * Matches a link list item body: `[title](url)` optionally followed by
 * `: description`. The URL stops at the first unescaped closing paren.
 */
const LINK_RE = /^\[([^\]]*)\]\(([^)\s]+)\)\s*(?::\s*(.*))?$/;

/**
 * Parse an llms.txt document into a structured AST.
 *
 * The parser is deliberately line-oriented and forgiving: it never throws on
 * malformed input, so the linter can report precise diagnostics against the
 * returned structure. Anything it cannot classify as a heading, blockquote or
 * link item is preserved as `info` (before the first section) or as a
 * section `note` (inside a section).
 */
export function parse(source: string): LlmsDocument {
  const lines = source.split(/\r\n|\r|\n/);

  let title: string | null = null;
  const summaryLines: string[] = [];
  const infoLines: string[] = [];
  const sections: LlmsSection[] = [];
  let current: LlmsSection | null = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? "";
    const line = i + 1;
    const trimmed = raw.trim();

    const heading = HEADING_RE.exec(trimmed);
    if (heading) {
      const level = heading[1]!.length;
      const text = heading[2]!.trim();

      if (level === 1) {
        // First H1 wins as the title; the linter flags later ones (LT003).
        if (title === null) title = text;
        else pushInfo(current, infoLines, raw);
        continue;
      }

      if (level === 2) {
        current = {
          name: text,
          optional: /^optional$/i.test(text),
          links: [],
          notes: [],
          line,
        };
        sections.push(current);
        continue;
      }

      // H3..H6 are not part of the spec; keep them so the linter can flag them.
      pushInfo(current, infoLines, raw);
      continue;
    }

    // Blockquote summary — only collected before the first section.
    if (trimmed.startsWith(">") && current === null) {
      summaryLines.push(trimmed.replace(/^>\s?/, ""));
      continue;
    }

    const item = LIST_ITEM_RE.exec(raw);
    if (item && current !== null) {
      const link = parseLink(item[1]!, raw, line);
      if (link) current.links.push(link);
      else current.notes.push(raw);
      continue;
    }

    if (trimmed === "") continue;

    // Unclassified content: prose blocks or stray bullets.
    pushInfo(current, infoLines, raw);
  }

  const summary = summaryLines.length ? summaryLines.join(" ").trim() : null;
  return {
    title,
    summary: summary && summary.length ? summary : null,
    info: coalesceBlocks(infoLines),
    sections,
    raw: source,
  };
}

/** Parse the body of a list item into a link, or `null` if it is not one. */
function parseLink(body: string, raw: string, line: number): LlmsLink | null {
  const m = LINK_RE.exec(body.trim());
  if (!m) return null;
  const description = m[3] !== undefined ? m[3].trim() : null;
  return {
    title: m[1]!.trim(),
    url: m[2]!.trim(),
    description: description && description.length ? description : null,
    raw,
    line,
  };
}

function pushInfo(
  current: LlmsSection | null,
  infoLines: string[],
  raw: string,
): void {
  if (current) current.notes.push(raw);
  else infoLines.push(raw);
}

/** Collapse consecutive non-empty info lines into paragraph blocks. */
function coalesceBlocks(lines: string[]): string[] {
  const blocks: string[] = [];
  let buffer: string[] = [];
  for (const line of lines) {
    if (line.trim() === "") {
      if (buffer.length) blocks.push(buffer.join("\n"));
      buffer = [];
    } else {
      buffer.push(line);
    }
  }
  if (buffer.length) blocks.push(buffer.join("\n"));
  return blocks;
}
