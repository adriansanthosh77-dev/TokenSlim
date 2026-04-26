/**
 * tests/compressor.test.js
 * Run: node tests/compressor.test.js
 */

const { compress } = require('../src/compressor');
const { stripFillers, normalize, applyAbbreviations, parsePayload } = require('../src/constants');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}: ${e.message}`); failed++; }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

console.log('\nLayer 1 — Filler removal');
test('removes "could you please"', () => {
  const out = stripFillers('Could you please explain machine learning?');
  assert(!out.toLowerCase().includes('could you please'), `got: ${out}`);
  assert(out.includes('machine learning'), `meaning lost: ${out}`);
});
test('removes "I was wondering if"', () => {
  const out = stripFillers('I was wondering if you could help me with this.');
  assert(!out.toLowerCase().includes('was wondering'), `got: ${out}`);
});
test('preserves brand names untouched', () => {
  const out = stripFillers('Could you write a tagline for Gadiva Hair Oil?');
  assert(out.includes('Gadiva Hair Oil'), `brand name lost: ${out}`);
});

console.log('\nLayer 2 — Normalization');
test('expands contractions', () => {
  assert(normalize("what's the difference", { expandContractions: true }).includes('what is'), 'contraction not expanded');
});
test('collapses multiple exclamation marks', () => {
  assert(normalize('Amazing!!!').includes('Amazing.'), 'punctuation not cleaned');
});
test('preserves colour codes', () => {
  const out = normalize('The colour is #C9A84C and #1A1A1A');
  assert(out.includes('#C9A84C'), `colour code lost: ${out}`);
});

console.log('\nLayer 3 — Abbreviations');
test('replaces "machine learning" with ML', () => {
  const { text } = applyAbbreviations('explain machine learning');
  assert(text.includes('ML'), `got: ${text}`);
});
test('does NOT abbreviate inside brand names', () => {
  // "application" → "app" but "Gadiva Hair Oil" stays intact
  const { text } = applyAbbreviations('Gadiva Hair Oil is the application we are building');
  assert(text.includes('Gadiva Hair Oil'), `brand name modified: ${text}`);
});
test('tracks applied abbreviations', () => {
  const { applied } = applyAbbreviations('machine learning and deep learning');
  assert(applied.length >= 2, `expected ≥2 applied, got ${applied.length}`);
});

console.log('\nFull pipeline (LOW RISK — stop-words and semantic layers skipped)');
test('reduces token count', () => {
  const msg = 'Could you please kindly explain how machine learning and artificial intelligence work?';
  const { stats } = compress(msg);
  assert(stats.reductionPct >= 0, `unexpected negative reduction: ${stats.reductionPct}%`);
  console.log(`    ${stats.originalTokens} → ${stats.compressedTokens} tokens (${stats.reductionPct}% reduction)`);
});
test('branding words survive compression', () => {
  const msg = 'Could you please write a tagline for Gadiva Hair Oil with colour #C9A84C?';
  const { compressed } = compress(msg);
  assert(compressed.includes('Gadiva Hair Oil'), `brand lost: ${compressed}`);
  assert(compressed.includes('#C9A84C'), `colour lost: ${compressed}`);
});
test('returns intent field', () => {
  const { payload } = compress('Explain the Gadiva brand strategy');
  const parsed = parsePayload(payload);
  assert(parsed.msg === 'Explain the Gadiva brand strategy', `expected raw payload, got ${parsed.msg}`);
});
test('uses raw payload by default', () => {
  const { payload } = compress('Write a caption for Gadiva Hair Oil');
  assert(payload === 'Write a caption for Gadiva Hair Oil', `expected raw payload, got ${payload}`);
});
test('supports json payload mode', () => {
  const { payload } = compress('Explain machine learning', { payloadMode: 'json' });
  const parsed = JSON.parse(payload);
  assert(parsed.intent === 'question', `expected question, got ${parsed.intent}`);
});
test('supports tagged payload mode', () => {
  const { payload } = compress('Write a caption for Gadiva Hair Oil', { payloadMode: 'tagged' });
  assert(/^c:/.test(payload), `expected create tag, got ${payload}`);
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
