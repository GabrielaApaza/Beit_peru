const socket = io();

// Estado
let mode       = 'chat';
let aiHistory  = [];
let myUsername = localStorage.getItem('chatUsername') || '';
let currentSessionId = null;
let advisorName = null;

// DOM
const messagesDiv   = document.getElementById('messages');
const usernameInput = document.getElementById('username');
const messageInput  = document.getElementById('message');
const form          = document.getElementById('chat-form');
const typingDiv     = document.getElementById('ai-typing');
const chatNameEl    = document.getElementById('chat-name');
const chatSubEl     = document.getElementById('chat-sub');
const chatAvatarEl  = document.getElementById('chat-avatar');
const sidebarItems  = document.querySelectorAll('.sidebar__item');
const sidebarEl     = document.querySelector('.sidebar');
const toggleBtn     = document.getElementById('toggle-sidebar');
const transferBanner = document.getElementById('transfer-banner');
const transferOverlay = document.getElementById('transfer-overlay');
const acceptTransferBtn = document.getElementById('accept-transfer');
const transferMsgEl = document.getElementById('transfer-message');
const transferNameEl = document.getElementById('transfer-name');

// Pre-llenar nombre
if (myUsername) usernameInput.value = myUsername;

usernameInput.addEventListener('blur', () => {
  const val = usernameInput.value.trim();
  if (val && val !== myUsername) {
    myUsername = val;
    localStorage.setItem('chatUsername', val);
  }
});

// ── Helpers ────────────────────────────────────────────────────────────────

const formatTime = (date) =>
  new Date(date).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

const appendMessage = (username, text, date = new Date(), type = 'normal') => {
  const isMe      = myUsername && username === myUsername;
  const isGrok    = username === 'Grok' || username === 'Sistema';
  const isAdvisor = type === 'advisor';

  const wrapper = document.createElement('div');
  wrapper.classList.add('bubble-wrapper', isMe ? 'bubble-wrapper--right' : 'bubble-wrapper--left');

  const bubble = document.createElement('div');
  bubble.classList.add('bubble', isMe ? 'bubble--right' : 'bubble--left');
  if (isGrok)    bubble.classList.add('bubble--ai');
  if (isAdvisor) bubble.classList.add('bubble--advisor');

  if (!isMe) {
    const nameEl = document.createElement('span');
    nameEl.classList.add('bubble__name');
    nameEl.textContent = username;
    bubble.appendChild(nameEl);
  }

  const textEl = document.createElement('p');
  textEl.classList.add('bubble__text');
  textEl.textContent = text;
  bubble.appendChild(textEl);

  const timeEl = document.createElement('span');
  timeEl.classList.add('bubble__time');
  timeEl.textContent = formatTime(date);
  bubble.appendChild(timeEl);

  wrapper.appendChild(bubble);
  messagesDiv.appendChild(wrapper);
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
};

// ── Mensajes iniciales ─────────────────────────────────────────────────────

const chatMessages = [];
window.INITIAL_MESSAGES.forEach((msg) => {
  chatMessages.push(msg);
  appendMessage(msg.username, msg.text, msg.createdAt);
});

// ── Navegación sidebar ──────────────────────────────────────────────────────

sidebarItems.forEach((item) => {
  item.addEventListener('click', () => {
    if (item.dataset.mode === mode) return;

    sidebarItems.forEach((i) => i.classList.remove('active'));
    item.classList.add('active');
    mode = item.dataset.mode;

    chatNameEl.textContent   = item.dataset.name;
    chatSubEl.textContent    = item.dataset.sub;
    chatAvatarEl.textContent = item.dataset.avatar;
    chatAvatarEl.className   = `avatar ${item.dataset.avatarClass}`;

    messagesDiv.innerHTML   = '';
    typingDiv.style.display = 'none';

    if (mode === 'chat') {
      aiHistory = [];
      chatMessages.forEach((msg) => appendMessage(msg.username, msg.text, msg.createdAt));
    } else {
      const greeting = '¡Hola! Soy tu asistente de IA. ¿En qué te puedo ayudar hoy?';
      aiHistory = [{ role: 'assistant', content: greeting }];
      appendMessage('Grok', greeting, new Date());
    }
  });
});

