/**
 * compressor.js - LOW RISK CONFIG
 *
 * Safety-first compression pipeline.
 * Removes noise (fillers, contractions, abbreviations) but deliberately
 * skips stop-word deletion and semantic sentence dropping so that branding
 * words, product names, colour palettes, and taglines are NEVER lost.
 *
 * Active layers:
 *   1. Filler removal   — "Could you please / I was wondering if" → removed
 *   2. Normalization    — contractions expanded, punctuation cleaned
 *   3. Abbreviations    — "machine learning" → ML, etc.
 *
 * Intentionally SKIPPED:
 *   ✗ Stop-word deletion   (strips branding nuance)
 *   ✗ Semantic compression (drops sentences that may hold key decisions)
 */

const {
  estimateTokens,
  stripFillers,
  normalize,
  applyAbbreviations,
  inferIntent,
  formatPayload,
} = require('./constants');

/**
 * Compress a raw user message through the safe 3-layer pipeline.
 *
 * @param {string} rawText
 * @param {object} options
 * @param {object} [options.customAbbreviations]  extra { phrase: 'ABBR' } pairs
 * @param {number} [options.minWords=3]           skip compression below this word count
 * @returns {{ original, compressed, payload, stats, abbreviationsApplied }}
 */
function compress(rawText, options = {}) {
  const {
    customAbbreviations = {},
    minWords = 3,
    payloadMode = 'raw',
    expandContractions = false,
  } = options;

  if (!rawText || rawText.trim().split(/\s+/).length < minWords) {
    const intent = inferIntent(rawText || '');
    return {
      original: rawText,
      compressed: rawText,
      payload: formatPayload(intent, rawText, payloadMode),
      stats: { originalTokens: estimateTokens(rawText), compressedTokens: estimateTokens(rawText), reductionPct: 0 },
      abbreviationsApplied: [],
      intent,
    };
  }

  // Layer 1 — filler removal
  const s1 = stripFillers(rawText);

  // Layer 2 — normalization
  const s2 = normalize(s1, { expandContractions });

  // Layer 3 — abbreviations (stop-words + semantic intentionally skipped)
  const { text: compressed, applied } = applyAbbreviations(s2, customAbbreviations);
  const intent = inferIntent(compressed);

  const originalTokens   = estimateTokens(rawText);
  const compressedTokens = estimateTokens(compressed);

  return {
    original: rawText,
    compressed,
    payload: formatPayload(intent, compressed, payloadMode),
    abbreviationsApplied: applied,
    intent,
    stats: {
      originalTokens,
      compressedTokens,
      reductionPct: Math.round((1 - compressedTokens / originalTokens) * 100),
    },
  };
}

module.exports = { compress };
