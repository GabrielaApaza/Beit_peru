import { v4 as uuidv4 } from 'uuid';
import Message from '../models/Message.js';
import HotClient from '../models/HotClient.js';
import { analyzeIntent, learnFromFeedback } from '../services/intentDetector.js';
import { seedPatterns } from '../models/BuyIntentPattern.js';

// Mapa de asesores conectados: socketId → { name, available }
const advisors = new Map();

// Mapa de sesiones activas asesor-cliente: sessionId → { clientSocket, advisorSocket }
const activeSessions = new Map();

// Mapa de clientes en espera: socketId → HotClient doc
const pendingClients = new Map();

const registerSocketHandlers = async (io) => {
  // Sembrar patrones iniciales de aprendizaje
  await seedPatterns();

  io.on('connection', (socket) => {
    console.log(`🔗 Conectado: ${socket.id}`);

    // ── CHAT GRUPAL ────────────────────────────────────────────────────────

    socket.on('chat:message', async ({ username, text }) => {
      try {
        // 1. Guardar mensaje en DB
        const message = await Message.create({ username, text, type: 'chat', role: 'user' });

        // 2. Analizar intención de compra (sin gastar API)
        const intent = await analyzeIntent(text);
        message.hotScore = intent.score;
        await message.save();

        // 3. Emitir mensaje al chat grupal
        io.emit('chat:message', {
          _id:       message._id,
          username:  message.username,
          text:      message.text,
          createdAt: message.createdAt,
        });

        // 4. Si es cliente caliente → alertar asesores y preparar transferencia
        if (intent.isHot) {
          const sessionId = `session_${uuidv4()}`;

          // Guardar registro de cliente caliente
          const hotClientDoc = await HotClient.create({
            socketId:    socket.id,
            username,
            triggerText: text,
            hotScore:    intent.score,
            patterns:    intent.matchedPatterns,
            sessionId,
          });

          pendingClients.set(socket.id, hotClientDoc);

          // Notificar a TODOS los asesores conectados
          const alertPayload = {
            type:       'HOT_CLIENT',
            hotClientId: hotClientDoc._id.toString(),
            socketId:   socket.id,
            username,
            triggerText: text,
            hotScore:   Math.round(intent.score * 100),
            patterns:   intent.matchedPatterns,
            categories: intent.matchedPatterns,
            sessionId,
            timestamp:  new Date(),
          };

          // Emitir a sala de asesores
          io.to('advisors').emit('hot:client', alertPayload);

          console.log(`🔥 Cliente caliente detectado: ${username} (score: ${intent.score.toFixed(2)})`);
          console.log(`   Patrones: ${intent.matchedPatterns.join(', ')}`);
        }
      } catch (err) {
        console.error('Error en chat:message:', err);
      }
    });

    // ── PANEL DE ASESOR ────────────────────────────────────────────────────

    // El asesor se identifica y se une a la sala de alertas
    socket.on('advisor:login', ({ name, secret }) => {
      if (secret !== (process.env.ADVISOR_SECRET || 'advisor123')) {
        socket.emit('advisor:error', { message: 'Contraseña incorrecta' });
        return;
      }
      socket.join('advisors');
      advisors.set(socket.id, { name, available: true });
      socket.emit('advisor:ready', { name, socketId: socket.id });
      console.log(`👔 Asesor conectado: ${name} (${socket.id})`);

      // Enviar al asesor los clientes calientes pendientes
      HotClient.find({ status: 'pending' }).then((pending) => {
        socket.emit('hot:pending', pending);
      });
    });

    // El asesor acepta atender a un cliente caliente
    socket.on('advisor:accept', async ({ hotClientId, sessionId }) => {
      try {
        const hotClient = await HotClient.findById(hotClientId);
        if (!hotClient) return;

        hotClient.status    = 'transferred';
        hotClient.advisorId = socket.id;
        await hotClient.save();

        const advisor = advisors.get(socket.id);

        // Crear sala privada y unir al asesor
        socket.join(sessionId);
        activeSessions.set(sessionId, {
          clientSocketId: hotClient.socketId,
          advisorSocketId: socket.id,
        });

        // Notificar al cliente que fue transferido
        io.to(hotClient.socketId).emit('chat:transferred', {
          sessionId,
          advisorName: advisor?.name || 'Asesor',
          message: `¡Hola! Soy ${advisor?.name || 'tu asesor personal'}. Estoy aquí para ayudarte. ¿En qué puedo asistirte?`,
        });

        // Unir al cliente a la sala privada
        const clientSocket = io.sockets.sockets.get(hotClient.socketId);
        if (clientSocket) {
          clientSocket.join(sessionId);
        }

        // Confirmar al asesor
        socket.emit('advisor:session_started', {
          sessionId,
          username:    hotClient.username,
          triggerText: hotClient.triggerText,
          hotScore:    hotClient.hotScore,
        });

        pendingClients.delete(hotClient.socketId);
        console.log(`✅ Asesor ${advisor?.name} tomó al cliente ${hotClient.username}`);
      } catch (err) {
        console.error('Error en advisor:accept:', err);
      }
    });

    // El asesor marca si el cliente era realmente un cliente caliente
    // (feedback para aprendizaje del modelo neuronal)
    socket.on('advisor:feedback', async ({ hotClientId, wasHotClient }) => {
      try {
        const hotClient = await HotClient.findById(hotClientId);
        if (!hotClient) return;

        hotClient.advisorFeedback = wasHotClient;
        hotClient.status = wasHotClient ? 'closed' : 'false_positive';
        await hotClient.save();

        // El modelo neuronal aprende del feedback
        await learnFromFeedback(hotClient.patterns, wasHotClient);

        socket.emit('advisor:feedback_received', { hotClientId, learned: true });
        console.log(`🧠 Modelo aprendió: patrón ${wasHotClient ? 'POSITIVO' : 'NEGATIVO'}`);
      } catch (err) {
        console.error('Error en advisor:feedback:', err);
      }
    });

    // ── MENSAJES EN SESIÓN PRIVADA (asesor ↔ cliente) ─────────────────────

    socket.on('session:message', async ({ sessionId, username, text, role }) => {
      try {
        await Message.create({ username, text, type: 'advisor', role, sessionId });
        // Emitir solo a los participantes de esa sesión
        io.to(sessionId).emit('session:message', {
          sessionId, username, text, role,
          createdAt: new Date(),
        });
      } catch (err) {
        console.error('Error en session:message:', err);
      }
    });

    // ── CHAT CON IA (Grok) ─────────────────────────────────────────────────
    // (Se maneja vía HTTP en /api/grok para streams, pero el socket
    //  puede señalar que el bot está "escribiendo")
    socket.on('ai:typing', () => {
      socket.broadcast.emit('ai:typing', { socketId: socket.id });
    });

    // ── DESCONEXIÓN ────────────────────────────────────────────────────────

    socket.on('disconnect', () => {
      advisors.delete(socket.id);
      pendingClients.delete(socket.id);
      console.log(`🔌 Desconectado: ${socket.id}`);
    });
  });
};

export default registerSocketHandlers;
