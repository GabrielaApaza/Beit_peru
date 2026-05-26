import mongoose from 'mongoose';

const hotClientSchema = new mongoose.Schema(
  {
    socketId:    { type: String, required: true },
    username:    { type: String, required: true },
    triggerText: { type: String, required: true }, // el mensaje que disparó la alerta
    hotScore:    { type: Number, required: true },  // puntuación total de intención
    patterns:    [{ type: String }],                // patrones detectados
    status:      {
      type: String,
      enum: ['pending', 'transferred', 'closed', 'false_positive'],
      default: 'pending',
    },
    advisorId:   { type: String, default: null },   // socket del asesor asignado
    sessionId:   { type: String, required: true },  // sala de socket para la conversación
    advisorFeedback: { type: Boolean, default: null }, // ¿Era realmente un cliente caliente?
  },
  { timestamps: true }
);

export default mongoose.model('HotClient', hotClientSchema);
