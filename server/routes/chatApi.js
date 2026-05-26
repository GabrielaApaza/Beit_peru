import { Router } from 'express';
import { chat } from '../controllers/grokController.js';
import { getMessages } from '../controllers/chatController.js';
import BuyIntentPattern from '../models/BuyIntentPattern.js';
import HotClient from '../models/HotClient.js';
import { addPattern } from '../services/intentDetector.js';

const router = Router();

// Chat con IA (Grok)
router.post('/grok', chat);

// Historial de mensajes
router.get('/messages', getMessages);

// ── Panel neural ────────────────────────────────────────────────────────────

// Obtener todos los patrones aprendidos
router.get('/patterns', async (req, res) => {
  try {
    const patterns = await BuyIntentPattern.find({})
      .sort({ weight: -1 })
      .lean();
    res.json(patterns);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Agregar nuevo patrón manualmente
router.post('/patterns', async (req, res) => {
  try {
    const { pattern, category, weight } = req.body;
    await addPattern(pattern, category, weight);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Historial de clientes calientes
router.get('/hot-clients', async (req, res) => {
  try {
    const clients = await HotClient.find({})
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json(clients);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Estadísticas del modelo neuronal
router.get('/stats', async (req, res) => {
  try {
    const [total, confirmed, falsePositives, pending] = await Promise.all([
      HotClient.countDocuments(),
      HotClient.countDocuments({ advisorFeedback: true }),
      HotClient.countDocuments({ advisorFeedback: false }),
      HotClient.countDocuments({ status: 'pending' }),
    ]);
    const patterns = await BuyIntentPattern.countDocuments();
    res.json({ total, confirmed, falsePositives, pending, patterns });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
