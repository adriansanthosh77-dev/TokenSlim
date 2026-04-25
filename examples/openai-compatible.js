/**
 * examples/openai-compatible.js
 * Use ONLY the compressor with any AI provider (OpenAI, Gemini, Cohere, etc.)
 *
 *   npm install openai
 *   OPENAI_API_KEY=sk-... node examples/openai-compatible.js
 */

const { compress } = require('../src');

// Swap this for any AI client
async function callOpenAI(payload) {
  const { default: OpenAI } = await import('openai');
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const res = await client.chat.completions.create({
    model: 'gpt-4o',
    messages: [{ role: 'user', content: payload }],
  });
  return res.choices[0].message.content;
}

async function main() {
  const raw = 'Could you please kindly explain to me how machine learning and deep learning work?';
  const { payload, stats } = compress(raw);

  console.log('Original:', raw);
  console.log('Payload :', payload);
  console.log(`Tokens  : ${stats.originalTokens} → ${stats.compressedTokens} (${stats.reductionPct}% reduction)`);

  const reply = await callOpenAI(payload);
  console.log('Reply   :', reply);
}

main().catch(console.error);
