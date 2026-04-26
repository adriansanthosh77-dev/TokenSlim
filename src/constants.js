/**
 * constants.js
 * Shared patterns, dictionaries, and helpers used across the pipeline.
 */

const FILLER_PATTERNS = [
  /\b(?:please\s+)?(?:kindly\s+)?could\s+you\s+(?:please\s+)?/gi,
  /\bi\s+was\s+wondering\s+if\s+(?:you\s+could\s+)?/gi,
  /\bi\s+would\s+(?:really\s+)?like\s+(?:to\s+(?:ask|know)\s+)?/gi,
  /\bwould\s+you\s+mind\s+/gi,
  /\bjust\s+(?:wanted|checking|asking|wondering)\s+/gi,
  /\bthanks?\s*(?:in\s+advance|a\s+lot|so\s+much)?\s*/gi,
  /\bhope\s+you(?:'re|re)\s+doing\s+well\.?\s*/gi,
  /\bkindly\b\s*/gi,
  /\bi\s+(?:just|really|honestly|basically|literally)\s+/gi,
  /\bactually\b\s*/gi,
  /\bvery\s+very\b/gi,
  /\b(?:um+|uh+|er+)\b\s*/gi,
  /\bso\s+basically\b\s*/gi,
  /\byou\s+know\b\s*/gi,
  /\bkind\s+of\b\s*/gi,
  /\bsort\s+of\b\s*/gi,
];

const CONTRACTIONS = [
  [/\bwhat's\b/gi, 'what is'], [/\bit's\b/gi, 'it is'],
  [/\bi'm\b/gi, 'I am'],       [/\bcan't\b/gi, 'cannot'],
  [/\bdon't\b/gi, 'do not'],   [/\bisn't\b/gi, 'is not'],
  [/\bwon't\b/gi, 'will not'], [/\bdidn't\b/gi, 'did not'],
  [/\bwouldn't\b/gi, 'would not'], [/\bthey're\b/gi, 'they are'],
  [/\byou're\b/gi, 'you are'], [/\bwe're\b/gi, 'we are'],
  [/\bthat's\b/gi, 'that is'], [/\bthere's\b/gi, 'there is'],
  [/\bhe's\b/gi, 'he is'],     [/\bshe's\b/gi, 'she is'],
  [/\bwhere's\b/gi, 'where is'], [/\bhow's\b/gi, 'how is'],
];

const DEFAULT_ABBREVIATIONS = {
  'machine learning': 'ML',
  'artificial intelligence': 'AI',
  'natural language processing': 'NLP',
  'application programming interface': 'API',
  'user interface': 'UI',
  'user experience': 'UX',
  'database': 'DB',
  'javascript': 'JS',
  'typescript': 'TS',
  'large language model': 'LLM',
  'neural network': 'NN',
  'deep learning': 'DL',
  'as soon as possible': 'ASAP',
  'application': 'app',
  'repository': 'repo',
  'development': 'dev',
  'production': 'prod',
  'configuration': 'config',
  'documentation': 'docs',
};

const INTENT_CODES = {
  question: 'q',
  create: 'c',
  edit: 'e',
  retrieve: 'r',
  yesno: 'y',
  instruct: 'i',
};

/** Estimate token count (~words × 1.35) */
function estimateTokens(text) {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.trim().split(/\s+/).length * 1.35));
}

/** Remove filler phrases */
function stripFillers(text) {
  let out = text;
  for (const pattern of FILLER_PATTERNS) out = out.replace(pattern, ' ');
  return out.replace(/\s{2,}/g, ' ').trim();
}

/** Clean punctuation while preserving literal values */
function normalize(text, options = {}) {
  const { expandContractions = false } = options;
  let out = text;
  if (expandContractions) {
    for (const [pattern, replacement] of CONTRACTIONS) out = out.replace(pattern, replacement);
  }
  return out
    .replace(/\s*([,:;])\s*/g, '$1 ')
    .replace(/\s*\(\s*/g, ' (')
    .replace(/\s*\)\s*/g, ') ')
    .replace(/!+/g, '.')
    .replace(/\?+/g, '?')
    .replace(/\.{2,}/g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Substitute abbreviations */
function applyAbbreviations(text, customAbbreviations = {}) {
  const dict = { ...DEFAULT_ABBREVIATIONS, ...customAbbreviations };
  let out = text;
  const applied = [];
  for (const [full, abbr] of Object.entries(dict)) {
    const re = new RegExp(`\\b${full}\\b`, 'gi');
    if (re.test(out)) { applied.push({ full, abbr }); out = out.replace(re, abbr); }
  }
  return { text: out, applied };
}

/** Infer message intent from leading words */
function inferIntent(text) {
  const tl = text.toLowerCase();
  if (/^(?:what|how|why|when|where|who|which|explain|describe|tell)/.test(tl)) return 'question';
  if (/^(?:create|make|write|build|generate|draft|code|implement)/.test(tl)) return 'create';
  if (/^(?:fix|debug|improve|update|change|edit|modify|refactor)/.test(tl)) return 'edit';
  if (/^(?:list|give|show|find|get|fetch|search)/.test(tl)) return 'retrieve';
  if (/^(?:is|are|can|should|would|does|do|will)\b/.test(tl)) return 'yesno';
  return 'instruct';
}

function formatPayload(intent, message, mode = 'tagged') {
  if (mode === 'raw') return message;
  if (mode === 'json') return JSON.stringify({ intent, msg: message });
  const code = INTENT_CODES[intent] || INTENT_CODES.instruct;
  return `${code}:${message}`;
}

function parsePayload(payload) {
  if (!payload) return { intent: 'instruct', msg: '' };
  if (payload.startsWith('{')) {
    try { return JSON.parse(payload); } catch (_) {}
  }
  const match = /^([a-z]):([\s\S]*)$/i.exec(payload);
  if (!match) return { intent: 'instruct', msg: payload };
  const reverse = Object.entries(INTENT_CODES).find(([, code]) => code === match[1].toLowerCase());
  return { intent: reverse ? reverse[0] : 'instruct', msg: match[2] };
}

module.exports = {
  FILLER_PATTERNS, CONTRACTIONS, DEFAULT_ABBREVIATIONS,
  INTENT_CODES,
  estimateTokens, stripFillers, normalize, applyAbbreviations, inferIntent, formatPayload, parsePayload,
};
