/**
 * Stand-alone runner: start the translator agent on a fixed port so it can be
 * probed with plain `curl`.
 *
 *   node src/examples/serve.ts 41241
 *   curl http://127.0.0.1:41241/.well-known/agent-card.json
 *   curl -X POST http://127.0.0.1:41241/ -H 'content-type: application/json' \
 *     -d '{"jsonrpc":"2.0","id":1,"method":"message/send",
 *          "params":{"message":{"kind":"message","role":"user",
 *          "messageId":"m1","parts":[{"kind":"text","text":"hello"}]}}}'
 */

import { A2AServer } from "../server.ts";
import { translatorCard, translatorExecutor } from "../agents/translatorAgent.ts";

const port = Number(process.argv[2] ?? 41241);

const server = new A2AServer({
  card: { ...translatorCard },
  executor: translatorExecutor,
});

const url = await server.listen(port);
console.log(`Translator agent listening on ${url}`);
console.log(`Agent Card: ${url}/.well-known/agent-card.json`);

process.on("SIGINT", async () => {
  await server.close();
  process.exit(0);
});
