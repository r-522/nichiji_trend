// A minimal YAML-frontmatter parser for SKILL.md files.
//
// We intentionally do NOT pull in a full YAML library. SKILL.md frontmatter in
// the Agent Skills convention is shallow: scalar strings plus a couple of
// string lists. This parser supports exactly that surface:
//
//   ---
//   name: PDF Extract
//   description: Pull text and tables out of PDF files.
//   keywords: [pdf, extract, table, ocr]
//   resources:
//     - scripts/extract.py
//     - REFERENCE.md
//   ---
//   <markdown body...>
//
// Both the inline `[a, b]` flow style and the block `- item` style are handled.

export interface Frontmatter {
  data: Record<string, string | string[]>;
  body: string;
}

const FENCE = "---";

/** Split `---` frontmatter from the markdown body and parse the frontmatter. */
export function parseFrontmatter(raw: string): Frontmatter {
  const text = raw.replace(/^﻿/, ""); // strip BOM
  const lines = text.split(/\r?\n/);

  if (lines[0]?.trim() !== FENCE) {
    // No frontmatter: the whole file is the body.
    return { data: {}, body: text };
  }

  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]?.trim() === FENCE) {
      end = i;
      break;
    }
  }
  if (end === -1) {
    // Unterminated frontmatter; treat the remainder as body to stay robust.
    return { data: {}, body: lines.slice(1).join("\n") };
  }

  const fmLines = lines.slice(1, end);
  const body = lines.slice(end + 1).join("\n").replace(/^\n+/, "");
  return { data: parseBlock(fmLines), body };
}

function parseBlock(lines: string[]): Record<string, string | string[]> {
  const data: Record<string, string | string[]> = {};
  let currentKey: string | null = null;
  let listAccum: string[] = [];

  const flushList = () => {
    if (currentKey !== null) data[currentKey] = listAccum;
    currentKey = null;
    listAccum = [];
  };

  for (const rawLine of lines) {
    if (rawLine.trim() === "" || rawLine.trim().startsWith("#")) continue;

    // Block-list continuation: "  - value"
    const listItem = rawLine.match(/^\s*-\s+(.*)$/);
    if (listItem && currentKey !== null) {
      listAccum.push(unquote(listItem[1]!.trim()));
      continue;
    }

    // A new "key: value" pair ends any list we were accumulating.
    const kv = rawLine.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    flushList();

    const key = kv[1]!;
    const value = kv[2]!.trim();

    if (value === "") {
      // Block list expected on following lines.
      currentKey = key;
      listAccum = [];
    } else if (value.startsWith("[") && value.endsWith("]")) {
      // Inline flow list.
      data[key] = splitInlineList(value.slice(1, -1));
    } else {
      data[key] = unquote(value);
    }
  }
  flushList();
  return data;
}

function splitInlineList(inner: string): string[] {
  return inner
    .split(",")
    .map((s) => unquote(s.trim()))
    .filter((s) => s.length > 0);
}

function unquote(s: string): string {
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1);
  }
  return s;
}

/** Coerce a frontmatter field to a string (empty string if absent/list). */
export function asString(v: string | string[] | undefined): string {
  if (typeof v === "string") return v;
  return "";
}

/** Coerce a frontmatter field to a string list. */
export function asList(v: string | string[] | undefined): string[] {
  if (Array.isArray(v)) return v;
  if (typeof v === "string" && v.length > 0) return [v];
  return [];
}
