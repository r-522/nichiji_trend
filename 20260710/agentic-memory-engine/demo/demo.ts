/**
 * End-to-end demo: an agent accumulates observations across a "session", then
 * recalls the right context under a budget, and finally runs a consolidation
 * cycle to distil durable knowledge.
 *
 *   npm run demo
 */

import { MemoryEngine } from '../src/index.js';

function hr(title: string): void {
  console.log(`\n${'─'.repeat(64)}\n${title}\n${'─'.repeat(64)}`);
}

const eng = new MemoryEngine({
  autoConsolidateEvery: 0,
  consolidation: { workingMaxAge: 2, promoteAccessCount: 2, promoteImportance: 0.85 },
});

hr('1. The agent observes things during a session (-> working memory)');
const observations: Array<[string, number]> = [
  ['The user is building a fintech app and cares a lot about latency', 0.7],
  ['Production database is Postgres 16, primary in us-east-1', 0.8],
  ['User prefers TypeScript and dislikes heavyweight frameworks', 0.6],
  ['Payments run through Stripe; webhook secret rotates monthly', 0.75],
  ['Open incident INC-3391: checkout p99 latency spiked to 4s', 0.95],
  ['Random aside: the office coffee machine is broken again', 0.15],
  ['CI runs on GitHub Actions, deploy is blue/green via ArgoCD', 0.6],
];
for (const [text, importance] of observations) {
  const it = eng.remember(text, { importance });
  console.log(`  + [${it.tier}] (imp ${it.importance.toFixed(2)}) ${it.text}`);
}
console.log('  tiers:', eng.stats());

hr('2. Later, the agent needs context — hybrid recall under a 60-token budget');
const q1 = 'why is the checkout endpoint slow in production?';
console.log(`  query: "${q1}"`);
const r1 = eng.recall(q1, { tokenBudget: 60, k: 8 });
for (const s of r1.selected) {
  console.log(
    `    -> score ${s.score.toFixed(4)}  (lex#${s.lexicalRank}, sem#${s.semanticRank})  ${s.item.text}`,
  );
}
console.log(`  assembled context (${r1.usedTokens}/${r1.tokenBudget} tokens):`);
console.log(
  r1.context
    .split('\n')
    .map((l) => `    ${l}`)
    .join('\n'),
);

hr('3. Exact literal recall — BM25 half nails the ticket id');
const q2 = 'status of INC-3391';
console.log(`  query: "${q2}"`);
const r2 = eng.recall(q2, { tokenBudget: 40 });
console.log(`    -> ${r2.selected[0]?.item.text ?? '(nothing)'}`);

hr('4. Consolidation ("dreaming") cycle distils durable knowledge');
console.log('  before:', eng.stats());
const rep = eng.consolidate();
console.log('  promoted to episodic:', rep.promotedToEpisodic.length);
console.log('  promoted to semantic:', rep.promotedToSemantic.length);
console.log('  after :', eng.stats());

hr('5. Many idle cycles later — faint trivia is forgotten, key facts remain');
for (let i = 0; i < 30; i++) eng.consolidate();
console.log('  final tiers:', eng.stats());
console.log('  surviving memories:');
for (const it of eng.all()) {
  console.log(`    [${it.tier}] imp ${it.importance.toFixed(3)}  ${it.text}`);
}
console.log('\n(the broken coffee machine did not make it. as intended.)');
