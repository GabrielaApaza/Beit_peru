# Beit Perú Ecommerce + ChatSocketPro — Servidor Integrado

Proyecto unificado que combina el **e-commerce de Beit Perú** (React + MySQL + ElevenLabs) con el sistema de chat inteligente **ChatSocketPro** (Socket.io + Grok AI + MongoDB).

## 🗂️ Estructura

```
BeitPeru-Integrated/
├── server.js                  # Servidor principal unificado
├── package.json
├── .env.example               # Variables de entorno (copia a .env)
├── crear_tablas_produccion.sql # SQL para crear tablas MySQL
│
├── server/                    # Módulos del servidor
│   ├── config/db.js           # Conexión MongoDB (ChatSocket)
│   ├── controllers/           # grokController, chatController
│   ├── models/                # HotClient, Message, BuyIntentPattern (Mongoose)
│   ├── services/              # grokService, intentDetector
│   ├── sockets/chatSocket.js  # Socket.io handlers
│   ├── routes/chatApi.js      # Rutas /api/chat/*
│   └── views/                 # index.ejs (chat), advisor.ejs (panel asesor)
│
├── public/                    # Assets estáticos del chat
│   ├── css/                   # style.css, advisor.css
│   └── js/                    # chat.js, advisor.js
│
├── build/                     # Frontend React de Beit (pre-compilado)
│   ├── index.html
│   └── assets/
│
└── data/                      # Datos JSON locales (fallback)
```

## ⚡ Instalación rápida

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno
cp .env.example .env
# Edita .env con tus credenciales

# 3. Crear tablas MySQL
mysql -u root -p beit_peru < crear_tablas_produccion.sql

# 4. Iniciar
npm start
# o en desarrollo:
npm run dev
```

## 🌐 URLs disponibles

| URL | Descripción |
|-----|-------------|
| `http://localhost:5000/` | E-commerce Beit Perú (React) |
| `http://localhost:5000/chat` | Chat en tiempo real (ChatSocketPro) |
| `http://localhost:5000/advisor` | Panel de asesor con detección de clientes calientes |
| `http://localhost:5000/api/data/projects` | API MySQL — proyectos |
| `http://localhost:5000/api/data/products` | API MySQL — productos |
| `http://localhost:5000/api/get-signed-url` | Signed URL para IA de voz ElevenLabs |
| `http://localhost:5000/api/tts` | Text-to-Speech ElevenLabs |
| `http://localhost:5000/api/chat/grok` | Chat IA (Grok xAI) |
| `http://localhost:5000/api/chat/stats` | Estadísticas del modelo neuronal |
| `http://localhost:5000/api/diagnose` | Diagnóstico BD (solo desarrollo) |

## 🤖 Funcionalidades de IA

### IA de Voz (ElevenLabs)
- El frontend de Beit mantiene el **agente conversacional de voz** de ElevenLabs
- El servidor provee el endpoint `/api/get-signed-url` (migrado de PHP)
- También disponible `/api/tts` para síntesis de voz directa

### Chat Inteligente (ChatSocketPro)
- **Chat en tiempo real** con Socket.io
- **Detección neuronal** de clientes calientes (sin consumir API)
- **Chat IA con Grok** (xAI) para responder preguntas
- **Panel de asesor** con alertas en tiempo real
- **Aprendizaje automático** basado en feedback del asesor

## 🔑 Variables de entorno clave

```env
# MySQL — Beit Perú
DB_HOST=localhost
DB_USER=root
DB_PASS=tu_password
DB_NAME=beit_peru

# MongoDB — ChatSocketPro
MONGODB_URI=mongodb://localhost:27017/chatpro

# ElevenLabs — IA de voz
ELEVEN_LABS_API_KEY=tu_key
ELEVEN_AGENT_ID=tu_agent_id

# Grok xAI — Chat IA
GROK_API_KEY=tu_grok_key

# Panel de asesor
ADVISOR_SECRET=tu_password_seguro
```

## 📋 Migración de PHP → JavaScript

Los siguientes archivos PHP han sido **eliminados** y su funcionalidad integrada en `server.js`:

| PHP original | Equivalente en Node.js |
|---|---|
| `build/api/db.php` | Pool MySQL en `server.js` |
| `build/api/get.php` | `GET /api/data/:entity` |
| `build/api/save.php` | `POST /api/data/:entity` |
| `build/api/get-signed-url.php` | `GET /api/get-signed-url` |
| `build/api/tts.php` | `POST /api/tts` |
| `build/api/diagnose.php` | `GET /api/diagnose` (solo dev) |

Compatibilidad legacy mantenida: las rutas `/api/get.php` y `/api/save.php` siguen funcionando.

## 🛠️ Requisitos

- **Node.js** 18+
- **MySQL** 8+ (para Beit Perú)
- **MongoDB** 6+ (para ChatSocketPro — puede ser Atlas)
- Claves API: ElevenLabs, Grok (xAI)

## 🖥️ Panel Unificado `/panel`

Todas las herramientas en **una sola URL** con navegación por pestañas:

| Pestaña | Descripción |
|---------|-------------|
| 💬 Chat en vivo | Chat grupal + IA Grok en tiempo real |
| 👔 Panel Asesor | Alertas de clientes calientes + chat privado asesor-cliente |
| 🛒 Tienda | E-commerce Beit Perú (iframe embebido) |

**Toast global:** cuando se detecta un cliente caliente, aparece una notificación
en cualquier pestaña que estés viendo. Al hacer clic te lleva directo al Panel Asesor.
