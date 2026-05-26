import BuyIntentPattern from '../models/BuyIntentPattern.js';

/**
 * Servicio de detección neuronal de intención de compra.
 * Analiza el texto de un mensaje y devuelve una puntuación de "calor".
 * NO usa la API de Grok/IA para ahorrar costos.
 * Aprende de los feedbacks del asesor.
 */

// Umbral a partir del cual se considera "cliente caliente"
export const HOT_CLIENT_THRESHOLD = 0.6;

// Cache de patrones para no golpear DB en cada mensaje
let patternCache = null;
let cacheExpiry  = 0;
const CACHE_TTL  = 60_000; // 1 minuto

const getPatterns = async () => {
  const now = Date.now();
  if (patternCache && now < cacheExpiry) return patternCache;
  patternCache = await BuyIntentPattern.find({}).lean();
  cacheExpiry  = now + CACHE_TTL;
  return patternCache;
};

export const invalidateCache = () => {
  patternCache = null;
  cacheExpiry  = 0;
};

/**
 * Analiza el texto y devuelve:
 * {
 *   score: 0.0 – 1.0,
 *   isHot: boolean,
 *   matchedPatterns: string[],
 *   categories: string[]
 * }
 */
export const analyzeIntent = async (text) => {
  if (!text || text.trim().length < 3) {
    return { score: 0, isHot: false, matchedPatterns: [], categories: [] };
  }

  const normalized = text.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // quita tildes para comparación
    .replace(/[^\w\s]/g, ' ');       // reemplaza puntuación con espacio

  const patterns = await getPatterns();
  const matched  = [];
  const categories = new Set();

  let totalWeight = 0;
  let maxWeight   = 0;

  for (const p of patterns) {
    const normalizedPattern = p.pattern
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (normalized.includes(normalizedPattern)) {
      matched.push(p.pattern);
      categories.add(p.category);
      totalWeight += p.weight;
      maxWeight    = Math.max(maxWeight, p.weight);
    }
  }

  if (matched.length === 0) {
    return { score: 0, isHot: false, matchedPatterns: [], categories: [] };
  }

  // Fórmula: combina el peso máximo con un bonus por múltiples patrones
  // Múltiples señales = mayor certeza
  const multiBonus = Math.min(0.2, (matched.length - 1) * 0.05);
  const score      = Math.min(1.0, maxWeight + multiBonus);

  return {
    score,
    isHot: score >= HOT_CLIENT_THRESHOLD,
    matchedPatterns: matched,
    categories: [...categories],
  };
};

/**
 * Actualiza el aprendizaje del modelo con el feedback del asesor.
 * wasHotClient: true si el cliente realmente compró / era serio.
 */
export const learnFromFeedback = async (patterns, wasHotClient) => {
  invalidateCache();
  for (const patternText of patterns) {
    const doc = await BuyIntentPattern.findOne({ pattern: patternText.toLowerCase() });
    if (doc) {
      await doc.learn(wasHotClient);
    }
  }
};

/**
 * Agrega un nuevo patrón aprendido dinámicamente.
 */
export const addPattern = async (pattern, category = 'general', initialWeight = 0.5) => {
  invalidateCache();
  await BuyIntentPattern.updateOne(
    { pattern: pattern.toLowerCase() },
    { $setOnInsert: { pattern: pattern.toLowerCase(), weight: initialWeight, category } },
    { upsert: true }
  );
};
