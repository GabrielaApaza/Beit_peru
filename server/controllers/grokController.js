import { askGrok } from '../services/grokService.js';
import Message from '../models/Message.js';

export const chat = async (req, res) => {
  try {
    const { username, text, history } = req.body;

    await Message.create({ username, text, type: 'ai', role: 'user' });

    const reply = await askGrok(history);

    await Message.create({ username: 'Grok', text: reply, type: 'ai', role: 'assistant' });

    res.json({ reply });
  } catch (error) {
    console.error('Grok error:', error.message);
    res.status(500).json({ error: 'Error al contactar con Grok' });
  }
};
