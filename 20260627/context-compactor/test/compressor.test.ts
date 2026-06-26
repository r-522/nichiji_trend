import { test } from 'node:test';
import assert from 'node:assert/strict';

import { compress } from '../dist/compressor.js';
import { estimateTokens } from '../dist/tokenizer.js';
import { Level } from '../dist/types.js';
import { whitespace } from '../dist/techniques/whitespace.js';
import { dedup } from '../dist/techniques/dedup.js';
import { comments } from '../dist/techniques/comments.js';
import { stopwords } from '../dist/techniques/stopwords.js';
import { splitSegments } from '../dist/text.js';

const ctx = { level: Level.Aggressive, code: false } as const;

test('estimateTokens is monotonic and zero for empty', () => {
  assert.equal(estimateTokens(''), 0);
  const big = 'The quick brown fox jumps over the lazy dog. '.repeat(20);
  assert.ok(estimateTokens(big) > estimateTokens('The quick brown fox.'));
});

test('whitespace collapses interior spaces but preserves indentation', () => {
  const input = 'def f():\n    x   =   1   \n\n\n\n    return x';
  const out = whitespace.apply(input, ctx);
  assert.ok(out.startsWith('def f():\n    x = 1'), out);
  // Leading 4-space indent preserved on return line.
  assert.match(out, /\n {4}return x/);
  // 4 blank lines collapsed to a single blank line.
  assert.ok(!/\n{3,}/.test(out));
});

test('dedup removes repeated long lines but keeps short structural lines', () => {
  const line = 'This is a substantial sentence that repeats verbatim in context.';
  const input = `${line}\n}\n${line}\n}`;
  const out = dedup.apply(input, ctx);
  assert.equal(out.split(line).length - 1, 1, 'long line kept once');
  assert.equal(out.split('\n').filter((l) => l === '}').length, 2, 'braces preserved');
});

test('comments strips code comments only inside fenced blocks', () => {
  const input = [
    '# A markdown heading stays',
    '',
    '```js',
    '// drop me',
    'const x = 1; // trailing drop',
    'const url = "http://keep.me"; ',
    '```',
  ].join('\n');
  const out = comments.apply(input, ctx);
  assert.match(out, /# A markdown heading stays/, 'markdown heading preserved');
  assert.ok(!out.includes('drop me'), 'line comment removed');
  assert.ok(!out.includes('trailing drop'), 'trailing comment removed');
  assert.match(out, /http:\/\/keep\.me/, 'url inside string preserved');
});

test('stopwords thins prose but never touches code segments', () => {
  const input = '```\nconst a = the();\n```\nThe cat is on the mat and it is happy.';
  const out = stopwords.apply(input, ctx);
  assert.match(out, /const a = the\(\);/, 'code "the()" untouched');
  assert.ok(!/\bthe\b/.test(out.split('```')[2] ?? ''), 'prose "the" removed');
});

test('splitSegments separates prose and code', () => {
  const segs = splitSegments('intro\n```\ncode\n```\noutro');
  assert.equal(segs.length, 3);
  assert.equal(segs[1]?.code, true);
  assert.equal(segs[0]?.code, false);
});

test('lossless compression never increases tokens and reports stats', () => {
  const input = 'Hello    world.\n\n\n\nHello    world.\n'.repeat(5);
  const { compressed, stats } = compress(input, { level: Level.Lossless });
  assert.ok(stats.compressedTokens <= stats.originalTokens);
  assert.equal(stats.savedTokens, stats.originalTokens - stats.compressedTokens);
  assert.ok(compressed.length > 0);
});

test('budget-aware compression fits the output within the budget', () => {
  const sentences = [
    'The retry policy uses exponential backoff with jitter.',
    'Cats are unrelated mammals that enjoy sunbeams.',
    'Configure max_retries in the client constructor to change retries.',
    'The weather today is sunny with a gentle breeze.',
    'Bananas are an excellent source of potassium for athletes.',
    'Set the backoff base via the retry_base_ms option.',
  ];
  const input = sentences.join(' ');
  const budget = 24;
  const { compressed, stats } = compress(input, {
    query: 'How do I configure the retry policy?',
    budget,
  });
  assert.ok(stats.compressedTokens <= budget, `tokens ${stats.compressedTokens} <= ${budget}`);
  assert.equal(stats.withinBudget, true);
  // The query-relevant sentence about retries should survive.
  assert.match(compressed, /retr(y|ies)/i);
  // An irrelevant sentence should be dropped.
  assert.ok(!/Bananas/.test(compressed) || !/weather/.test(compressed));
});

test('budget already satisfied leaves relevance pass a no-op', () => {
  const input = 'Short text.';
  const { stats } = compress(input, { budget: 1000, query: 'anything' });
  assert.equal(stats.withinBudget, true);
});

test('code mode strips comments across the whole input', () => {
  const input = 'function f() {\n  // a comment\n  return 42;\n}';
  const { compressed } = compress(input, { code: true, level: Level.Lossless });
  assert.ok(!compressed.includes('a comment'));
  assert.match(compressed, /return 42;/);
});
