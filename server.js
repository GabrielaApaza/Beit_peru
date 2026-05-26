/**
 * server.js — Servidor integrado: Beit Perú Ecommerce + ChatSocketPro
 * 
 * Combina:
 *  - API MySQL de Beit Perú (proyectos, productos, testimonios, usuarios)
 *  - Proxy ElevenLabs (TTS + Signed URL para IA de voz)
 *  - ChatSocketPro (chat en tiempo real con Socket.io, detección de clientes calientes, IA Grok)
 *  - Panel de Asesor (/advisor)
 *  - Frontend React de Beit (build estático)
 */

import 'dotenv/config';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import mysql from 'mysql2/promise';

// Módulos ChatSocket
import connectDB from './server/config/db.js';
import registerSocketHandlers from './server/sockets/chatSocket.js';
import grokRouter from './server/routes/chatApi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const httpServer = http.createServer(app);

// ── Socket.io ──────────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: { origin: '*' },
});

// ── View Engine (para /chat y /advisor) ───────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'server/views'));

// ── Static ─────────────────────────────────────────────────────────────────
// Archivos estáticos del chat (CSS/JS del ChatSocketPro)
app.use('/chat-assets', express.static(path.join(__dirname, 'public')));

// ── Middleware ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '50mb' }));
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ── MySQL Pool ─────────────────────────────────────────────────────────────
const pool = mysql.createPool({
  host:     process.env.DB_HOST     || 'localhost',
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASS     || '',
  database: process.env.DB_NAME     || 'beit_peru',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// ══════════════════════════════════════════════════════════════════════════
//  RUTAS CHAT (ChatSocketPro)
// ══════════════════════════════════════════════════════════════════════════

// Panel unificado — chat + asesor + tienda en una sola página con tabs
app.get('/panel', async (req, res) => {
  try {
    const Message = (await import('./server/models/Message.js')).default;
    const messages = await Message.find({ type: 'chat' })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.render('panel', { messages: messages.reverse() });
  } catch {
    res.render('panel', { messages: [] });
  }
});

// Página standalone del chat (compatibilidad)
app.get('/chat', async (req, res) => {
  try {
    const Message = (await import('./server/models/Message.js')).default;
    const messages = await Message.find({ type: 'chat' })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.render('index', { messages: messages.reverse() });
  } catch {
    res.render('index', { messages: [] });
  }
});

// Panel de asesor standalone (compatibilidad)
app.get('/advisor', (req, res) => {
  res.render('advisor');
});

// API del chat (Grok AI, mensajes, patrones, hot clients)
app.use('/api/chat', grokRouter);

// ══════════════════════════════════════════════════════════════════════════
//  RUTAS API BEIT PERÚ (MySQL)
// ══════════════════════════════════════════════════════════════════════════

const TABLE_MAP = {
  projects:     'projects',
  products:     'products',
  testimonials: 'testimonials',
  users:        'users',
  profile:      'profile',
};

const JSON_FIELDS = ['results', 'socialLinks', 'marketingData', 'cloudData'];

function processRow(row) {
  const item = { ...row };
  JSON_FIELDS.forEach(key => {
    if (item[key] && typeof item[key] === 'string') {
      try { item[key] = JSON.parse(item[key]); } catch (e) { item[key] = []; }
    }
  });
  if ('price'    in item) item.price    = parseFloat(item.price)   || 0;
  if ('stock'    in item) item.stock    = parseInt(item.stock)     || 0;
  if ('rating'   in item) item.rating   = parseInt(item.rating)    || 5;
  if ('hasModal' in item) item.hasModal = Boolean(parseInt(item.hasModal));
  if ('approved' in item) item.approved = Boolean(parseInt(item.approved));
  return item;
}

// GET /api/data/:entity
app.get('/api/data/:entity', async (req, res) => {
  const { entity } = req.params;

  if (entity.startsWith('profile_')) {
    try {
      const file = path.join(__dirname, 'data', `${entity}.json`);
      if (fs.existsSync(file)) return res.json(JSON.parse(fs.readFileSync(file, 'utf-8')));
      return res.json(null);
    } catch (err) { return res.status(500).json({ error: err.message }); }
  }

  const table = TABLE_MAP[entity];
  if (!table) return res.status(403).json({ error: 'Entidad no permitida' });

  try {
    const [rows] = await pool.query(`SELECT * FROM \`${table}\` ORDER BY id DESC`);
    const processed = rows.map(processRow);
    if (entity === 'profile' && processed.length > 0) return res.json(processed[0]);
    res.json(processed);
  } catch (err) {
    console.error(`[MySQL] Error leyendo ${entity}:`, err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/data/:entity
app.post('/api/data/:entity', async (req, res) => {
  const { entity } = req.params;
  const data = req.body;

  if (entity.startsWith('profile_')) {
    try {
      const safe = entity.replace(/[^a-zA-Z0-9@._-]/g, '');
      fs.writeFileSync(path.join(__dirname, 'data', `${safe}.json`), JSON.stringify(data, null, 2));
      return res.json({ success: true });
    } catch (err) { return res.status(500).json({ error: err.message }); }
  }

  const table = TABLE_MAP[entity];
  if (!table) return res.status(403).json({ error: 'Entidad no permitida' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(`DELETE FROM \`${table}\``);

    if (Array.isArray(data)) {
      for (const item of data) {
        await insertRow(conn, table, item);
      }
    }

    await conn.commit();
    res.json({ success: true, message: `${entity} guardado correctamente` });
  } catch (err) {
    await conn.rollback();
    console.error(`[MySQL] Error guardando ${entity}:`, err.message);
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// Compatibilidad con rutas PHP legacy
app.get('/api/get.php',  (req, res) => { req.params.entity = req.query.entity; return getEntity(req, res); });
app.post('/api/save.php', (req, res) => { req.params.entity = req.query.entity; return saveEntity(req, res); });

async function getEntity(req, res) {
  const entity = req.params.entity || req.query.entity;
  const table = TABLE_MAP[entity];
  if (!table) return res.status(403).json({ error: 'Entidad no permitida' });
  try {
    const [rows] = await pool.query(`SELECT * FROM \`${table}\` ORDER BY id DESC`);
    const processed = rows.map(processRow);
    if (entity === 'profile' && processed.length > 0) return res.json(processed[0]);
    res.json(processed);
  } catch (err) { res.status(500).json({ error: err.message }); }
}

async function saveEntity(req, res) {
  const entity = req.params.entity || req.query.entity;
  const table = TABLE_MAP[entity];
  if (!table) return res.status(403).json({ error: 'Entidad no permitida' });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(`DELETE FROM \`${table}\``);
    if (Array.isArray(req.body)) {
      for (const item of req.body) await insertRow(conn, table, item);
    }
    await conn.commit();
    res.json({ success: true, message: 'Guardado en MySQL' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally { conn.release(); }
}

async function insertRow(conn, table, item) {
  if (table === 'projects') {
    await conn.execute(
      `INSERT INTO projects (id,title,category,client,description,imageUrl,websiteUrl,status,date,results,socialLinks,marketingData,cloudData,iconStr,color,hasModal)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        String(item.id || Date.now()),
        String(item.title || '').substring(0, 255),
        String(item.category || '').substring(0, 100),
        String(item.client || '').substring(0, 255),
        String(item.description || ''),
        String(item.imageUrl || ''),
        String(item.websiteUrl || ''),
        String(item.status || 'Activo').substring(0, 50),
        item.date || null,
        JSON.stringify(item.results || []),
        JSON.stringify(item.socialLinks || []),
        JSON.stringify(item.marketingData || {}),
        JSON.stringify(item.cloudData || {}),
        String(item.iconStr || ''),
        String(item.color || ''),
        item.hasModal ? 1 : 0,
      ]
    );
  } else if (table === 'products') {
    await conn.execute(
      `INSERT INTO products (id,name,price,category,imageUrl,description,stock,status,target_audience) VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        String(item.id || Date.now()),
        String(item.name || ''),
        parseFloat(item.price) || 0,
        String(item.category || ''),
        String(item.imageUrl || ''),
        String(item.description || ''),
        parseInt(item.stock) || 0,
        String(item.status || 'Activo'),
        String(item.target_audience || 'individual'),
      ]
    );
  } else if (table === 'testimonials') {
    await conn.execute(
      `INSERT INTO testimonials (id,name,role,text,rating,imageUrl,approved,date) VALUES (?,?,?,?,?,?,?,?)`,
      [
        String(item.id || Date.now()),
        String(item.name || ''),
        String(item.role || ''),
        String(item.text || ''),
        parseInt(item.rating) || 5,
        String(item.imageUrl || ''),
        item.approved ? 1 : 0,
        item.date || null,
      ]
    );
  } else if (table === 'users') {
    await conn.execute(
      `INSERT INTO users (id,email,password,name,role,avatar,status) VALUES (?,?,?,?,?,?,?)`,
      [
        String(item.id || item.email || Date.now()),
        String(item.email || ''),
        String(item.password || ''),
        String(item.name || ''),
        String(item.role || 'user'),
        String(item.avatar || ''),
        String(item.status || 'Activo'),
      ]
    );
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  PROXY ELEVENLABS (reemplaza los PHP)
// ══════════════════════════════════════════════════════════════════════════

const ELEVEN_API_KEY = process.env.ELEVEN_LABS_API_KEY || 'sk_c6ca19dff3204ff6397f50681e49ccda86985678969a03ee';
const ELEVEN_AGENT_ID = process.env.ELEVEN_AGENT_ID || 'agent_7101kqstdwvrfkrt3ktbf6vmftvd';

// Signed URL para Conversational AI de ElevenLabs (IA de voz de Beit)
app.get(['/api/get-signed-url', '/api/get-signed-url.php'], async (req, res) => {
  try {
    console.log(`[ElevenLabs] Solicitando Signed URL para agente: ${ELEVEN_AGENT_ID}`);
    const response = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/get_signed_url?agent_id=${ELEVEN_AGENT_ID}`,
      { headers: { 'xi-api-key': ELEVEN_API_KEY } }
    );
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json(data);
    res.json(data);
  } catch (err) {
    console.error('[ElevenLabs] Signed URL error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// TTS — Text to Speech (conversión texto → audio MP3)
app.post(['/api/tts', '/api/tts.php'], async (req, res) => {
  const { text, voiceId = 'EXAVITQu4vr4xnSDxMaL' } = req.body;
  if (!text) return res.status(400).json({ error: 'No text provided' });

  try {
    console.log(`[ElevenLabs] TTS: "${text.substring(0, 40)}..."`);
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'xi-api-key': ELEVEN_API_KEY,
        'Content-Type': 'application/json',
        'Accept': 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    });

    if (!response.ok) {
      const err = await response.json();
      return res.status(response.status).json(err);
    }

    const buffer = await response.arrayBuffer();
    res.set('Content-Type', 'audio/mpeg');
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error('[ElevenLabs] TTS error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Diagnóstico básico de BD (reemplaza diagnose.php) — solo en desarrollo
app.get('/api/diagnose', async (req, res) => {
  if (process.env.NODE_ENV === 'production') return res.status(403).json({ error: 'Forbidden' });
  try {
    const [tables] = await pool.query('SHOW TABLES');
    const [projects] = await pool.query('SELECT COUNT(*) as total FROM projects');
    res.json({
      status: 'ok',
      database: process.env.DB_NAME,
      tables: tables.map(t => Object.values(t)[0]),
      projectCount: projects[0].total,
    });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// ══════════════════════════════════════════════════════════════════════════
//  FRONTEND ESTÁTICO (React de Beit)
// ══════════════════════════════════════════════════════════════════════════

const BUILD_DIR = path.join(__dirname, 'build');
if (fs.existsSync(BUILD_DIR)) {
  app.use(express.static(BUILD_DIR));
  app.get(/^(?!\/api|\/chat|\/advisor).*$/, (req, res) => {
    res.sendFile(path.join(BUILD_DIR, 'index.html'));
  });
}

// ══════════════════════════════════════════════════════════════════════════
//  SOCKET.IO — ChatSocketPro
// ══════════════════════════════════════════════════════════════════════════

registerSocketHandlers(io);

// ══════════════════════════════════════════════════════════════════════════
//  ARRANQUE
// ══════════════════════════════════════════════════════════════════════════

const PORT = process.env.PORT || 5000;

async function start() {
  try {
    // Conectar MongoDB (para ChatSocket)
    await connectDB();

    httpServer.listen(PORT, () => {
      console.log('\n╔══════════════════════════════════════════════╗');
      console.log(`║  🚀  Beit Perú + ChatSocketPro             ║`);
      console.log(`║  🌐  http://localhost:${PORT}                  ║`);
      console.log(`║  💬  http://localhost:${PORT}/chat              ║`);
      console.log(`║  👔  http://localhost:${PORT}/advisor           ║`);
      console.log(`║  🗄️   MySQL: ${process.env.DB_NAME || 'beit_peru'}                    ║`);
      console.log('╚══════════════════════════════════════════════╝\n');
    });
  } catch (err) {
    console.error('Error al iniciar servidor:', err);
    process.exit(1);
  }
}

start();
