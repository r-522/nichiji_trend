import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BM25Index } from '../src/bm25.js';
import { cosine, embed } from '../src/embedding.js';
import { MemoryEngine } from '../src/engine.js';
import { estimateTokens } from '../src/tokenize.js';

test('embedding is deterministic and normalised', () => {
  const a = embed('spec-driven development with coding agents');
  const b = embed('spec-driven development with coding agents');
  assert.deepEqual(Array.from(a), Array.from(b));
  const norm = Math.sqrt(Array.from(a).reduce((s, x) => s + x * x, 0));
  assert.ok(Math.abs(norm - 1) < 1e-9, `expected unit norm, got ${norm}`);
});

test('cosine ranks related text above unrelated text', () => {
  const q = embed('vector database hybrid search retrieval');
  const near = embed('hybrid retrieval over a vector database');
  const far = embed('banana bread recipe with walnuts');
  assert.ok(cosine(q, near) > cosine(q, far));
});

test('BM25 surfaces exact rare-term (ticket id) matches', () => {
  const idx = new BM25Index();
  idx.add('a', 'the deployment failed with a generic timeout error');
  idx.add('b', 'incident TICKET-4821 root cause was a null pointer');
  idx.add('c', 'general notes about the release process');
  const scores = idx.search('TICKET-4821');
  const best = [...scores.entries()].sort((x, y) => y[1] - x[1])[0];
  assert.equal(best[0], 'b');
});

test('hybrid recall returns the relevant memory', () => {
  const eng = new MemoryEngine();
  eng.remember('User prefers dark mode in the dashboard', { importance: 0.6 });
  eng.remember('The prod database is Postgres 16 on port 5432', { importance: 0.7 });
  eng.remember('Cache invalidation bug filed as BUG-7788', { importance: 0.9 });

  const res = eng.recall('what database do we run in production?');
  assert.ok(res.selected.length > 0);
  assert.match(res.selected[0].item.text, /Postgres/);
  assert.ok(res.context.includes('Postgres'));
});

test('recall respects the token budget', () => {
  const eng = new MemoryEngine();
  for (let i = 0; i < 20; i++) {
    eng.remember(`memory number ${i} about topic alpha beta gamma delta epsilon`);
  }
  const res = eng.recall('topic alpha beta', { tokenBudget: 25, k: 20 });
  assert.ok(res.usedTokens <= 25, `used ${res.usedTokens} > budget 25`);
  assert.ok(res.selected.length >= 1);
  assert.ok(res.dropped.length >= 1, 'expected some candidates dropped by budget');
});

test('consolidation ages working -> episodic and promotes hot items', () => {
  const eng = new MemoryEngine({
    consolidation: { workingMaxAge: 1, promoteAccessCount: 2 },
  });
  eng.remember('important recurring fact about the api', { id: 'hot' });
  eng.remember('trivial one-off note', { id: 'cold' });

  // Access "hot" repeatedly so it earns promotion.
  eng.recall('important api fact');
  eng.recall('important api fact');

  eng.consolidate();
  const hot = eng.get('hot');
  assert.equal(hot?.tier, 'semantic', 'frequently recalled memory should reach semantic');
});

test('consolidation forgets faint dormant memories', () => {
  const eng = new MemoryEngine({
    consolidation: {
      decay: 0.5,
      forgetImportance: 0.2,
      forgetMinDormancy: 0,
      workingMaxAge: 0,
      promoteAccessCount: 999,
      promoteImportance: 2,
    },
  });
  eng.remember('ephemeral scratch thought', { id: 'gone', importance: 0.1 });
  const before = eng.size;
  // A couple of cycles decay 0.1 below the 0.2 forget floor.
  eng.consolidate();
  eng.consolidate();
  assert.ok(eng.size < before);
  assert.equal(eng.get('gone'), undefined);
});

test('estimateTokens never undercounts word count', () => {
  assert.ok(estimateTokens('a b c d e f g h') >= 8);
  assert.equal(estimateTokens(''), 1);
});

test('tier filtering restricts recall', () => {
  const eng = new MemoryEngine();
  eng.remember('semantic-tier durable knowledge about kafka', { tier: 'semantic' });
  eng.remember('working-tier scratch about kafka', { tier: 'working' });
  const res = eng.recall('kafka', { tiers: ['semantic'] });
  assert.equal(res.selected.length, 1);
  assert.equal(res.selected[0].item.tier, 'semantic');
});
