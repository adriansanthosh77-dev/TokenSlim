/**
 * index.js - THE BRAIN
 *
 * TokenReductionLayer orchestrates three systems:
 *
 *   1. Compressor (LOW RISK)      — strips noise, expands contractions, abbreviates
 *   2. Semantic Cache             — instant replies for similar repeated questions
 *   3. Continuous Flow Summarizer — anchor + fact sheet + working memory
 *
 * Drop-in usage:
 *
 *   const { TokenReductionLayer } = require('./src');
 *   const trl = new TokenReductionLayer({ anthropicApiKey: 'sk-...' });
 *   const reply = await trl.chat('Here is the brief for Gadiva Hair Oil...');
 */

const { compress }               = require('./compressor');
const { SemanticCache }          = require('./cache');
const { ConversationSummarizer } = require('./summarizer');
const { estimateTokens }         = require('./constants');

class TokenReductionLayer {
  /**
   * @param {object} options
   *
   * API
   * @param {string}  [options.anthropicApiKey]       defaults to process.env.ANTHROPIC_API_KEY
   * @param {string}  [options.model]                 default: claude-sonnet-4-20250514
   * @param {number}  [options.maxTokens=1024]
   *
   * Compression
   * @param {object}  [options.customAbbreviations]   extra { phrase: 'ABBR' } pairs
   * @param {boolean} [options.compressionEnabled=true]
   *
   * Cache
   * @param {boolean} [options.cacheEnabled=true]
   * @param {number}  [options.cacheThreshold=0.40]
   * @param {number}  [options.cacheMaxEntries=500]
   * @param {number}  [options.cacheTtlMs=null]       null = no expiry
   *
   * Summarizer
   * @param {boolean} [options.summarizeEnabled=true]
   * @param {number}  [options.summarizeEveryNTurns=10]
   * @param {number}  [options.keepRecentMessages=8]
   *
   * System prompt
   * @param {string}  [options.systemPrompt]          override the default
   */
  constructor(options = {}) {
    this.apiKey    = options.anthropicApiKey || process.env.ANTHROPIC_API_KEY;
    this.model     = options.model     ?? 'claude-sonnet-4-20250514';
    this.maxTokens = options.maxTokens ?? 1024;

    this.customAbbreviations = options.customAbbreviations ?? {};
    this.compressionEnabled  = options.compressionEnabled  ?? true;

    this.cacheEnabled = options.cacheEnabled ?? true;
    this.cache = new SemanticCache({
      threshold:  options.cacheThreshold  ?? 0.40,
      maxEntries: options.cacheMaxEntries ?? 500,
      ttlMs:      options.cacheTtlMs      ?? null,
    });

    this.summarizeEnabled = options.summarizeEnabled ?? true;
    this.summarizer = new ConversationSummarizer({
      triggerEveryNTurns: options.summarizeEveryNTurns ?? 10,
      keepRecentMessages:  options.keepRecentMessages  ?? 8,
    });

    this.systemPrompt = options.systemPrompt ?? `
You are a Branding & Marketing Expert assistant.

MEMORY RULES:
- ANCHOR: The very first user message contains the Permanent Project Goal. Never ignore it.
- FACT SHEET: When you see a [PROJECT FACT SHEET], treat it as the single source of truth
  for brand names, colours, ingredients, slogans, and all final decisions.
- WORKING MEMORY: Recent messages show the live conversation — honour the latest instructions.

ABBREVIATION DICTIONARY (used to save tokens):
ML = machine learning | AI = artificial intelligence | LLM = large language model
API = application programming interface | NLP = natural language processing
NN = neural network | DL = deep learning | JS = JavaScript | TS = TypeScript
DB = database | app = application | repo = repository | dev = development
prod = production | config = configuration | docs = documentation

OUTPUT: Be professional, direct, and concise.
    `.trim();

    this.history = [];
    this._totalsData = { originalTokens: 0, sentTokens: 0, cacheHits: 0, totalRequests: 0 };
  }

