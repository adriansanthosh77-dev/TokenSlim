/**
 * cache.js
 * Semantic cache — stores AI responses and returns cached replies
 * when a new query is similar enough to a stored one.
 *
 * Uses Jaccard similarity on meaningful keywords + a substring bonus.
 * Threshold default: 0.40 (tune up for stricter, down for looser matching).
 */

// Common words that carry no signal for similarity matching
const NOISE = new Set([
  'the','a','an','is','are','was','were','be','been','do','does','did',
  'will','would','could','should','may','might','can','to','of','in',
  'for','on','with','at','by','from','so','but','or','and','if','not',
  'it','he','she','they','we','i','you','me','my','your','his','her',
  'its','our','their','this','that','these','those','what','how','why',
  'when','where','who','which',
]);

function extractLiterals(text) {
  const source = String(text || '');
  const hex = source.match(/#[0-9a-f]{3,8}\b/gi) || [];
  const quoted = [...source.matchAll(/"([^"]+)"|'([^']+)'/g)]
    .map(match => (match[1] || match[2] || '').trim().toLowerCase())
    .filter(Boolean);
  const numbers = source.match(/\b\d+(?:\.\d+)?\b/g) || [];
  return {
    hex: new Set(hex.map(value => value.toLowerCase())),
    quoted: new Set(quoted),
    numbers: new Set(numbers),
  };
}

function getKeywords(text) {
  return new Set(
    text.toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 2 && !NOISE.has(w))
  );
}

function literalConflictScore(a, b) {
  const la = extractLiterals(a);
  const lb = extractLiterals(b);
  for (const key of ['hex', 'quoted', 'numbers']) {
    if (la[key].size && lb[key].size) {
      const overlap = [...la[key]].some(value => lb[key].has(value));
      if (!overlap) return 0;
    }
  }
  return 1;
}

function similarity(a, b, options = {}) {
  const ka = getKeywords(a);
  const kb = getKeywords(b);
  if (!ka.size || !kb.size) return 0;
  if (literalConflictScore(a, b) === 0) return 0;
  const inter = [...ka].filter(w => kb.has(w)).length;
  const union = new Set([...ka, ...kb]).size;
  const jaccard = inter / union;
  const overlapFloor = options.minSharedKeywords ?? 1;
  if (inter < overlapFloor) return 0;
  // Substring bonus: if one query is contained in the other, boost score
  const al = a.toLowerCase();
  const bl = b.toLowerCase();
  const subBonus = (al.includes(bl) || bl.includes(al)) ? 0.25 : 0;
  return Math.min(1, jaccard + subBonus);
}

class SemanticCache {
  /**
   * @param {object} options
   * @param {number} [options.threshold=0.40]    minimum similarity to count as a hit
   * @param {number} [options.maxEntries=500]    LRU eviction after this many entries
   * @param {number|null} [options.ttlMs=null]   optional TTL in milliseconds
   */
  constructor(options = {}) {
    this.threshold  = options.threshold  ?? 0.40;
    this.maxEntries = options.maxEntries ?? 500;
    this.ttlMs      = options.ttlMs      ?? null;
    this.minSharedKeywords = options.minSharedKeywords ?? 1;
    this.requireIntentMatch = options.requireIntentMatch ?? true;
    this.entries    = [];
    this.hits       = 0;
    this.misses     = 0;
  }

  /**
   * Look up a query. Returns hit object or null.
   * @returns {{ reply, similarity, originalQuery } | null}
   */
  get(query, options = {}) {
    this._evictExpired();
    if (this.entries.length === 0) { this.misses++; return null; }

    const queryIntent = options.intent || null;
    let best = null, bestSim = 0;
    for (const entry of this.entries) {
      if (this.requireIntentMatch && queryIntent && entry.intent && queryIntent !== entry.intent) continue;
      const sim = similarity(query, entry.query, { minSharedKeywords: this.minSharedKeywords });
      if (sim > bestSim) { bestSim = sim; best = entry; }
    }

    if (bestSim >= this.threshold) {
      this.hits++;
      best.hitCount  = (best.hitCount || 0) + 1;
      best.lastHit   = Date.now();
      return { reply: best.reply, similarity: bestSim, originalQuery: best.query, intent: best.intent || null };
    }
    this.misses++;
    return null;
  }

  /** Store a query + reply. */
  set(query, reply, options = {}) {
    const idx = this.entries.findIndex(e => e.query === query);
    if (idx !== -1) this.entries.splice(idx, 1);
    if (this.entries.length >= this.maxEntries) this.entries.shift();
    this.entries.push({ query, reply, intent: options.intent || null, storedAt: Date.now(), hitCount: 0 });
  }

  _evictExpired() {
    if (!this.ttlMs) return;
    const now = Date.now();
    this.entries = this.entries.filter(e => now - e.storedAt < this.ttlMs);
  }

  stats() {
    const total = this.hits + this.misses;
    return {
      entries:  this.entries.length,
      hits:     this.hits,
      misses:   this.misses,
      hitRate:  total > 0 ? `${Math.round((this.hits / total) * 100)}%` : '0%',
    };
  }

  clear() { this.entries = []; this.hits = 0; this.misses = 0; }
}

module.exports = { SemanticCache, similarity, getKeywords };
