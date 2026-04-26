/**
 * index.js
 * Provider-agnostic token reduction layer with optional built-in Anthropic support.
 */

const { compress } = require('./compressor');
const { SemanticCache } = require('./cache');
const { ConversationSummarizer } = require('./summarizer');
const { estimateTokens } = require('./constants');

class TokenReductionLayer {
  /**
   * @param {object} options
   * @param {string} [options.provider='custom']
   * @param {Function} [options.modelCaller]
   * @param {Function} [options.summarizerCaller]
   * @param {string} [options.anthropicApiKey]
   * @param {string} [options.apiKey]
   * @param {string} [options.model='claude-sonnet-4-20250514']
   * @param {number} [options.maxTokens=1024]
   * @param {object} [options.customAbbreviations]
   * @param {boolean} [options.compressionEnabled=true]
   * @param {'tagged'|'json'|'raw'} [options.payloadMode='raw']
   * @param {boolean} [options.expandContractions=false]
   * @param {boolean} [options.cacheEnabled=true]
   * @param {number} [options.cacheThreshold=0.4]
   * @param {number} [options.cacheMaxEntries=500]
   * @param {number|null} [options.cacheTtlMs=null]
   * @param {number} [options.cacheMinSharedKeywords=1]
   * @param {boolean} [options.cacheRequireIntentMatch=true]
   * @param {boolean} [options.summarizeEnabled=true]
   * @param {number} [options.summarizeEveryNTurns=10]
   * @param {number} [options.keepRecentMessages=8]
   * @param {'compact'|'bullets'} [options.factFormat='compact']
   * @param {string} [options.systemPrompt]
   */
  constructor(options = {}) {
    this.provider = options.provider ?? (options.modelCaller ? 'custom' : 'anthropic');
    this.apiKey = options.anthropicApiKey || options.apiKey || process.env.ANTHROPIC_API_KEY;
    this.model = options.model ?? 'claude-sonnet-4-20250514';
    this.maxTokens = options.maxTokens ?? 1024;
    this.modelCaller = options.modelCaller ?? null;
    this.summarizerCaller = options.summarizerCaller ?? null;

    this.customAbbreviations = options.customAbbreviations ?? {};
    this.compressionEnabled = options.compressionEnabled ?? true;
    this.payloadMode = options.payloadMode ?? 'raw';
    this.expandContractions = options.expandContractions ?? false;

    this.cacheEnabled = options.cacheEnabled ?? true;
    this.cache = new SemanticCache({
      threshold: options.cacheThreshold ?? 0.40,
      maxEntries: options.cacheMaxEntries ?? 500,
      ttlMs: options.cacheTtlMs ?? null,
      minSharedKeywords: options.cacheMinSharedKeywords ?? 1,
      requireIntentMatch: options.cacheRequireIntentMatch ?? true,
    });

    this.summarizeEnabled = options.summarizeEnabled ?? true;
    this.summarizer = new ConversationSummarizer({
      triggerEveryNTurns: options.summarizeEveryNTurns ?? 10,
      keepRecentMessages: options.keepRecentMessages ?? 8,
      factFormat: options.factFormat ?? 'compact',
    });

    this.systemPrompt = options.systemPrompt ?? [
      'Use the first user message as the anchor.',
      'Treat [FACTS] as source of truth.',
      'Be concise and preserve constraints.',
    ].join(' ');

    this.history = [];
    this._totalsData = {
      originalTokens: 0,
      sentTokens: 0,
      promptTokensEstimated: 0,
      cacheHits: 0,
      totalRequests: 0,
    };
  }

