import mongoose from 'mongoose';

/**
 * Modelo neuronal de aprendizaje de intención de compra.
 * Almacena patrones de palabras/frases que se correlacionan
 * con intención de compra real, con pesos ajustables.
 */
const buyIntentPatternSchema = new mongoose.Schema(
  {
    // La frase o palabra clave detectada
    pattern:     { type: String, required: true, unique: true, trim: true, lowercase: true },
    // Peso actual (0.0 - 1.0). Sube cuando el cliente compra, baja si no.
    weight:      { type: Number, default: 0.5, min: 0, max: 1 },
    // Cuántas veces se detectó este patrón
    occurrences: { type: Number, default: 1 },
    // Cuántas veces resultó en una compra real (confirmado por asesor)
    conversions: { type: Number, default: 0 },
    // Categoría: 'price', 'availability', 'purchase', 'urgency', 'comparison'
    category:    { type: String, default: 'general' },
    // ¿El asesor confirmó que era un cliente caliente?
    confirmed:   { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Método para ajustar el peso basado en feedback del asesor
buyIntentPatternSchema.methods.learn = async function (wasHotClient) {
  this.occurrences += 1;
  if (wasHotClient) {
    this.conversions += 1;
    // Incremento hacia 1.0 (aprendizaje positivo)
    this.weight = Math.min(1.0, this.weight + 0.05 * (1 - this.weight));
    this.confirmed = true;
  } else {
    // Decremento suave (el modelo no penaliza demasiado rápido)
    this.weight = Math.max(0.1, this.weight - 0.02 * this.weight);
  }
  return this.save();
};

// Calcula la tasa de conversión
buyIntentPatternSchema.virtual('conversionRate').get(function () {
  return this.occurrences > 0
    ? (this.conversions / this.occurrences).toFixed(2)
    : 0;
});

const BuyIntentPattern = mongoose.model('BuyIntentPattern', buyIntentPatternSchema);

// ─── Patrones iniciales de entrenamiento ───────────────────────────────────
export const seedPatterns = async () => {
  const count = await BuyIntentPattern.countDocuments();
  if (count > 0) return; // ya sembrado

  const initialPatterns = [
    // Precio / costo
    { pattern: 'cuánto cuesta',   weight: 0.8, category: 'price' },
    { pattern: 'cuanto vale',     weight: 0.8, category: 'price' },
    { pattern: 'precio',          weight: 0.7, category: 'price' },
    { pattern: 'costo',           weight: 0.7, category: 'price' },
    { pattern: 'descuento',       weight: 0.75, category: 'price' },
    { pattern: 'oferta',          weight: 0.72, category: 'price' },
    { pattern: 'promoción',       weight: 0.72, category: 'price' },
    { pattern: 'promocion',       weight: 0.72, category: 'price' },
    // Disponibilidad / stock
    { pattern: 'disponible',      weight: 0.75, category: 'availability' },
    { pattern: 'en stock',        weight: 0.8,  category: 'availability' },
    { pattern: 'hay existencia',  weight: 0.78, category: 'availability' },
    { pattern: 'tienen',          weight: 0.55, category: 'availability' },
    // Compra directa
    { pattern: 'quiero comprar',  weight: 0.95, category: 'purchase' },
    { pattern: 'quiero adquirir', weight: 0.93, category: 'purchase' },
    { pattern: 'deseo comprar',   weight: 0.92, category: 'purchase' },
    { pattern: 'cómo compro',     weight: 0.9,  category: 'purchase' },
    { pattern: 'como compro',     weight: 0.9,  category: 'purchase' },
    { pattern: 'me lo llevo',     weight: 0.88, category: 'purchase' },
    { pattern: 'quiero uno',      weight: 0.82, category: 'purchase' },
    { pattern: 'quiero pedirlo',  weight: 0.87, category: 'purchase' },
    { pattern: 'cómo pago',       weight: 0.9,  category: 'purchase' },
    { pattern: 'como pago',       weight: 0.9,  category: 'purchase' },
    { pattern: 'forma de pago',   weight: 0.88, category: 'purchase' },
    { pattern: 'tarjeta',         weight: 0.7,  category: 'purchase' },
    { pattern: 'transferencia',   weight: 0.68, category: 'purchase' },
    // Urgencia
    { pattern: 'hoy mismo',       weight: 0.85, category: 'urgency' },
    { pattern: 'urgente',         weight: 0.8,  category: 'urgency' },
    { pattern: 'lo antes posible',weight: 0.78, category: 'urgency' },
    { pattern: 'ahora',           weight: 0.6,  category: 'urgency' },
    { pattern: 'cuándo llega',    weight: 0.75, category: 'urgency' },
    { pattern: 'cuando llega',    weight: 0.75, category: 'urgency' },
    { pattern: 'tiempo de entrega',weight: 0.73, category: 'urgency' },
    // Comparación / decisión
    { pattern: 'cuál es mejor',   weight: 0.7,  category: 'comparison' },
    { pattern: 'cual es mejor',   weight: 0.7,  category: 'comparison' },
    { pattern: 'diferencia entre',weight: 0.65, category: 'comparison' },
    { pattern: 'recomiendan',     weight: 0.68, category: 'comparison' },
    { pattern: 'garantía',        weight: 0.65, category: 'comparison' },
    { pattern: 'garantia',        weight: 0.65, category: 'comparison' },
  ];

  await BuyIntentPattern.insertMany(initialPatterns);
  console.log(`🧠 ${initialPatterns.length} patrones de intención de compra sembrados`);
};

export default BuyIntentPattern;
