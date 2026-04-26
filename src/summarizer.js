/**
 * summarizer.js
 * Compact conversation memory with a permanent anchor, compact fact sheet,
 * and a short recent-message window.
 */

class ConversationSummarizer {
  /**
   * @param {object} options
   * @param {number} [options.triggerEveryNTurns=10]
   * @param {number} [options.keepRecentMessages=8]
   * @param {'compact'|'bullets'} [options.factFormat='compact']
   */
  constructor(options = {}) {
    this.triggerEveryNTurns = options.triggerEveryNTurns ?? 10;
    this.keepRecentMessages = options.keepRecentMessages ?? 8;
    this.factFormat = options.factFormat ?? 'compact';
    this.turns = 0;
    this.lastFactSheet = '';
  }

  /**
   * @param {Array<{role:string, content:string}>} history
   * @param {Function} summarizeApiCall
   * @returns {Promise<Array<{role:string, content:string}>>}
   */
  async process(history, summarizeApiCall) {
    this.turns++;

    const shouldSummarize =
      this.turns % this.triggerEveryNTurns === 0 &&
      history.length > this.keepRecentMessages + 2;

    if (!shouldSummarize) return history;

    const anchor = history[0];
    const recent = history.slice(-this.keepRecentMessages);
    const toCondense = history.slice(1, -this.keepRecentMessages);
    if (toCondense.length === 0) return history;

    const archiveText = toCondense
      .map(message => `${message.role.toUpperCase()}: ${typeof message.content === 'string' ? message.content : JSON.stringify(message.content)}`)
      .join('\n');

    const extractionInstruction =
      'Extract permanent facts only: brand names, product names, colours, numbers, URLs, ' +
      'ingredients, slogans, APIs, constraints, and final decisions. ' +
      `Format as ${this.factFormat === 'compact' ? 'ultra-compact key=value lines' : 'a concise bulleted list'}. ` +
      'Ignore greetings, filler, and temporary brainstorming.';

    let factSheet;
    try {
      factSheet = await summarizeApiCall(archiveText, extractionInstruction);
      this.lastFactSheet = factSheet;
    } catch (err) {
      factSheet = this.lastFactSheet || '[Fact extraction failed; using recent messages]';
    }

    return [
      anchor,
      { role: 'system', content: `[FACTS]\n${factSheet}` },
      ...recent,
    ];
  }

  stats() {
    return {
      turns: this.turns,
      triggerEveryNTurns: this.triggerEveryNTurns,
      keepRecentMessages: this.keepRecentMessages,
      factFormat: this.factFormat,
      lastFactSheet: this.lastFactSheet || 'none yet',
    };
  }
}

module.exports = { ConversationSummarizer };
