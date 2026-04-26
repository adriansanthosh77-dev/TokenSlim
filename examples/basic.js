/**
 * examples/basic.js
 * Works with any model SDK by passing modelCaller.
 */

const { TokenReductionLayer } = require('../src');

async function main() {
  const trl = new TokenReductionLayer({
    provider: 'custom',
    model: 'your-model-name',
    modelCaller: async request => {
      // Replace this with OpenAI, Anthropic, Gemini, Ollama, Groq, etc.
      console.log('\nSYSTEM:', request.system);
      console.log('MESSAGES:', request.messages);
      return 'Demo reply from your model client.';
    },
  });

  const r1 = await trl.chat(
    'We are building a brand called Gadiva Hair Oil. ' +
    'The colour palette is deep gold (#C9A84C) and midnight black (#1A1A1A). ' +
    'The tagline is "Rooted in Nature, Defined by You." Target audience is women 25-45.'
  );
  console.log('Reply 1:', r1.reply);
  console.log('Compression:', r1.compressionStats);

  const r2 = await trl.chat('Could you please write a short Instagram caption for Gadiva?');
  console.log('\nReply 2:', r2.reply);

  const r3 = await trl.chat('Write an Instagram post for Gadiva Hair Oil');
  console.log('\nReply 3 (from cache?):', r3.fromCache);
  if (r3.fromCache) console.log('Cache match similarity:', r3.cacheMatch.similarity.toFixed(3));

  console.log('\nSession totals:', r3.totals);
}

main().catch(console.error);
