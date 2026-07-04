/**
 * `llms.txt` validator.
 *
 * Checks a document against the llms.txt spec (https://llmstxt.org/):
 *   - exactly one H1 as the first meaningful line (REQUIRED),
 *   - an optional blockquote summary directly after the H1 (RECOMMENDED),
 *   - H2 sections whose bodies are Markdown link lists,
 *   - each list item is `- [name](url)` with an optional `: notes` suffix.
 */
import { ValidationResult } from "./types.js";

const LINK_ITEM = /^[-*]\s+\[([^\]]+)\]\(([^)]+)\)\s*(?::\s*(.*))?$/;

export function validate(raw: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const lines = raw.split(/\r?\n/);

  const structure: ValidationResult["structure"] = {
    title: null,
    summary: null,
    detailBlocks: 0,
    sections: [],
  };

  // Find the H1 — must be the first non-empty line.
  let i = 0;
  while (i < lines.length && lines[i].trim() === "") i++;
  const h1 = /^#\s+(.+?)\s*$/.exec(lines[i] ?? "");
  if (!h1) {
    errors.push(
      "Missing required H1: the file must start with `# Project Name`.",
    );
  } else {
    structure.title = h1[1].trim();
  }

  // Reject additional H1s (spec allows only one).
  const extraH1 = lines
    .slice(i + 1)
    .filter((l) => /^#\s+\S/.test(l)).length;
  if (extraH1 > 0) {
    errors.push(`Found ${extraH1} extra H1 heading(s); only one H1 is allowed.`);
  }

  // Blockquote summary directly after the H1 (skipping blank lines).
  let j = i + 1;
  while (j < lines.length && lines[j].trim() === "") j++;
  if (h1 && lines[j] && lines[j].startsWith(">")) {
    structure.summary = lines[j].replace(/^>\s?/, "").trim();
    if (!structure.summary) {
      warnings.push("Blockquote summary is present but empty.");
    }
  } else if (h1) {
    warnings.push(
      "No blockquote summary found after the H1. A `> one-line summary` " +
        "greatly improves how LLMs describe your project.",
    );
  }

  // Walk sections.
  let currentSection: { name: string; links: number } | null = null;
  let sawList = false;
  for (let k = j; k < lines.length; k++) {
    const line = lines[k];
    const trimmed = line.trim();

    const h2 = /^##\s+(.+?)\s*$/.exec(line);
    if (h2) {
      if (currentSection) structure.sections.push(currentSection);
      currentSection = { name: h2[1].trim(), links: 0 };
      sawList = false;
      continue;
    }

    if (trimmed === "") continue;

    const isListItem = /^[-*]\s+/.test(trimmed);
    if (isListItem) {
      sawList = true;
      const m = LINK_ITEM.exec(trimmed);
      if (!m) {
        errors.push(
          `Line ${k + 1}: malformed link item. Expected ` +
            "`- [name](url): optional notes`.",
        );
      } else {
        if (currentSection) currentSection.links++;
        if (!/^https?:\/\/|^\//.test(m[2])) {
          warnings.push(
            `Line ${k + 1}: link target "${m[2]}" is not an absolute URL ` +
              "or root-relative path; LLMs may fail to resolve it.",
          );
        }
      }
    } else if (currentSection && sawList) {
      // Prose interleaved inside a link list is not part of the spec grammar.
      warnings.push(
        `Line ${k + 1}: prose inside the "${currentSection.name}" link list; ` +
          "spec sections should be pure link lists.",
      );
    } else if (!currentSection) {
      structure.detailBlocks++;
    }
  }
  if (currentSection) structure.sections.push(currentSection);

  for (const s of structure.sections) {
    if (s.links === 0) {
      warnings.push(`Section "${s.name}" has no valid link items.`);
    }
  }

  return { ok: errors.length === 0, errors, warnings, structure };
}
