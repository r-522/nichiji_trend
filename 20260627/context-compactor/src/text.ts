/** Shared text-segmentation helpers used by several techniques. */

export interface Segment {
  text: string;
  /** True if this segment is a fenced code block (``` ... ```). */
  code: boolean;
}

const FENCE = /^(```|~~~)/;

/**
 * Split text into prose and fenced-code segments so that lossy prose
 * techniques never touch code (and vice-versa). Fences themselves are kept
 * with their code segment.
 */
export function splitSegments(text: string): Segment[] {
  const lines = text.split('\n');
  const segments: Segment[] = [];
  let buf: string[] = [];
  let inCode = false;

  const flush = (code: boolean) => {
    if (buf.length) {
      segments.push({ text: buf.join('\n'), code });
      buf = [];
    }
  };

  for (const line of lines) {
    if (FENCE.test(line.trim())) {
      if (!inCode) {
        flush(false);
        inCode = true;
        buf.push(line);
      } else {
        buf.push(line);
        flush(true);
        inCode = false;
      }
      continue;
    }
    buf.push(line);
  }
  flush(inCode);
  return segments;
}

/**
 * Split prose into sentence-like units. Keeps the terminating punctuation and
 * treats line breaks (e.g. bullet lists) as boundaries too, so each unit is a
 * standalone candidate for relevance ranking.
 */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') {
      out.push('');
      continue;
    }
    // Break on sentence terminators followed by whitespace.
    const parts = line.match(/[^.!?。！？]+[.!?。！？]+|\S[^.!?。！？]*$/g);
    if (parts) out.push(...parts.map((p) => p.trim()));
    else out.push(line.trim());
  }
  return out;
}

const WORD = /[A-Za-z0-9]+/g;

/** Lower-cased alphanumeric word tokens, for scoring / overlap. */
export function words(text: string): string[] {
  return (text.toLowerCase().match(WORD) ?? []).filter((w) => w.length > 0);
}
