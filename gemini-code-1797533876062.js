// ==========================================
// 1. STATE MANAGEMENT
// ==========================================
const defaultState = {
  isLoggedIn: false,
  user: null,
  security: {
    systemArmed: true,
    doorsLocked: true,
    dashcamActive: true,
    cabinClimate: false,
    batteryPercent: 84,
    location: 'Midtown Garage - Level 3',
  },
  activityLog: [
    { time: 'Just now', event: 'System initialized and monitoring', type: 'info' },
    { time: '10 mins ago', event: 'Perimeter sensors calibrated', type: 'success' },
    { time: '2 hours ago', event: 'Vehicle parked and auto-locked', type: 'success' }
  ]
};

let appState = JSON.parse(localStorage.getItem('autoGuardState')) || defaultState;

function saveState() {
  localStorage.setItem('autoGuardState', JSON.stringify(appState));
}

// ==========================================
// 2. DOM INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  initAuth();
  initVehicleControls();
  initQuickActions();
  initAIChat();
  renderUI();
});

// ==========================================
// 3. AUTHENTICATION (LOGIN / LOGOUT)
// ==========================================
function initAuth() {
  const loginForm = document.getElementById('login-form');
  const demoBtn = document.getElementById('demo-login-btn');
  const logoutBtn = document.getElementById('logout-btn');

  if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value.trim();

      if (!email || !password) {
        alert('Please enter both your email and password.');
        return;
      }

      loginUser(email.split('@')[0], email);
    });
  }

  if (demoBtn) {
    demoBtn.addEventListener('click', () => {
      loginUser('Alex Rivera', 'alex@autoguard.ai');
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      appState.isLoggedIn = false;
      appState.user = null;
      saveState();
      renderUI();
    });
  }
}

function loginUser(name, email) {
  appState.isLoggedIn = true;
  appState.user = { name, email };
  addLogEntry(`User signed in: ${name}`, 'info');
  saveState();
  renderUI();
}

// ==========================================
// 4. VEHICLE CONTROLS & TOGGLES
// ==========================================
function initVehicleControls() {
  const toggles = [
    { id: 'toggle-armed', key: 'systemArmed', onMsg: 'Security system ARMED', offMsg: 'Security system DISARMED' },
    { id: 'toggle-doors', key: 'doorsLocked', onMsg: 'All doors LOCKED', offMsg: 'All doors UNLOCKED' },
    { id: 'toggle-dashcam', key: 'dashcamActive', onMsg: 'Dashcam recording STARTED', offMsg: 'Dashcam recording PAUSED' },
    { id: 'toggle-climate', key: 'cabinClimate', onMsg: 'Cabin climate turned ON (70°F)', offMsg: 'Cabin climate turned OFF' }
  ];

  toggles.forEach(({ id, key, onMsg, offMsg }) => {
    const el = document.getElementById(id);
    if (!el) return;

    el.addEventListener('change', (e) => {
      const isChecked = e.target.checked;
      appState.security[key] = isChecked;
      addLogEntry(isChecked ? onMsg : offMsg, isChecked ? 'success' : 'warning');
      saveState();
      renderStatusBadges();
    });
  });
}

// ==========================================
// 5. QUICK ACTIONS
// ==========================================
function initQuickActions() {
  const scanBtn = document.getElementById('btn-quick-scan');
  const hornBtn = document.getElementById('btn-flash-horn');
  const locateBtn = document.getElementById('btn-locate-car');

  if (scanBtn) {
    scanBtn.addEventListener('click', () => {
      scanBtn.disabled = true;
      scanBtn.textContent = 'Scanning...';

      setTimeout(() => {
        scanBtn.disabled = false;
        scanBtn.textContent = 'Run Diagnostic Scan';
        addLogEntry('Full diagnostic scan complete: 0 threats found.', 'success');
      }, 1500);
    });
  }

  if (hornBtn) {
    hornBtn.addEventListener('click', () => {
      addLogEntry('Triggered lights flash & horn chirp.', 'warning');
    });
  }

  if (locateBtn) {
    locateBtn.addEventListener('click', () => {
      addLogEntry(`GPS ping received: ${appState.security.location}`, 'info');
    });
  }
}

// ==========================================
// 6. ACTIVITY LOGGING
// ==========================================
function addLogEntry(eventText, type = 'info') {
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  appState.activityLog.unshift({
    time: timeStr,
    event: eventText,
    type
  });

  // Keep only the latest 15 entries
  if (appState.activityLog.length > 15) {
    appState.activityLog.pop();
  }

  saveState();
  renderActivityLog();
}

// ==========================================
// 7. INTERACTIVE AI ASSISTANT CHAT
// ==========================================
function initAIChat() {
  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');

  if (!chatForm || !chatInput) return;

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const userMessage = chatInput.value.trim();
    if (!userMessage) return;

    appendChatMessage('user', userMessage);
    chatInput.value = '';

    // Simulate AI thinking delay
    setTimeout(() => {
      const reply = generateAIResponse(userMessage);
      appendChatMessage('ai', reply);
    }, 600);
  });
}

function appendChatMessage(sender, text) {
  const chatBox = document.getElementById('chat-messages');
  if (!chatBox) return;

  const msgDiv = document.createElement('div');
  msgDiv.className = `chat-msg ${sender === 'user' ? 'msg-user' : 'msg-ai'}`;
  msgDiv.textContent = text;

  chatBox.appendChild(msgDiv);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function generateAIResponse(input) {
  const q = input.toLowerCase();

  if (q.includes('lock')) {
    appState.security.doorsLocked = true;
    saveState();
    renderStatusBadges();
    addLogEntry('Doors locked via AI Assistant command.', 'success');
    return 'Done! All vehicle doors are now securely locked.';
  }
  if (q.includes('unlock')) {
    appState.security.doorsLocked = false;
    saveState();
    renderStatusBadges();
    addLogEntry('Doors unlocked via AI Assistant command.', 'warning');
    return 'Okay, I have unlocked the doors for you. Be safe!';
  }
  if (q.includes('battery') || q.includes('charge')) {
    return `Your vehicle battery is currently at ${appState.security.batteryPercent}%. Range is approximately 260 miles.`;
  }
  if (q.includes('where') || q.includes('location') || q.includes('park')) {
    return `Your car is parked at ${appState.security.location}.`;
  }
  if (q.includes('status') || q.includes('safe') || q.includes('guard')) {
    const armed = appState.security.systemArmed ? 'armed' : 'disarmed';
    const locked = appState.security.doorsLocked ? 'locked' : 'unlocked';
    return `Auto Guard is currently ${armed}, and your doors are ${locked}. No unusual activity detected.`;
  }
  if (q.includes('climate') || q.includes('ac') || q.includes('heat')) {
    appState.security.cabinClimate = true;
    saveState();
    renderStatusBadges();
    addLogEntry('Cabin climate turned ON via AI Assistant.', 'success');
    return 'Cabin climate control is now active and cooling to 70°F.';
  }

  return "I'm your Auto Guard AI.