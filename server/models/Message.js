import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    username:    { type: String, required: true, trim: true },
    text:        { type: String, required: true, trim: true },
    type:        { type: String, enum: ['chat', 'ai', 'advisor'], default: 'chat' },
    role:        { type: String, enum: ['user', 'assistant'], default: 'user' },
    sessionId:   { type: String, default: null }, // para sesiones con asesor
    hotScore:    { type: Number, default: 0 },    // puntuación de "calor" detectada
  },
  { timestamps: true }
);

export default mongoose.model('Message', messageSchema);