  /**
   * @param {string} userMessage
   * @param {object} [options]
   * @param {Function} [options.modelCaller]
   * @param {Function} [options.summarizerCaller]
   * @returns {Promise<object>}
   */
  async chat(userMessage, options = {}) {
    this._totalsData.totalRequests++;

    const compressionResult = this.compressionEnabled
      ? compress(userMessage, {
          customAbbreviations: this.customAbbreviations,
          payloadMode: this.payloadMode,
          expandContractions: this.expandContractions,
        })
      : {
          original: userMessage,
          compressed: userMessage,
          payload: userMessage,
          intent: 'instruct',
          abbreviationsApplied: [],
          stats: {
            originalTokens: estimateTokens(userMessage),
            compressedTokens: estimateTokens(userMessage),
            reductionPct: 0,
          },
        };

    this._totalsData.originalTokens += compressionResult.stats.originalTokens;

    if (this.cacheEnabled) {
      const hit = this.cache.get(userMessage, { intent: compressionResult.intent });
      if (hit) {
        this._totalsData.cacheHits++;
        return {
          reply: hit.reply,
          fromCache: true,
          cacheMatch: { similarity: hit.similarity, originalQuery: hit.originalQuery, intent: hit.intent },
          compressionStats: compressionResult.stats,
          totals: this._buildTotals(),
        };
      }
    }

    if (this.summarizeEnabled) {
      const summarizeFn = async (archiveText, instruction) => {
        const request = {
          system: instruction,
          messages: [{ role: 'user', content: archiveText }],
          model: this.model,
          maxTokens: Math.min(this.maxTokens, 512),
          purpose: 'summarize',
        };
        return this._invokeModel(request, options.summarizerCaller || this.summarizerCaller || options.modelCaller);
      };
      this.history = await this.summarizer.process(this.history, summarizeFn);
    }

    this.history.push({ role: 'user', content: compressionResult.payload });
    this._totalsData.sentTokens += compressionResult.stats.compressedTokens;

    const request = this.prepareRequest();
    this._totalsData.promptTokensEstimated += this._estimatePromptTokens(request);
    const reply = await this._invokeModel(request, options.modelCaller);

    this.history.push({ role: 'assistant', content: reply });
    if (this.cacheEnabled) this.cache.set(userMessage, reply, { intent: compressionResult.intent });

    return {
      reply,
      fromCache: false,
      compressionStats: compressionResult.stats,
      totals: this._buildTotals(),
    };
  }

  prepareRequest() {
    return {
      system: this.systemPrompt,
      messages: [...this.history],
      model: this.model,
      maxTokens: this.maxTokens,
      provider: this.provider,
    };
  }

  async _invokeModel(request, overrideCaller) {
    const caller = overrideCaller || this.modelCaller;
    if (caller) {
      const output = await caller(request);
      if (typeof output === 'string') return output;
      if (output && typeof output.reply === 'string') return output.reply;
      throw new Error('Custom modelCaller must return a string or { reply } object.');
    }
    if (this.provider !== 'anthropic') {
      throw new Error('No modelCaller provided. Pass modelCaller for OpenAI, Gemini, local models, or any custom SDK.');
    }
    return this._callAnthropic(request);
  }

  async _callAnthropic(request) {
    if (!this.apiKey) {
      throw new Error('No API key found. Set ANTHROPIC_API_KEY, pass anthropicApiKey, or provide modelCaller.');
    }
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: request.model,
        max_tokens: request.maxTokens,
        system: request.system,
        messages: request.messages,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data?.content?.[0]?.text ?? '';
  }

  _estimatePromptTokens(request) {
    const messageTokens = request.messages.reduce(
      (total, message) => total + estimateTokens(String(message.content || '')),
      0
    );
    return estimateTokens(request.system || '') + messageTokens;
  }

  _buildTotals() {
    const saved = this._totalsData.originalTokens - this._totalsData.sentTokens;
    const pct = this._totalsData.originalTokens > 0
      ? Math.round((saved / this._totalsData.originalTokens) * 100)
      : 0;
    return {
      originalTokens: this._totalsData.originalTokens,
      sentTokens: this._totalsData.sentTokens,
      tokensSaved: saved,
      reductionPct: `${pct}%`,
      promptTokensEstimated: this._totalsData.promptTokensEstimated,
      cacheHits: this._totalsData.cacheHits,
      totalRequests: this._totalsData.totalRequests,
      cacheStats: this.cache.stats(),
      summarizerStats: this.summarizer.stats(),
    };
  }

  resetHistory() {
    this.history = [];
    this.summarizer.turns = 0;
    this.summarizer.lastFactSheet = '';
  }

  clearCache() {
    this.cache.clear();
  }
}

module.exports = { TokenReductionLayer, SemanticCache, ConversationSummarizer, compress };
