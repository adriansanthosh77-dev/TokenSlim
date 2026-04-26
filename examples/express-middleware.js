/**
 * examples/express-middleware.js
 * Express proxy in front of any chat model.
 *
 *   npm install express openai
 *   OPENAI_API_KEY=sk-... node examples/express-middleware.js
 */

const express = require('express');
const { TokenReductionLayer } = require('../src');

const app = express();
app.use(express.json());

const sessions = new Map();

async function createOpenAIModelCaller() {
  const { default: OpenAI } = await import('openai');
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  return async request => {
    const res = await client.chat.completions.create({
      model: request.model,
      max_tokens: request.maxTokens,
      messages: [
        { role: 'system', content: request.system },
        ...request.messages,
      ],
    });
    return res.choices[0].message.content;
  };
}

let sharedCallerPromise = null;
function getCaller() {
  if (!sharedCallerPromise) sharedCallerPromise = createOpenAIModelCaller();
  return sharedCallerPromise;
}

async function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, new TokenReductionLayer({
      provider: 'custom',
      model: 'gpt-4o-mini',
      modelCaller: await getCaller(),
      summarizeEveryNTurns: 10,
      keepRecentMessages: 8,
      cacheThreshold: 0.55,
      cacheMinSharedKeywords: 2,
      factFormat: 'compact',
    }));
  }
  return sessions.get(sessionId);
}

app.post('/chat', async (req, res) => {
  const { message, sessionId = 'default' } = req.body;
  if (!message) return res.status(400).json({ error: 'message required' });

  const trl = await getSession(sessionId);
  try {
    const result = await trl.chat(message);
    res.json({
      reply: result.reply,
      fromCache: result.fromCache,
      cacheMatch: result.cacheMatch,
      compression: result.compressionStats,
      totals: result.totals,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/stats/:sessionId', (req, res) => {
  const trl = sessions.get(req.params.sessionId);
  if (!trl) return res.status(404).json({ error: 'session not found' });
  res.json(trl._buildTotals());
});

app.post('/reset/:sessionId', (req, res) => {
  const trl = sessions.get(req.params.sessionId);
  if (trl) trl.resetHistory();
  res.json({ ok: true });
});

app.listen(3000, () => console.log('Token reduction proxy on http://localhost:3000'));
