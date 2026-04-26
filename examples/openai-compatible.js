/**
 * examples/openai-compatible.js
 * OpenAI example using the provider-agnostic modelCaller API.
 *
 *   npm install openai
 *   OPENAI_API_KEY=sk-... node examples/openai-compatible.js
 */

const { TokenReductionLayer } = require('../src');

async function main() {
  const { default: OpenAI } = await import('openai');
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const trl = new TokenReductionLayer({
    provider: 'custom',
    model: 'gpt-4o-mini',
    modelCaller: async request => {
      const messages = [
        { role: 'system', content: request.system },
        ...request.messages,
      ];
      const res = await client.chat.completions.create({
        model: request.model,
        messages,
        max_tokens: request.maxTokens,
      });
      return res.choices[0].message.content;
    },
  });

  const result = await trl.chat(
    'Could you please kindly explain how machine learning and deep learning work?'
  );

  console.log('Reply   :', result.reply);
  console.log('Payload :', trl.history[0].content);
  console.log(
    `Tokens  : ${result.compressionStats.originalTokens} -> ` +
    `${result.compressionStats.compressedTokens} ` +
    `(${result.compressionStats.reductionPct}% reduction)`
  );
}

main().catch(console.error);
