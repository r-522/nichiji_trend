/**
 * Directory walking + page extraction.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep, basename, extname } from "node:path";
import { Page } from "../types.js";
import {
  splitFrontmatter,
  extractTitle,
  toPlainText,
  firstSentence,
} from "./markdown.js";

const CONTENT_EXT = new Set([".md", ".markdown", ".mdx", ".html", ".htm"]);
const IGNORE_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".cache",
]);

/** Recursively list content files under `root`. */
export function listContentFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        if (!IGNORE_DIRS.has(entry) && !entry.startsWith(".")) walk(full);
      } else if (CONTENT_EXT.has(extname(entry).toLowerCase())) {
        out.push(full);
      }
    }
  };
  walk(root);
  return out.sort();
}

/** Turn a content file into a structured Page. */
export function readPage(root: string, file: string, baseUrl: string): Page {
  const raw = readFileSync(file, "utf8");
  const { frontmatter, body } = splitFrontmatter(raw);

  const rel = relative(root, file);
  const parts = rel.split(sep);
  const section =
    parts.length > 1 ? toTitleCase(parts[0]) : "Docs";

  const title =
    frontmatter.title ||
    extractTitle(body) ||
    toTitleCase(basename(file, extname(file)));

  const summary =
    frontmatter.summary ||
    frontmatter.description ||
    firstSentence(body);

  return {
    path: file,
    url: joinUrl(baseUrl, urlPathFor(rel)),
    section,
    title,
    summary,
    text: toPlainText(body),
  };
}

function urlPathFor(rel: string): string {
  // Map "guides/intro.md" -> "guides/intro", "index.md" -> "".
  const noExt = rel.replace(/\.(md|markdown|mdx|html?|)$/i, "");
  const segments = noExt.split(sep).filter(Boolean);
  const last = segments[segments.length - 1];
  if (last && /^index$/i.test(last)) segments.pop();
  return segments.join("/");
}

function joinUrl(base: string, path: string): string {
  const b = base.replace(/\/+$/, "");
  return path ? `${b}/${path}` : `${b}/`;
}

function toTitleCase(s: string): string {
  return s
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}
