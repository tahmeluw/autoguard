import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

// ==========================================
// 1. SUPABASE CONFIGURATION 
// ==========================================
const SUPABASE_URL = 'https://tcfaaoafipwohhbenlxl.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_IOpBpTA2S42DgQL-tdexUg_m3V4DQKB';
const supabase = createClient(https://tcfaaoafipwohhbenlxl.supabase.co, sb_publishable_IOpBpTA2S42DgQL-tdexUg_m3V4DQKB );

// ==========================================
// 2. STATE MANAGEMENT
// ==========================================
const DEFAULT_VEHICLE = {
  system_armed: true,
  doors_locked: true,
  dashcam_active: true,
  cabin_climate: false,
  battery_percent: 84,
  location: 'Midtown Garage - Level 3'
};

let currentUser = null;
let vehicleState = { ...DEFAULT_VEHICLE };
let activityLog = [];

// ==========================================
// 3. INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
  initAuth();
  initVehicleControls();
  initQuickActions();
  initAIChat();

  // Listen for login / logout / session changes
  supabase.auth.onAuthStateChange(async (_event, session) => {
    currentUser = session?.user ?? null;
    renderUI();
    if (currentUser) {
      await loadUserAutoGuardData();
    }
  });

  // Check if user is already logged in on page load
  const { data: { session } } = await supabase.auth.getSession();
  currentUser = session?.user ?? null;
  renderUI();
  if (currentUser) {
    await loadUserAutoGuardData();
  }
});

// ==========================================
// 4. AUTHENTICATION (SIGN IN, SIGN UP, LOG OUT)
// ==========================================
function initAuth() {
  const loginForm = document.getElementById('login-form');
  const signupBtn = document.getElementById('signup-btn');
  const demoBtn = document.getElementById('demo-login-btn');
  const logoutBtn = document.getElementById('logout-btn');

  // Sign In with existing account
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
  });

  // Create a new account
  signupBtn?.addEventListener('click', async () => {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    if (!email || !password) {
      alert('Please enter both your email and password.');
      return;
    }

    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      alert(error.message);
    } else if (!data.session) {
      alert('Check your email to confirm your account, then sign in.');
    }
  });

  // Optional: Demo mode button fallback (no Supabase account needed to preview UI)
  demoBtn?.addEventListener('click', () => {
    currentUser = { id: 'demo-user', email: 'alex@autoguard.ai' };
    activityLog = [
      { time: 'Just now', event: 'Demo mode active (not saved to database)', type: 'info' }
    ];
    renderUI();
    renderStatusBadges();
    renderActivityLog();
  });

  // Log Out
  logoutBtn?.addEventListener('click', async () => {
    if (currentUser?.id === 'demo-user') {
      currentUser = null;
      renderUI();
      return;
    }
    const { error } = await supabase.auth.signOut();
    if (error) alert(error.message);
  });
}

// ==========================================
// 5. LOAD & UPDATE SUPABASE DATA
// ==========================================
async function loadUserAutoGuardData() {
  if (!currentUser || currentUser.id === 'demo-user') return;

  // Fetch vehicle state
  const { data: stateRow, error: stateErr } = await supabase
    .from('vehicle_states')
    .select('*')
    .eq('user_id', currentUser.id)
    .maybeSingle();

  if (stateErr) {
    console.error('Error loading vehicle state:', stateErr);
    return;
  }

  if (stateRow) {
    vehicleState = {
      system_armed: stateRow.system_armed,
      doors_locked: stateRow.doors_locked,
      dashcam_active: stateRow.dashcam_active,
      cabin_climate: stateRow.cabin_climate,
      battery_percent: stateRow.battery_percent,
      location: stateRow.location
    };
  } else {
    // First-time user: create default row
    const { data: created } = await supabase
      .from('vehicle_states')
      .insert({ user_id: currentUser.id, ...DEFAULT_VEHICLE })
      .select()
      .single();

    if (created) {
      vehicleState = { ...DEFAULT_VEHICLE, ...created };
    }
    await addLogEntry('Vehicle security profile initialized in Supabase', 'info');
  }

  // Fetch recent activity logs
  const { data: logs, error: logErr } = await supabase
    .from('activity_logs')
    .select('event_text, log_type, created_at')
    .eq('user_id', currentUser.id)
    .order('created_at', { ascending: false })
    .limit(15);

  if (!logErr && logs) {
    activityLog = logs.map((row) => ({
      time: new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      event: row.event_text,
      type: row.log_type
    }));
  }

  renderStatusBadges();
  renderActivityLog();
}

async function updateVehicleField(patch, logEvent, logType = 'info') {
  if (!currentUser) return;

  vehicleState = { ...vehicleState, ...patch };
  renderStatusBadges();

  // Save to Supabase only for real logged-in users
  if (currentUser.id !== 'demo-user') {
    const { error } = await supabase
      .from('vehicle_states')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('user_id', currentUser.id);

    if (error) {
      console.error('Error updating vehicle state:', error);
      return;
    }
  }

  if (logEvent) {
    await addLogEntry(logEvent, logType);
  }
}

// ==========================================
// 6. VEHICLE CONTROLS & QUICK ACTIONS
// ==========================================
function initVehicleControls() {
  const toggles = [
    { id: 'toggle-armed', col: 'system_armed', onMsg: 'Security system ARMED', offMsg: 'Security system DISARMED' },
    { id: 'toggle-doors', col: 'doors_locked', onMsg: 'All doors LOCKED', offMsg: 'All doors UNLOCKED' },
    { id: 'toggle-dashcam', col: 'dashcam_active', onMsg: 'Dashcam recording STARTED', offMsg: 'Dashcam recording PAUSED' },
    { id: 'toggle-climate', col: 'cabin_climate', onMsg: 'Cabin climate turned ON (70°F)', offMsg: 'Cabin climate turned OFF' }
  ];

  toggles.forEach(({ id, col, onMsg, offMsg }) => {
    const el = document.getElementById(id);
    if (!el) return;

    el.addEventListener('change', async (e) => {
      const checked = e.target.checked;
      await updateVehicleField(
        { [col]: checked },
        checked ? onMsg : offMsg,
        checked ? 'success' : 'warning'
      );
    });
  });
}

