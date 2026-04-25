# Token Reduction Layer

Drop-in Node.js middleware that sits between your app and any AI API, compressing prompts and managing conversation memory to cut token usage by **20–40%** — without losing brand names, product details, colours, or key decisions.

---

## How it works — the 3 systems

### 1. Compressor (LOW RISK config)
Strips noise from every user message before it's sent. Three safe layers only:

| Layer | What it does | Example |
|---|---|---|
| Filler removal | Strips "Could you please / I was wondering if" | `"Could you please write a tagline"` → `"write a tagline"` |
| Normalization | Expands contractions, cleans punctuation | `"what's the colour?"` → `"what is the colour?"` |
| Abbreviations | Substitutes known phrases with short codes | `"machine learning"` → `"ML"` |

> **Stop-word deletion and semantic sentence dropping are intentionally disabled.** These would risk stripping brand names, taglines, or colour codes that look "unimportant" to an algorithm but are critical to your project.

---

### 2. Semantic Cache
Every AI reply is stored. Before making a new API call, the cache checks if the incoming question is similar to a previous one (Jaccard similarity + substring bonus). If similarity ≥ 0.40, the cached reply is returned instantly — **zero tokens sent**.

```
"write an Instagram caption for Gadiva"  →  stored
"Instagram post for Gadiva Hair Oil"     →  cache HIT (similarity: 0.71) ⚡
```

---

### 3. Continuous Flow Summarizer
Keeps conversation history lean without losing context. Triggers every 10 turns:

```
BEFORE (unbounded history):
  turn 1, turn 2, turn 3 ... turn 20  →  growing token cost

AFTER (Continuous Flow):
  [ANCHOR]       ← turn 1 (original project brief), NEVER removed
  [FACT SHEET]   ← AI-extracted bullet list of brand names, colours, decisions
  [working mem]  ← last 8 turns raw
```

- **Anchor** — the first message (your project brief) is locked forever. The AI will never forget the brand.
- **Fact Sheet** — the "middle" history is compressed by the AI into a bullet list of permanent facts.
- **Working memory** — the last 8 turns stay raw so the AI remembers "no, make it darker" from 2 messages ago.

Token usage looks like a **staircase that levels off**, not a line to the moon.

---

## 💰 Savings Calculator

Open **`calculator.html`** in any browser — no install, no server needed.

Plug in your numbers and it will show you:
- Estimated token savings per day / month / year
- Cost savings in $ based on your model's pricing
- Live per-technique breakdown (toggle each layer on/off to compare)
- Token usage chart — your bill **with** vs **without** the layer over 20 turns
- Live message compressor — paste any real message and see it compressed in real time

> Works with Claude, GPT-4o, Gemini, or any custom price per million tokens.

---

## Quick start

```bash
git clone <repo>
cd token-reduction-layer
npm test   # verify everything works
```

### Basic usage (Anthropic)

```js
const { TokenReductionLayer } = require('./src');

const trl = new TokenReductionLayer({
  anthropicApiKey: 'sk-...',   // or set ANTHROPIC_API_KEY env var
});

// First message becomes the permanent ANCHOR
const r1 = await trl.chat(
  'We are building Gadiva Hair Oil. Colour: deep gold #C9A84C, midnight black #1A1A1A. ' +
  'Tagline: "Rooted in Nature, Defined by You." Target: women 25-45.'
);

console.log(r1.reply);
console.log(r1.compressionStats);  // { originalTokens, compressedTokens, reductionPct }
console.log(r1.totals);            // session-wide savings + cache stats
```

### Compressor only (any AI provider)

```js
const { compress } = require('./src');

const { payload, stats } = compress(
  'Could you please explain how machine learning and deep learning work?'
);
// payload → '{"intent":"question","msg":"explain how ML DL work?"}'
// stats   → { originalTokens: 16, compressedTokens: 9, reductionPct: 44 }

// Pass payload to OpenAI / Gemini / Cohere / any provider
```

### Express middleware

```bash
ANTHROPIC_API_KEY=sk-... node examples/express-middleware.js
```

```
POST /chat        { "message": "...", "sessionId": "user_123" }
GET  /stats/:id
POST /reset/:id
```

---

## Configuration options

```js
new TokenReductionLayer({
  // API
  anthropicApiKey: 'sk-...',          // or ANTHROPIC_API_KEY env var
  model: 'claude-sonnet-4-20250514',
  maxTokens: 1024,

  // Compression
  compressionEnabled: true,
  customAbbreviations: {              // add your own domain shortcuts
    'Gadiva Hair Oil': 'GHO',
    'colour palette': 'CP',
  },

  // Semantic cache
  cacheEnabled: true,
  cacheThreshold: 0.40,              // 0.0–1.0, lower = looser matching
  cacheMaxEntries: 500,
  cacheTtlMs: null,                  // null = no expiry

  // Continuous Flow summarizer
  summarizeEnabled: true,
  summarizeEveryNTurns: 10,          // summarize every N user turns
  keepRecentMessages: 8,             // raw working-memory window size

  // System prompt override
  systemPrompt: 'You are a ...',
})
```

---

## File structure

```
token-reduction-layer/
├── src/
│   ├── constants.js      Shared patterns, helpers, abbreviation dictionary
│   ├── compressor.js     LOW RISK 3-layer compression pipeline
│   ├── cache.js          Semantic cache (Jaccard similarity)
│   ├── summarizer.js     Continuous Flow memory (Anchor + Fact Sheet + Working Mem)
│   └── index.js          TokenReductionLayer orchestrator
├── examples/
│   ├── basic.js                  Anthropic quickstart
│   ├── express-middleware.js     REST API proxy
│   └── openai-compatible.js      Compressor-only with OpenAI
├── calculator.html           Open in browser — interactive savings calculator
├── tests/
│   ├── compressor.test.js
│   └── cache.test.js
├── package.json
└── README.md
```

---

## What each system saves

| Technique | Token saving | Notes |
|---|---|---|
| Filler removal | 5–15% per message | Safe, zero risk |
| Abbreviations | 5–10% per message | AI told the dictionary in system prompt |
| Semantic cache | 100% on cache hits | Grows more valuable over time |
| Continuous Flow | 40–70% on history | After turn 10+ |
| **Combined** | **20–40% typical** | Up to 70%+ on long sessions |

---

## Running tests

```bash
npm test
```

---

## License

MIT
