const socket = io();

// Estado
let advisorData     = null;
let currentHotId    = null;
let currentSession  = null;

// DOM
const loginOverlay    = document.getElementById('login-overlay');
const advisorPanel    = document.getElementById('advisor-panel');
const loginBtn        = document.getElementById('login-btn');
const loginError      = document.getElementById('login-error');
const hotAlertsEl     = document.getElementById('hot-alerts');
const hotCountEl      = document.getElementById('hot-count');
const chatEmptyEl     = document.getElementById('chat-empty');
const activeSessionEl = document.getElementById('active-session');
const sessionMsgsEl   = document.getElementById('session-messages');
const sessionForm     = document.getElementById('session-form');
const sessionInput    = document.getElementById('session-input');
const sessionNameEl   = document.getElementById('session-client-name');
const sessionTrigger  = document.getElementById('session-trigger');
const feedbackYes     = document.getElementById('feedback-yes');
const feedbackNo      = document.getElementById('feedback-no');
const closeSession    = document.getElementById('close-session');
const patternsModal   = document.getElementById('patterns-modal');
const viewPatternsBtn = document.getElementById('view-patterns-btn');
const closePatterns   = document.getElementById('close-patterns');
const patternsList    = document.getElementById('patterns-list');
const addPatternBtn   = document.getElementById('add-pattern-btn');
const newPatternInput = document.getElementById('new-pattern');
const newCategoryEl   = document.getElementById('new-category');
const topPatternsEl   = document.getElementById('top-patterns');
const advisorNameDisplay = document.getElementById('advisor-display-name');

// ── Login ──────────────────────────────────────────────────────────────────

loginBtn.addEventListener('click', () => {
  const name   = document.getElementById('advisor-name').value.trim();
  const secret = document.getElementById('advisor-secret').value;
  if (!name) return;

  socket.emit('advisor:login', { name, secret });
});

socket.on('advisor:ready', ({ name }) => {
  advisorData = { name };
  loginOverlay.style.display = 'none';
  advisorPanel.style.display = 'flex';
  advisorNameDisplay.textContent = `👤 ${name}`;
  loadStats();
  loadTopPatterns();
  setInterval(loadStats, 30_000);
});

socket.on('advisor:error', ({ message }) => {
  loginError.textContent = message;
  loginError.style.display = 'block';
});

// ── Clientes calientes ─────────────────────────────────────────────────────

let hotCount = 0;

socket.on('hot:client', (alert) => {
  hotCount++;
  hotCountEl.textContent = hotCount;
  playAlertSound();
  renderHotAlert(alert);
  loadStats();
});

// Pendientes al conectarse
socket.on('hot:pending', (pending) => {
  if (!pending.length) return;
  hotCount = pending.length;
  hotCountEl.textContent = hotCount;
  pending.forEach(renderHotAlert);
});

const renderHotAlert = (alert) => {
  // Quitar estado vacío
  const emptyState = hotAlertsEl.querySelector('.empty-state');
  if (emptyState) emptyState.remove();

  const card = document.createElement('div');
  card.className = 'alert-card';
  card.dataset.hotId    = alert._id || alert.hotClientId;
  card.dataset.session  = alert.sessionId;
  card.dataset.username = alert.username;
  card.dataset.trigger  = alert.triggerText;

  const score = alert.hotScore || Math.round((alert.hotScore || 0.7) * 100);

  card.innerHTML = `
    <div class="alert-card__header">
      <span class="alert-card__user">🔥 ${alert.username}</span>
      <span class="score-badge">${score}%</span>
    </div>
    <div class="alert-card__text">"${alert.triggerText}"</div>
    <div class="alert-card__patterns">
      ${(alert.patterns || []).slice(0, 4).map(p =>
        `<span class="pattern-chip">${p}</span>`
      ).join('')}
    </div>
    <div class="alert-card__actions">
      <button class="btn-accept">Atender cliente →</button>
    </div>
  `;

  card.querySelector('.btn-accept').addEventListener('click', () => {
    acceptClient(card);
  });

  hotAlertsEl.prepend(card);
};

const acceptClient = (card) => {
  const hotClientId = card.dataset.hotId;
  const sessionId   = card.dataset.session;
  const username    = card.dataset.username;
  const trigger     = card.dataset.trigger;

  socket.emit('advisor:accept', { hotClientId, sessionId });

  // Marcar como aceptado
  card.style.opacity = '0.5';
  card.querySelector('.btn-accept').disabled = true;
  card.querySelector('.btn-accept').textContent = '✓ Aceptado';

  // Mostrar chat
  currentHotId  = hotClientId;
  currentSession = { sessionId, username, trigger };
  openSessionChat(username, trigger);
};

socket.on('advisor:session_started', ({ sessionId, username, triggerText }) => {
  sessionInput.focus();
});

const openSessionChat = (username, trigger) => {
  chatEmptyEl.style.display  = 'none';
  activeSessionEl.style.display = 'flex';
  sessionMsgsEl.innerHTML = '';
  sessionNameEl.textContent = username;
  sessionTrigger.textContent = `"${trigger}"`;
};

// ── Mensajes de sesión ─────────────────────────────────────────────────────

sessionForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = sessionInput.value.trim();
  if (!text || !currentSession) return;
  sessionInput.value = '';

  appendSessionMsg(advisorData.name, text, 'right');

  socket.emit('session:message', {
    sessionId: currentSession.sessionId,
    username:  advisorData.name,
    text,
    role: 'assistant',
  });
});

socket.on('session:message', ({ sessionId, username, text, role }) => {
  if (!currentSession || sessionId !== currentSession.sessionId) return;
  if (username === advisorData.name) return; // ya lo mostramos localmente
  appendSessionMsg(username, text, 'left');
});

const appendSessionMsg = (username, text, side) => {
  const wrapper = document.createElement('div');
  wrapper.className = `bubble-wrapper bubble-wrapper--${side}`;

  const bubble = document.createElement('div');
  bubble.className = `bubble bubble--${side === 'right' ? 'right' : 'advisor'}`;

  if (side === 'left') {
    const nameEl = document.createElement('span');
    nameEl.className = 'bubble__name';
    nameEl.textContent = username;
    bubble.appendChild(nameEl);
  }

  const textEl = document.createElement('p');
  textEl.className = 'bubble__text';
  textEl.textContent = text;
  bubble.appendChild(textEl);

  const timeEl = document.createElement('span');
  timeEl.className = 'bubble__time';
  timeEl.textContent = new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  bubble.appendChild(timeEl);

  wrapper.appendChild(bubble);
  sessionMsgsEl.appendChild(wrapper);
  sessionMsgsEl.scrollTop = sessionMsgsEl.scrollHeight;
};

// ── Feedback al modelo neuronal ────────────────────────────────────────────

feedbackYes.addEventListener('click', () => sendFeedback(true));
feedbackNo.addEventListener('click', () => sendFeedback(false));

const sendFeedback = (wasHotClient) => {
  if (!currentHotId) return;
  socket.emit('advisor:feedback', { hotClientId: currentHotId, wasHotClient });
  feedbackYes.disabled = true;
  feedbackNo.disabled  = true;
  feedbackYes.textContent = wasHotClient ? '✓ Guardado' : '✓ Confirmado';
  feedbackNo.textContent  = wasHotClient ? '✗ Descartado' : '✓ Guardado';
  loadStats();
  loadTopPatterns();
};

socket.on('advisor:feedback_received', () => {
  loadTopPatterns();
});

closeSession.addEventListener('click', () => {
  currentSession = null;
  currentHotId   = null;
  activeSessionEl.style.display = 'none';
  chatEmptyEl.style.display = 'flex';
});

// ── Estadísticas ───────────────────────────────────────────────────────────

const loadStats = async () => {
  try {
    const res  = await fetch('/api/chat/stats');
    const data = await res.json();
    document.getElementById('stat-total').textContent     = data.total;
    document.getElementById('stat-pending').textContent   = data.pending;
    document.getElementById('stat-confirmed').textContent = data.confirmed;
    document.getElementById('stat-patterns').textContent  = data.patterns;
  } catch (_) {}
};

// ── Top patrones ───────────────────────────────────────────────────────────

const loadTopPatterns = async () => {
  try {
    const res      = await fetch('/api/chat/patterns');
    const patterns = await res.json();
    const top10    = patterns.slice(0, 10);

    topPatternsEl.innerHTML = top10.map(p => `
      <div class="pattern-row">
        <span class="pattern-row__name">${p.pattern}</span>
        <div class="pattern-bar-wrap">
          <div class="pattern-bar" style="width:${Math.round(p.weight * 100)}%"></div>
        </div>
        <span class="pattern-weight">${Math.round(p.weight * 100)}%</span>
      </div>
    `).join('');
  } catch (_) {}
};

// ── Modal de patrones ──────────────────────────────────────────────────────

viewPatternsBtn.addEventListener('click', async () => {
  patternsModal.style.display = 'flex';
  await renderPatternsList();
});

closePatterns.addEventListener('click', () => {
  patternsModal.style.display = 'none';
});

const renderPatternsList = async () => {
  try {
    const res      = await fetch('/api/chat/patterns');
    const patterns = await res.json();

    patternsList.innerHTML = patterns.map(p => `
      <div class="pattern-item">
        <span class="pattern-item__name">${p.pattern}</span>
        <span class="pattern-item__cat">${p.category}</span>
        <div class="pattern-item__bar-wrap">
          <div class="pattern-item__bar" style="width:${Math.round(p.weight * 100)}%"></div>
        </div>
        <span class="pattern-item__weight">${Math.round(p.weight * 100)}%</span>
        <span class="pattern-item__conv">${p.conversions}/${p.occurrences}</span>
      </div>
    `).join('');
  } catch (_) {}
};

addPatternBtn.addEventListener('click', async () => {
  const pattern  = newPatternInput.value.trim();
  const category = newCategoryEl.value;
  if (!pattern) return;

  await fetch('/api/chat/patterns', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ pattern, category, weight: 0.6 }),
  });

  newPatternInput.value = '';
  await renderPatternsList();
  await loadTopPatterns();
});

// ── Sonido de alerta ───────────────────────────────────────────────────────

const playAlertSound = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  } catch (_) {}
};