function initQuickActions() {
  const scanBtn = document.getElementById('btn-quick-scan');
  const hornBtn = document.getElementById('btn-flash-horn');
  const locateBtn = document.getElementById('btn-locate-car');

  scanBtn?.addEventListener('click', () => {
    scanBtn.disabled = true;
    scanBtn.textContent = 'Scanning...';

    setTimeout(async () => {
      scanBtn.disabled = false;
      scanBtn.textContent = 'Run Diagnostic Scan';
      await addLogEntry('Full diagnostic scan complete: 0 threats found.', 'success');
    }, 1500);
  });

  hornBtn?.addEventListener('click', async () => {
    await addLogEntry('Triggered lights flash & horn chirp.', 'warning');
  });

  locateBtn?.addEventListener('click', async () => {
    await addLogEntry(`GPS ping received: ${vehicleState.location}`, 'info');
  });
}

// ==========================================
// 7. ACTIVITY LOG
// ==========================================
async function addLogEntry(eventText, type = 'info') {
  const now = new Date();
  activityLog.unshift({
    time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    event: eventText,
    type
  });
  if (activityLog.length > 15) activityLog.pop();
  renderActivityLog();

  if (!currentUser || currentUser.id === 'demo-user') return;

  const { error } = await supabase.from('activity_logs').insert({
    user_id: currentUser.id,
    event_text: eventText,
    log_type: type
  });
  if (error) console.error('Error saving log:', error);
}

// ==========================================
// 8. INTERACTIVE AI ASSISTANT CHAT
// ==========================================
function initAIChat() {
  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');
  if (!chatForm || !chatInput) return;

  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const userMessage = chatInput.value.trim();
    if (!userMessage) return;

    appendChatMessage('user', userMessage);
    chatInput.value = '';

    const reply = await handleAICommand(userMessage);
    setTimeout(() => appendChatMessage('ai', reply), 400);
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

async function handleAICommand(input) {
  const q = input.toLowerCase();

  if (q.includes('lock') && !q.includes('unlock')) {
    await updateVehicleField({ doors_locked: true }, 'Doors locked via AI Assistant command.', 'success');
    return 'Done! All vehicle doors are now securely locked.';
  }
  if (q.includes('unlock')) {
    await updateVehicleField({ doors_locked: false }, 'Doors unlocked via AI Assistant command.', 'warning');
    return 'Okay, I have unlocked the doors for you.';
  }
  if (q.includes('battery') || q.includes('charge')) {
    return `Your vehicle battery is currently at ${vehicleState.battery_percent}%.`;
  }
  if (q.includes('where') || q.includes('location') || q.includes('park')) {
    return `Your car is parked at ${vehicleState.location}.`;
  }
  if (q.includes('status') || q.includes('safe') || q.includes('guard')) {
    const armed = vehicleState.system_armed ? 'armed' : 'disarmed';
    const locked = vehicleState.doors_locked ? 'locked' : 'unlocked';
    return `Auto Guard is currently ${armed}, and your doors are ${locked}.`;
  }
  if (q.includes('climate') || q.includes('ac') || q.includes('heat')) {
    await updateVehicleField({ cabin_climate: true }, 'Cabin climate turned ON via AI Assistant.', 'success');
    return 'Cabin climate control is now active and set to 70°F.';
  }

  return "I'm your Auto Guard AI. Ask me about your car's status, battery, or location, or tell me to lock/unlock the doors or turn on climate control.";
}

// ==========================================
// 9. UI RENDERING HELPERS
// ==========================================
function renderUI() {
  const loginScreen = document.getElementById('login-screen');
  const dashboardScreen = document.getElementById('dashboard-screen');
  const userNameEl = document.getElementById('user-display-name');

  if (currentUser) {
    if (loginScreen) loginScreen.style.display = 'none';
    if (dashboardScreen) dashboardScreen.style.display = 'block';
    if (userNameEl) userNameEl.textContent = currentUser.email.split('@')[0];
  } else {
    if (loginScreen) loginScreen.style.display = 'flex';
    if (dashboardScreen) dashboardScreen.style.display = 'none';
  }
}

function renderStatusBadges() {
  const setToggle = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(val);
  };

  setToggle('toggle-armed', vehicleState.system_armed);
  setToggle('toggle-doors', vehicleState.doors_locked);
  setToggle('toggle-dashcam', vehicleState.dashcam_active);
  setToggle('toggle-climate', vehicleState.cabin_climate);

  const batteryEl = document.getElementById('battery-level');
  if (batteryEl) batteryEl.textContent = `${vehicleState.battery_percent}%`;

  const mainStatusEl = document.getElementById('overall-status-badge');
  if (mainStatusEl) {
    mainStatusEl.textContent = vehicleState.system_armed ? 'GUARD ACTIVE' : 'DISARMED';
    mainStatusEl.className = vehicleState.system_armed ? 'badge badge-active' : 'badge badge-warning';
  }
}

function renderActivityLog() {
  const logContainer = document.getElementById('activity-log-list');
  if (!logContainer) return;

  logContainer.innerHTML = activityLog
    .map(
      (item) => `
      <li class="log-item log-${item.type}">
        <span class="log-time">${item.time}</span>
        <span class="log-text">${item.event}</span>
      </li>
    `
    )
    .join('');
}
  


 
 
 



 
