// LLM backends.
//
// `MockCodeActLLM` is a deterministic, scripted backend so the demo runs with no
// API key and shows the full think -> code -> observe loop. `HttpLLM` talks to
// any OpenAI-compatible /chat/completions endpoint (OpenAI, vLLM, or an
// Anthropic-compatible gateway) and is selected automatically when an API key is
// present in the environment.

import type { LLM, Message } from "./types.ts";

/**
 * A scripted backend. It returns the next response based on how many assistant
 * turns have already happened, so the conversation drives a fixed plan. This is
 * how the offline demo demonstrates multi-step reasoning deterministically.
 */
export class MockCodeActLLM implements LLM {
  readonly name = "mock-codeact";
  private readonly script: string[];

  constructor(script: string[]) {
    this.script = script;
  }

  async complete(messages: Message[]): Promise<string> {
    // Step index = number of assistant messages already in the transcript.
    const step = messages.filter((m) => m.role === "assistant").length;
    if (step < this.script.length) return this.script[step]!;
    // Safety net: if we run past the script, just finish.
    return "```js\nfinal_answer('done');\n```";
  }
}

export interface HttpLLMOptions {
  baseURL: string;
  apiKey: string;
  model: string;
  temperature?: number;
}

/** OpenAI-compatible chat backend. Works with any gateway exposing /chat/completions. */
export class HttpLLM implements LLM {
  readonly name: string;
  private readonly opts: HttpLLMOptions;

  constructor(opts: HttpLLMOptions) {
    this.opts = opts;
    this.name = `http:${opts.model}`;
  }

  async complete(messages: Message[]): Promise<string> {
    const res = await fetch(`${this.opts.baseURL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.opts.apiKey}`,
      },
      body: JSON.stringify({
        model: this.opts.model,
        temperature: this.opts.temperature ?? 0.2,
        messages,
      }),
    });
    if (!res.ok) {
      throw new Error(`LLM HTTP ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("LLM returned no content");
    return content;
  }
}

/**
 * Selects a backend from the environment. If `LLM_API_KEY` (or `OPENAI_API_KEY`)
 * is set, returns a real `HttpLLM`; otherwise returns `null` so the caller can
 * fall back to the scripted mock.
 */
export function llmFromEnv(env: NodeJS.ProcessEnv): LLM | null {
  const apiKey = env.LLM_API_KEY ?? env.OPENAI_API_KEY;
  if (!apiKey) return null;
  const baseURL = env.LLM_BASE_URL ?? env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  const model = env.LLM_MODEL ?? "gpt-4o-mini";
  return new HttpLLM({ baseURL, apiKey, model });
}