// ── Toggle sidebar ─────────────────────────────────────────────────────────

if (toggleBtn && sidebarEl) {
  toggleBtn.addEventListener('click', () => {
    const collapsed = !sidebarEl.classList.contains('sidebar--collapsed');
    sidebarEl.classList.toggle('sidebar--collapsed', collapsed);
    toggleBtn.textContent = collapsed ? '›' : '‹';
  });
}

// ── Envío de mensajes ──────────────────────────────────────────────────────

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  if (!myUsername) {
    usernameInput.focus();
    usernameInput.style.outline = '2px solid #ff4d4d';
    setTimeout(() => (usernameInput.style.outline = ''), 2000);
    return;
  }

  messageInput.value = '';

  // Modo sesión con asesor
  if (currentSessionId) {
    appendMessage(myUsername, text);
    socket.emit('session:message', {
      sessionId: currentSessionId,
      username:  myUsername,
      text,
      role: 'user',
    });
    return;
  }

  // Chat grupal
  if (mode === 'chat') {
    socket.emit('chat:message', { username: myUsername, text });
    return;
  }

  // Modo IA (Grok)
  appendMessage(myUsername, text, new Date());
  aiHistory.push({ role: 'user', content: text });
  typingDiv.style.display = 'flex';
  messagesDiv.scrollTop = messagesDiv.scrollHeight;

  try {
    const res  = await fetch('/api/chat/grok', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ username: myUsername, text, history: aiHistory }),
    });
    const data = await res.json();
    typingDiv.style.display = 'none';

    if (data.error) {
      appendMessage('Sistema', data.error, new Date());
      return;
    }

    appendMessage('Grok', data.reply, new Date());
    aiHistory.push({ role: 'assistant', content: data.reply });
  } catch {
    typingDiv.style.display = 'none';
    appendMessage('Sistema', 'No se pudo conectar con el asistente.', new Date());
  }
});

// ── Socket: mensajes en tiempo real ───────────────────────────────────────

socket.on('chat:message', ({ username, text, createdAt }) => {
  const msg = { username, text, createdAt };
  chatMessages.push(msg);
  if (mode === 'chat' && !currentSessionId) {
    appendMessage(username, text, createdAt);
  }
});

// ── Transferencia a asesor ─────────────────────────────────────────────────

let pendingTransfer = null;

socket.on('chat:transferred', ({ sessionId, advisorName: aName, message }) => {
  pendingTransfer = { sessionId, advisorName: aName, welcomeMessage: message };
  advisorName = aName;

  // Mostrar overlay de transferencia
  transferOverlay.style.display = 'flex';
  transferMsgEl.textContent = message;
});

acceptTransferBtn.addEventListener('click', () => {
  if (!pendingTransfer) return;

  currentSessionId = pendingTransfer.sessionId;

  // Ocultar overlay
  transferOverlay.style.display = 'none';

  // Limpiar y mostrar banner
  messagesDiv.innerHTML = '';
  transferBanner.style.display = 'flex';
  document.getElementById('transfer-name').textContent = pendingTransfer.advisorName;

  // Mostrar mensaje de bienvenida del asesor
  appendMessage(pendingTransfer.advisorName, pendingTransfer.welcomeMessage, new Date(), 'advisor');

  chatNameEl.textContent = `💬 ${pendingTransfer.advisorName}`;
  chatSubEl.textContent  = 'Conversación privada';
  chatAvatarEl.textContent = '👔';
  chatAvatarEl.className = 'avatar avatar--chat';

  pendingTransfer = null;
});

// Mensajes de la sesión con asesor
socket.on('session:message', ({ username, text, role, createdAt }) => {
  if (username !== myUsername) {
    appendMessage(username, text, createdAt || new Date(), 'advisor');
  }
});
