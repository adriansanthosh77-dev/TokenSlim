/**
 * summarizer.js - CONTINUOUS FLOW MEMORY
 *
 * Keeps the AI's context lean without losing anything important.
 *
 * Memory structure after each summarization:
 *
 *   [ ANCHOR ]          ← history[0], the original project brief, NEVER removed
 *   [ FACT SHEET ]      ← AI-extracted bullet list of brand names, colours, decisions
 *   [ "Facts synced." ] ← assistant ack
 *   [ WORKING MEMORY ]  ← last N raw turns, untouched
 *
 * This means:
 *   - Brand names / product details live in the Anchor forever
 *   - Key decisions from the "middle" are distilled into the Fact Sheet
 *   - The most recent back-and-forth stays raw so the AI remembers "make it darker"
 */

class ConversationSummarizer {
  /**
   * @param {object} options
   * @param {number} [options.triggerEveryNTurns=10]  summarize every N user turns
   * @param {number} [options.keepRecentMessages=8]   raw working-memory window
   */
  constructor(options = {}) {
    this.triggerEveryNTurns = options.triggerEveryNTurns ?? 10;
    this.keepRecentMessages  = options.keepRecentMessages  ?? 8;
    this.turns = 0;
    this.lastFactSheet = '';
  }

  /**
   * Call this before every API request.
   * Processes history and returns the (possibly compressed) version to send.
   *
   * @param {Array<{role:string, content:string}>} history  full conversation so far
   * @param {Function} summarizeApiCall  async (archiveText, instruction) => string
   * @returns {Array<{role:string, content:string}>}
   */
  async process(history, summarizeApiCall) {
    this.turns++;

    const shouldSummarize =
      this.turns % this.triggerEveryNTurns === 0 &&
      history.length > this.keepRecentMessages + 2;

    if (!shouldSummarize) return history;

    // 1. ANCHOR — first message (the project brief), locked forever
    const anchor = history[0];

    // 2. WORKING MEMORY — last N turns, kept raw
    const recent = history.slice(-this.keepRecentMessages);

    // 3. ARCHIVE — everything in between that needs condensing
    const toCondense = history.slice(1, -this.keepRecentMessages);
    if (toCondense.length === 0) return history;

    const archiveText = toCondense
      .map(m => `${m.role.toUpperCase()}: ${typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}`)
      .join('\n');

    // 4. FACT EXTRACTION — ask the AI to pull permanent facts only
    const extractionInstruction =
      'Extract ALL permanent facts from this conversation: brand names, product names, ' +
      'colour palettes, ingredients, fonts, slogans, and any final decisions made. ' +
      'Format as a concise bulleted list. Ignore greetings, filler, and small talk.';

    let factSheet;
    try {
      factSheet = await summarizeApiCall(archiveText, extractionInstruction);
      this.lastFactSheet = factSheet;
    } catch (err) {
      // On failure, fall back to the previous fact sheet (or a plain note)
      factSheet = this.lastFactSheet || '[Fact extraction failed — continuing from recent messages]';
    }

    // 5. RECONSTRUCT — Brief + Facts + Recent working memory
    return [
      anchor,
      { role: 'user',      content: `[PROJECT FACT SHEET]:\n${factSheet}` },
      { role: 'assistant', content: 'Facts synced. Continuing.' },
      ...recent,
    ];
  }

  stats() {
    return {
      turns: this.turns,
      triggerEveryNTurns: this.triggerEveryNTurns,
      keepRecentMessages: this.keepRecentMessages,
      lastFactSheet: this.lastFactSheet || 'none yet',
    };
  }
}

module.exports = { ConversationSummarizer };
