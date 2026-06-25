/**
 * Run a single A2A agent server, useful for poking it with `curl`.
 *
 *   npm run serve -- summary 41241
 *   npm run serve -- keyword 41242
 *
 * Then fetch its Agent Card:
 *   curl http://127.0.0.1:41241/.well-known/agent-card.json
 *
 * And send it a message:
 *   curl -s http://127.0.0.1:41241/ -H 'content-type: application/json' -d '{
 *     "jsonrpc":"2.0","id":"1","method":"message/send",
 *     "params":{"message":{"kind":"message","role":"user",
 *       "messageId":"m1","parts":[{"kind":"text","text":"your text here"}]}}}'
 */
import { A2AServer } from "./a2a/index.js";
import { KeywordAgent } from "./agents/keywordAgent.js";
import { SummaryAgent } from "./agents/summaryAgent.js";

const kind = process.argv[2] ?? "summary";
const port = Number(process.argv[3] ?? 41241);

const factory =
  kind === "keyword"
    ? { card: KeywordAgent.card(""), executor: new KeywordAgent() }
    : { card: SummaryAgent.card(""), executor: new SummaryAgent() };

const server = new A2AServer(factory);
server.listen(port).then((bound) => {
  const url = server.agentCard().url;
  console.log(`${factory.card.name} listening on ${url}`);
  console.log(`Agent Card: ${url}/.well-known/agent-card.json`);
  void bound;
});

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    void server.close().then(() => process.exit(0));
  });
}
