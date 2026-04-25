/**
 * examples/basic.js
 * Basic usage — drop in your API key and run.
 *
 *   ANTHROPIC_API_KEY=sk-... node examples/basic.js
 */

const { TokenReductionLayer } = require('../src');

async function main() {
  const trl = new TokenReductionLayer({
    // anthropicApiKey: 'sk-...', // or set ANTHROPIC_API_KEY env var
  });

  // First message — becomes the permanent ANCHOR (project brief)
  const r1 = await trl.chat(
    'We are building a brand called Gadiva Hair Oil. ' +
    'The colour palette is deep gold (#C9A84C) and midnight black (#1A1A1A). ' +
    'The tagline is "Rooted in Nature, Defined by You." Target audience is women 25-45.'
  );
  console.log('Reply 1:', r1.reply);
  console.log('Compression:', r1.compressionStats);

  // Follow-up question
  const r2 = await trl.chat('Could you please write a short Instagram caption for Gadiva?');
  console.log('\nReply 2:', r2.reply);

  // Similar to r2 — should hit the semantic cache
  const r3 = await trl.chat('Write an Instagram post for Gadiva Hair Oil');
  console.log('\nReply 3 (from cache?):', r3.fromCache);
  if (r3.fromCache) console.log('Cache match similarity:', r3.cacheMatch.similarity.toFixed(3));

  // Session totals
  console.log('\nSession totals:', r1.totals);
}

main().catch(console.error);
