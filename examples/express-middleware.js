/**
 * examples/express-middleware.js
 * Express API proxy — drop this in front of any /chat endpoint.
 *
 *   npm install express
 *   ANTHROPIC_API_KEY=sk-... node examples/express-middleware.js
 */

const express = require('express');
const { TokenReductionLayer } = require('../src');

const app = express();
app.use(express.json());

// In production, create one TRL per authenticated user/session
const sessions = new Map();

function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, new TokenReductionLayer({
      summarizeEveryNTurns: 10,
      keepRecentMessages: 8,
      cacheThreshold: 0.40,
    }));
  }
  return sessions.get(sessionId);
}

// POST /chat — main endpoint
app.post('/chat', async (req, res) => {
  const { message, sessionId = 'default' } = req.body;
  if (!message) return res.status(400).json({ error: 'message required' });

  const trl = getSession(sessionId);
  try {
    const result = await trl.chat(message);
    res.json({
      reply:       result.reply,
      fromCache:   result.fromCache,
      cacheMatch:  result.cacheMatch,
      compression: result.compressionStats,
      totals:      result.totals,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /stats/:sessionId
app.get('/stats/:sessionId', (req, res) => {
  const trl = sessions.get(req.params.sessionId);
  if (!trl) return res.status(404).json({ error: 'session not found' });
  res.json(trl._buildTotals());
});

// POST /reset/:sessionId
app.post('/reset/:sessionId', (req, res) => {
  const trl = sessions.get(req.params.sessionId);
  if (trl) trl.resetHistory();
  res.json({ ok: true });
});

app.listen(3000, () => console.log('Token reduction proxy on http://localhost:3000'));