  /**
   * Send a user message through the full reduction pipeline.
   *
   * @param {string} userMessage
   * @returns {Promise<{
   *   reply: string,
   *   fromCache: boolean,
   *   cacheMatch?: { similarity: number, originalQuery: string },
   *   compressionStats: object,
   *   totals: object
   * }>}
   */
  async chat(userMessage) {
    this._totalsData.totalRequests++;

    // ── Step 1: Compress ────────────────────────────────────────────────────
    let payload, compressionResult;
    if (this.compressionEnabled) {
      compressionResult = compress(userMessage, { customAbbreviations: this.customAbbreviations });
      payload = compressionResult.payload;
    } else {
      payload = userMessage;
      compressionResult = {
        stats: { originalTokens: estimateTokens(userMessage), compressedTokens: estimateTokens(userMessage), reductionPct: 0 },
        abbreviationsApplied: [],
      };
    }
    this._totalsData.originalTokens += compressionResult.stats.originalTokens;

    // ── Step 2: Semantic cache check (on raw message for best recall) ───────
    if (this.cacheEnabled) {
      const hit = this.cache.get(userMessage);
      if (hit) {
        this._totalsData.cacheHits++;
        return {
          reply: hit.reply,
          fromCache: true,
          cacheMatch: { similarity: hit.similarity, originalQuery: hit.originalQuery },
          compressionStats: compressionResult.stats,
          totals: this._buildTotals(),
        };
      }
    }

    // ── Step 3: Continuous Flow summarization ───────────────────────────────
    if (this.summarizeEnabled) {
      const summarizeFn = async (archiveText, instruction) =>
        this._callAPI(instruction, [{ role: 'user', content: archiveText }]);
      this.history = await this.summarizer.process(this.history, summarizeFn);
    }

    // ── Step 4: Append compressed message ───────────────────────────────────
    this.history.push({ role: 'user', content: payload });
    this._totalsData.sentTokens += compressionResult.stats.compressedTokens;

    // ── Step 5: Call AI ─────────────────────────────────────────────────────
    const reply = await this._callAPI(this.systemPrompt, this.history);

    // ── Step 6: Save reply to history + cache ───────────────────────────────
    this.history.push({ role: 'assistant', content: reply });
    if (this.cacheEnabled) this.cache.set(userMessage, reply);

    return {
      reply,
      fromCache: false,
      compressionStats: compressionResult.stats,
      totals: this._buildTotals(),
    };
  }

  // ── Internal: Anthropic API call ──────────────────────────────────────────
  async _callAPI(system, messages) {
    if (!this.apiKey) {
      throw new Error('No API key found. Set ANTHROPIC_API_KEY env var or pass anthropicApiKey option.');
    }
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: this.maxTokens,
        system,
        messages,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data?.content?.[0]?.text ?? '';
  }

  _buildTotals() {
    const saved = this._totalsData.originalTokens - this._totalsData.sentTokens;
    const pct   = this._totalsData.originalTokens > 0
      ? Math.round((saved / this._totalsData.originalTokens) * 100)
      : 0;
    return {
      originalTokens:  this._totalsData.originalTokens,
      sentTokens:      this._totalsData.sentTokens,
      tokensSaved:     saved,
      reductionPct:    `${pct}%`,
      cacheHits:       this._totalsData.cacheHits,
      totalRequests:   this._totalsData.totalRequests,
      cacheStats:      this.cache.stats(),
      summarizerStats: this.summarizer.stats(),
    };
  }

  /** Reset conversation (start a new session) */
  resetHistory() {
    this.history = [];
    this.summarizer.turns = 0;
    this.summarizer.lastFactSheet = '';
  }

  /** Clear the semantic cache */
  clearCache() { this.cache.clear(); }
}

module.exports = { TokenReductionLayer, SemanticCache, ConversationSummarizer, compress };
