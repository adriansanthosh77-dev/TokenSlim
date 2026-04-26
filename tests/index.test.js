/**
 * tests/index.test.js
 * Run: node tests/index.test.js
 */

const { TokenReductionLayer } = require('../src');

let passed = 0, failed = 0;
function test(name, fn) {
  Promise.resolve()
    .then(fn)
    .then(() => { console.log(`  ✓ ${name}`); passed++; })
    .catch(error => { console.error(`  ✗ ${name}: ${error.message}`); failed++; })
    .finally(() => {
      if (passed + failed === total) {
        console.log(`\n${passed} passed, ${failed} failed\n`);
        process.exit(failed > 0 ? 1 : 0);
      }
    });
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const total = 3;

console.log('\nTokenReductionLayer');

test('uses custom modelCaller for any provider', async () => {
  const seen = [];
  const trl = new TokenReductionLayer({
    provider: 'custom',
    model: 'gpt-4o-mini',
    modelCaller: async request => {
      seen.push(request);
      return 'custom reply';
    },
  });
  const result = await trl.chat('Could you please explain machine learning?');
  assert(result.reply === 'custom reply', `unexpected reply: ${result.reply}`);
  assert(seen.length === 1, `expected one request, got ${seen.length}`);
  assert(seen[0].messages[0].content === 'explain ML?', `expected lean raw payload, got ${seen[0].messages[0].content}`);
});

test('prepareRequest exposes provider-agnostic prompt package', async () => {
  const trl = new TokenReductionLayer({ provider: 'custom', modelCaller: async () => 'ok' });
  await trl.chat('Write a product tagline');
  const request = trl.prepareRequest();
  assert(typeof request.system === 'string' && request.system.length > 0, 'missing system prompt');
  assert(Array.isArray(request.messages) && request.messages.length >= 2, 'missing conversation history');
});

test('uses dedicated summarizer caller when provided', async () => {
  let summarizeCalls = 0;
  let answerCalls = 0;
  const trl = new TokenReductionLayer({
    provider: 'custom',
    summarizeEveryNTurns: 2,
    keepRecentMessages: 1,
    modelCaller: async () => {
      answerCalls++;
      return 'answer';
    },
    summarizerCaller: async () => {
      summarizeCalls++;
      return 'brand=Gadiva';
    },
  });

  await trl.chat('We are building Gadiva Hair Oil');
  await trl.chat('Write a caption for the launch');
  await trl.chat('Make it shorter');
  await trl.chat('Give me three options');

  assert(answerCalls === 4, `expected 4 answer calls, got ${answerCalls}`);
  assert(summarizeCalls >= 1, `expected summarizer caller to run, got ${summarizeCalls}`);
});
