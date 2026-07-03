import type { GenerateSpec } from "./types.js";

interface RawLink {
  title: string;
  url: string;
  description?: string;
}

/**
 * Render a `GenerateSpec` into a canonical, spec-compliant llms.txt string.
 *
 * The output always ends with a trailing newline and separates blocks with a
 * single blank line, which is the shape the parser and most agents expect.
 */
export function generate(spec: GenerateSpec): string {
  const title = spec.title.trim();
  if (!title) throw new Error("generate(): `title` is required and must be non-empty.");

  const blocks: string[] = [`# ${title}`];

  if (spec.summary && spec.summary.trim()) {
    blocks.push(`> ${collapse(spec.summary)}`);
  }

  for (const info of spec.info ?? []) {
    const text = info.trim();
    if (text) blocks.push(text);
  }

  for (const section of spec.sections ?? []) {
    blocks.push(renderSection(section.name, section.links));
  }

  if (spec.optional && spec.optional.length) {
    blocks.push(renderSection("Optional", spec.optional));
  }

  return blocks.join("\n\n") + "\n";
}

function renderSection(name: string, links: RawLink[]): string {
  const heading = `## ${name.trim()}`;
  const body = links.map(renderLink).join("\n");
  return body ? `${heading}\n\n${body}` : heading;
}

function renderLink(link: RawLink): string {
  const title = link.title.trim() || link.url.trim();
  const base = `- [${title}](${link.url.trim()})`;
  const desc = link.description?.trim();
  return desc ? `${base}: ${desc}` : base;
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Build a `GenerateSpec` by scanning markdown files.
 *
 * Each file becomes a link whose title is the file's first H1 (falling back to
 * the file name) and whose description is the file's blockquote summary, if any.
 * This is a pragmatic default for turning a docs folder into an llms.txt index;
 * the caller supplies the `(path, contents)` pairs so this stays filesystem-free
 * and easy to test.
 */
export function specFromMarkdown(
  title: string,
  files: Array<{ path: string; contents: string; url?: string }>,
  options: { summary?: string; sectionName?: string } = {},
): GenerateSpec {
  const links = files.map((f) => {
    const h1 = firstH1(f.contents);
    const summary = firstBlockquote(f.contents);
    return {
      title: h1 ?? baseName(f.path),
      url: f.url ?? f.path,
      ...(summary ? { description: summary } : {}),
    };
  });

  return {
    title,
    ...(options.summary ? { summary: options.summary } : {}),
    sections: [{ name: options.sectionName ?? "Docs", links }],
  };
}

function firstH1(md: string): string | null {
  for (const line of md.split(/\r\n|\r|\n/)) {
    const m = /^#\s+(.+?)\s*#*\s*$/.exec(line.trim());
    if (m) return m[1]!.trim();
  }
  return null;
}

function firstBlockquote(md: string): string | null {
  const parts: string[] = [];
  for (const line of md.split(/\r\n|\r|\n/)) {
    const t = line.trim();
    if (t.startsWith(">")) parts.push(t.replace(/^>\s?/, ""));
    else if (parts.length) break;
  }
  const joined = parts.join(" ").trim();
  return joined ? joined : null;
}

function baseName(path: string): string {
  const file = path.split(/[/\\]/).pop() ?? path;
  return file.replace(/\.[^.]+$/, "");
}
