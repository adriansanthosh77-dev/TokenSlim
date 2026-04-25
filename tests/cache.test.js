/**
 * tests/cache.test.js
 * Run: node tests/cache.test.js
 */

const { SemanticCache } = require('../src/cache');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}: ${e.message}`); failed++; }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const cache = new SemanticCache({ threshold: 0.40 });

console.log('\nSemantic Cache');
test('returns null on empty cache', () => {
  assert(cache.get('what is machine learning') === null);
});
test('stores and retrieves exact match', () => {
  cache.set('what is machine learning', 'ML is a subset of AI.');
  const hit = cache.get('what is machine learning');
  assert(hit !== null, 'expected a hit');
  assert(hit.reply === 'ML is a subset of AI.', `wrong reply: ${hit.reply}`);
});
test('hits on a similar query', () => {
  const hit = cache.get('explain machine learning to me');
  assert(hit !== null, 'expected cache hit on similar phrasing');
  console.log(`    similarity: ${hit.similarity.toFixed(3)}`);
});
test('misses on unrelated query', () => {
  const hit = cache.get('what is the weather in Tokyo today');
  assert(hit === null, `expected miss, got similarity hit`);
});
test('tracks hit/miss stats', () => {
  const stats = cache.stats();
  assert(stats.hits >= 2,   `hits: ${stats.hits}`);
  assert(stats.misses >= 1, `misses: ${stats.misses}`);
  console.log(`    stats: ${JSON.stringify(stats)}`);
});
test('respects maxEntries (LRU eviction)', () => {
  const small = new SemanticCache({ maxEntries: 3 });
  small.set('a', '1'); small.set('b', '2'); small.set('c', '3'); small.set('d', '4');
  assert(small.entries.length === 3, `expected 3, got ${small.entries.length}`);
});
test('clear() resets everything', () => {
  const c = new SemanticCache();
  c.set('hello', 'world');
  c.clear();
  assert(c.entries.length === 0, 'entries not cleared');
  assert(c.hits === 0 && c.misses === 0, 'stats not reset');
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
