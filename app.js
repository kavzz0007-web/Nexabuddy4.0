/**
 * NEXA — Virtual Pet & Smart Productivity Buddy
 * Full-stack Client State, Web Audio Synthesizer, and ESP32 BLE Sync Engine
 */

// ==================== BLE CONFIGURATION (PRESERVED UUIDS) ====================
const BLE_CONFIG = {
  SERVICE_UUID: '12345678-1234-1234-1234-123456789001',
  RX_CHAR_UUID: '12345678-1234-1234-1234-123456789002', // Website -> ESP32
  TX_CHAR_UUID: '12345678-1234-1234-1234-123456789003', // ESP32 -> Website
};

const STORAGE_KEY = 'nexa_buddy_state_v1';

// ==================== CATALOGS & QUOTES ====================
const MOTIVATIONAL_QUOTES = [
  'Small steps every day bloom into big gardens.',
  'You are doing better than you think—keep going!',
  'Focus for 25 minutes, then celebrate with Mochi!',
  'Progress, not perfection, makes dreams real.',
  'Hydrate, stretch, and let your mind sparkle ✨',
  'Every completed task plants a seed in your future.'
];

const SHOP_ITEMS = [
  { id: 'bow_pink', name: 'Classic Pink Bow', type: 'accessory', emoji: '🎀', price: 0 },
  { id: 'crown_gold', name: 'Princess Tiara', type: 'accessory', emoji: '👑', price: 60 },
  { id: 'glasses_star', name: 'Star Glasses', type: 'accessory', emoji: '🕶️', price: 45 },
  { id: 'flower_clip', name: 'Sakura Hairpin', type: 'accessory', emoji: '🌸', price: 35 },
  { id: 'room_pastel', name: 'Pastel Pink Room', type: 'room', emoji: '🏠', price: 0 },
  { id: 'room_starlight', name: 'Starlight Dream Room', type: 'room', emoji: '🌙', price: 80 },
  { id: 'room_sakura', name: 'Sakura Blossom Room', type: 'room', emoji: '🌺', price: 95 },
  { id: 'decor_plush', name: 'Teddy Plushie', type: 'decor', emoji: '🧸', price: 40 }
];

// ==================== DEFAULT PERSISTENT STATE ====================
function getDefaultState() {
  const today = getTodayKey();
  return {
    pet: {
      name: 'Mochi',
      level: 1,
      xp: 20,
      coins: 120,
      hunger: 80,
      happiness: 85,
      friendship: 50,
      expression: 'happy',
      equippedAccessory: 'bow_pink',
      equippedRoom: 'room_pastel',
      ownedItems: ['bow_pink', 'room_pastel']
    },
    weather: { temp: 24, condition: 'Sunny', icon: '☀️' },
    moodToday: 'happy',
    tasks: [
      { id: 't1', title: 'Set up NEXA ESP32 OLED Buddy', date: today, priority: 'high', completed: false },
      { id: 't2', title: 'Complete 1 Pomodoro focus session', date: today, priority: 'normal', completed: false }
    ],
    timetable: [
      { id: 'tt1', day: 'Mon', time: '09:00', subject: 'Core Study Session' },
      { id: 'tt2', day: 'Wed', time: '14:00', subject: 'Project Building & Review' }
    ],
    habits: [
      { id: 'h1', name: 'Drink 8 glasses of water', doneDates: [] },
      { id: 'h2', name: '15 mins tidy desk & stretch', doneDates: [] }
    ],
    notes: [
      { id: 'n1', title: 'ESP32 Pins', body: 'SDA: GPIO 21, SCL: GPIO 22, I2C: 0x3C', createdAt: today }
    ],
    journal: [
      { id: 'j1', text: 'Grateful for building my own smart desk companion!', date: today }
    ],
    focus: {
      focusMin: 25,
      shortMin: 5,
      longMin: 15,
      totalSessions: 0,
      totalMinutes: 0,
      todayMinutes: 0,
      todaySessions: 0,
      weeklyMinutes: [25, 50, 30, 45, 60, 20, 0] // Mon..Sun
    },
    garden: {
      seeds: 2,
      plots: [
        { stage: 1, waterCount: 1, flower: '🌷' },
        { stage: 0, waterCount: 0, flower: '🌸' },
        { stage: 0, waterCount: 0, flower: '🌻' }
      ]
    },
    quests: {
      lastResetDate: today,
      items: [
        { id: 'q1', title: 'Complete 1 Focus Session', target: 1, progress: 0, rewardXp: 30, rewardCoins: 25, claimed: false },
        { id: 'q2', title: 'Finish 2 Tasks Today', target: 2, progress: 0, rewardXp: 35, rewardCoins: 30, claimed: false },
        { id: 'q3', title: 'Bond with your Bunny 2 times', target: 2, progress: 0, rewardXp: 20, rewardCoins: 15, claimed: false }
      ]
    },
    mysteryChestsAvailable: 0,
    memories: {
      visits: 1,
      lastVisitDate: today,
      totalTasksCompleted: 0,
      totalFlowersBloomed: 0,
      log: [`${today}: Adopted Mochi into NEXA!`]
    },
    notifications: [
      { time: 'Just now', text: 'Welcome to NEXA! Connect your ESP32 OLED anytime.' }
    ]
  };
}

let state = loadState();

// Runtime (Non-persisted) Variables
let activeTab = 'home';
let pomoState = {
  mode: 'focus', // 'focus' | 'short' | 'long'
  remainingSec: state.focus.focusMin * 60,
  totalSec: state.focus.focusMin * 60,
  running: false,
  intervalId: null
};

let bleState = {
  device: null,
  server: null,
  rxChar: null,
  txChar: null,
  connected: false
};

// ==================== STATE PERSISTENCE HELPERS ====================
function getTodayKey() {
  return new Date().toISOString().split('T')[0];
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw);
    return { ...getDefaultState(), ...parsed };
  } catch (err) {
    console.error('Failed to load state:', err);
    return getDefaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    showToast('Storage quota warning: unable to save locally.', 'error');
  }
}

// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', () => {
  handleReturningUser();
  setupNavigation();
  setupHomeEvents();
  setupFocusEvents();
  setupBuddyEvents();
  setupPlannerEvents();
  setupMoreEvents();
  setupBLEEvents();
  startLiveClock();
  renderAll();
});

function handleReturningUser() {
  const today = getTodayKey();
  if (state.memories.lastVisitDate !== today) {
    state.memories.visits += 1;
    state.memories.lastVisitDate = today;
    state.focus.todayMinutes = 0;
    state.focus.todaySessions = 0;
    // Reset daily quests
    state.quests.lastResetDate = today;
    state.quests.items.forEach(q => {
      q.progress = 0;
      q.claimed = false;
    });
    addMemory(`Visit #${state.memories.visits} on ${today}`);
    setPetExpression('excited', `Welcome back! Visit #${state.memories.visits}! 💕`);
    saveState();
  }
}

// ==================== KAWAII BUNNY SVG RENDERER ====================
function getBunnySVG(expression = 'happy', accessory = 'bow_pink') {
  const eyesMap = {
    happy: `
      <circle cx="76" cy="108" r="7" fill="#4a3541"/>
      <circle cx="74" cy="105" r="2.5" fill="#fff"/>
      <circle cx="124" cy="108" r="7" fill="#4a3541"/>
      <circle cx="122" cy="105" r="2.5" fill="#fff"/>`,
    excited: `
      <path d="M68 110 Q76 98 84 110" stroke="#4a3541" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M116 110 Q124 98 132 110" stroke="#4a3541" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    love: `
      <text x="67" y="114" font-size="18" fill="#ff4d8d">♥</text>
      <text x="115" y="114" font-size="18" fill="#ff4d8d">♥</text>`,
    sleepy: `
      <line x1="68" y1="110" x2="84" y2="110" stroke="#4a3541" stroke-width="3.5" stroke-linecap="round"/>
      <line x1="116" y1="110" x2="132" y2="110" stroke="#4a3541" stroke-width="3.5" stroke-linecap="round"/>`,
    sleeping: `
      <path d="M68 108 Q76 115 84 108" stroke="#4a3541" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <path d="M116 108 Q124 115 132 108" stroke="#4a3541" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <text x="145" y="75" font-size="16" font-weight="bold" fill="#ff629e">Zzz</text>`,
    focused: `
      <circle cx="76" cy="108" r="6.5" fill="#4a3541"/>
      <circle cx="124" cy="108" r="6.5" fill="#4a3541"/>
      <line x1="67" y1="98" x2="85" y2="101" stroke="#4a3541" stroke-width="3" stroke-linecap="round"/>
      <line x1="133" y1="98" x2="115" y2="101" stroke="#4a3541" stroke-width="3" stroke-linecap="round"/>`,
    surprised: `
      <circle cx="76" cy="108" r="8.5" fill="#4a3541"/>
      <circle cx="74" cy="105" r="3" fill="#fff"/>
      <circle cx="124" cy="108" r="8.5" fill="#4a3541"/>
      <circle cx="122" cy="105" r="3" fill="#fff"/>`,
    sad: `
      <circle cx="76" cy="110" r="6.5" fill="#4a3541"/>
      <circle cx="124" cy="110" r="6.5" fill="#4a3541"/>
      <line x1="67" y1="102" x2="83" y2="98" stroke="#4a3541" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="133" y1="102" x2="117" y2="98" stroke="#4a3541" stroke-width="2.5" stroke-linecap="round"/>`,
    dancing: `
      <path d="M68 109 Q76 99 84 109" stroke="#4a3541" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M116 109 Q124 99 132 109" stroke="#4a3541" stroke-width="4" fill="none" stroke-linecap="round"/>
      <text x="42" y="88" font-size="16" fill="#ff629e">♪</text>
      <text x="148" y="82" font-size="16" fill="#ff629e">♫</text>`
  };

  const mouthMap = {
    happy: `<path d="M93 122 Q100 129 107 122" stroke="#4a3541" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    excited: `<path d="M91 120 Q100 134 109 120 Z" fill="#ff7aa8" stroke="#4a3541" stroke-width="2.5"/>`,
    love: `<path d="M93 122 Q100 130 107 122" stroke="#4a3541" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    sleepy: `<circle cx="100" cy="124" r="4" fill="#ff85b3"/>`,
    sleeping: `<circle cx="100" cy="124" r="3.5" fill="#ff85b3"/>`,
    focused: `<line x1="94" y1="124" x2="106" y2="124" stroke="#4a3541" stroke-width="3" stroke-linecap="round"/>`,
    surprised: `<ellipse cx="100" cy="125" rx="5" ry="7" fill="#ff7aa8" stroke="#4a3541" stroke-width="2.5"/>`,
    sad: `<path d="M93 127 Q100 120 107 127" stroke="#4a3541" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    dancing: `<path d="M91 120 Q100 133 109 120 Z" fill="#ff7aa8" stroke="#4a3541" stroke-width="2.5"/>`
  };

  let accSVG = `
    <!-- Default Pink Bow -->
    <g transform="translate(124, 62) rotate(18)">
      <path d="M0 0 L-14 -9 L-14 9 Z" fill="#ff629e"/>
      <path d="M0 0 L14 -9 L14 9 Z" fill="#ff629e"/>
      <circle cx="0" cy="0" r="4.5" fill="#ffc4dc"/>
    </g>`;

  if (accessory === 'crown_gold') {
    accSVG = `<polygon points="82,66 88,48 100,60 112,48 118,66" fill="#ffd43b" stroke="#f08c00" stroke-width="2"/>`;
  } else if (accessory === 'glasses_star') {
    accSVG = `
      <rect x="62" y="98" width="28" height="18" rx="6" fill="rgba(255,98,158,0.22)" stroke="#ff629e" stroke-width="2.5"/>
      <rect x="110" y="98" width="28" height="18" rx="6" fill="rgba(255,98,158,0.22)" stroke="#ff629e" stroke-width="2.5"/>
      <line x1="90" y1="106" x2="110" y2="106" stroke="#ff629e" stroke-width="2.5"/>`;
  } else if (accessory === 'flower_clip') {
    accSVG = `<text x="120" y="72" font-size="24">🌸</text>`;
  }

  return `
    <svg viewBox="0 0 200 190" width="100%" height="100%">
      <!-- Left Ear -->
      <ellipse cx="74" cy="46" rx="15" ry="38" transform="rotate(-10 74 46)" fill="#ffffff" stroke="#f3c6d8" stroke-width="3"/>
      <ellipse cx="74" cy="48" rx="8" ry="26" transform="rotate(-10 74 48)" fill="#ffc4dc"/>
      <!-- Right Ear -->
      <ellipse cx="126" cy="46" rx="15" ry="38" transform="rotate(10 126 46)" fill="#ffffff" stroke="#f3c6d8" stroke-width="3"/>
      <ellipse cx="126" cy="48" rx="8" ry="26" transform="rotate(10 126 48)" fill="#ffc4dc"/>
      <!-- Fluffy Body -->
      <ellipse cx="100" cy="158" rx="42" ry="26" fill="#ffffff" stroke="#f3c6d8" stroke-width="3"/>
      <!-- Paws -->
      <ellipse cx="78" cy="154" rx="10" ry="8" fill="#fff5f8" stroke="#f3c6d8" stroke-width="2.5"/>
      <ellipse cx="122" cy="154" rx="10" ry="8" fill="#fff5f8" stroke="#f3c6d8" stroke-width="2.5"/>
      <!-- Head -->
      <ellipse cx="100" cy="108" rx="54" ry="44" fill="#ffffff" stroke="#f3c6d8" stroke-width="3"/>
      <!-- Rosy Cheeks -->
      <ellipse cx="64" cy="118" rx="9" ry="5.5" fill="#ffb3cf" opacity="0.8"/>
      <ellipse cx="136" cy="118" rx="9" ry="5.5" fill="#ffb3cf" opacity="0.8"/>
      <!-- Nose -->
      <ellipse cx="100" cy="115" rx="4" ry="3" fill="#ff85b3"/>
      <!-- Eyes & Mouth -->
      ${eyesMap[expression] || eyesMap.happy}
      ${mouthMap[expression] || mouthMap.happy}
      <!-- Accessory -->
      ${accSVG}
    </svg>
  `;
}

function setPetExpression(expr, speechText = null, syncOled = true) {
  state.pet.expression = expr;
  if (speechText) {
    const bubble = document.getElementById('pet-speech-bubble');
    if (bubble) bubble.textContent = `"${speechText}"`;
  }
  renderPetVisuals();
  saveState();
  if (syncOled) {
    sendBLECommand(`EXPR:${expr.toUpperCase()}`);
  }
}

function renderPetVisuals() {
  const svg = getBunnySVG(state.pet.expression, state.pet.equippedAccessory);
  const homeRender = document.getElementById('home-bunny-render');
  const buddyRender = document.getElementById('buddy-bunny-render');

  if (homeRender) {
    homeRender.innerHTML = svg;
    homeRender.className = `bunny-container expr-${state.pet.expression}`;
  }
  if (buddyRender) {
    buddyRender.innerHTML = svg;
    buddyRender.className = `bunny-container expr-${state.pet.expression}`;
  }
}

// ==================== GAMIFICATION (XP, COINS, QUESTS, CHESTS) ====================
function awardRewards(xpGain, coinGain, reason = '') {
  state.pet.xp += xpGain;
  state.pet.coins += coinGain;

  const xpNeeded = state.pet.level * 100;
  if (state.pet.xp >= xpNeeded) {
    state.pet.xp -= xpNeeded;
    state.pet.level += 1;
    state.mysteryChestsAvailable += 1;
    addMemory(`Level Up! Reached Level ${state.pet.level}`);
    setPetExpression('dancing', `Yay! Level ${state.pet.level}! Mystery Chest unlocked!`);
    showToast(`🎉 Level Up! You're Level ${state.pet.level} +1 Mystery Chest!`, 'success');
    sendBLECommand(`ALERT:LEVEL UP LV${state.pet.level}!`);
  } else if (reason) {
    showToast(`+${xpGain} XP • +${coinGain} Coins (${reason})`, 'success');
  }

  sendBLECommand(`STATS:LV=${state.pet.level},XP=${state.pet.xp},COINS=${state.pet.coins}`);
  saveState();
  renderAll();
}

function advanceQuest(questId, amount = 1) {
  const q = state.quests.items.find(item => item.id === questId);
  if (!q || q.claimed) return;
  q.progress = Math.min(q.target, q.progress + amount);
  saveState();
}

// ==================== NAVIGATION ====================
function setupNavigation() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
    });
  });

  document.querySelectorAll('[data-nav-target]').forEach(link => {
    link.addEventListener('click', () => {
      switchTab(link.dataset.navTarget);
    });
  });

  document.querySelectorAll('.subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.subtab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.subtab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`subtab-${btn.dataset.subtab}`).classList.add('active');
    });
  });
}

function switchTab(tabName) {
  activeTab = tabName;
  document.querySelectorAll('.nav-item').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-view').forEach(v => {
    v.classList.toggle('active', v.id === `tab-${tabName}`);
  });

  // Sync matching OLED screen mode
  const oledModeMap = {
    home: 'HOME',
    focus: 'POMO',
    buddy: 'PET',
    planner: 'TASKS',
    more: 'STATS'
  };
  sendBLECommand(`MODE:${oledModeMap[tabName] || 'HOME'}`);
}

// ==================== HOME EVENTS ====================
function setupHomeEvents() {
  document.getElementById('home-bunny-stage').addEventListener('click', () => {
    const reactions = [
      ['happy', 'Hehe, that tickles! 💖'],
      ['love', 'You are my favorite study buddy!'],
      ['excited', 'Let’s crush our goals today! ✨']
    ];
    const [expr, msg] = reactions[Math.floor(Math.random() * reactions.length)];
    setPetExpression(expr, msg);
  });

  document.querySelectorAll('.mood-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mood = btn.dataset.mood;
      state.moodToday = mood;
      const moodReplies = {
        happy: ['happy', 'So glad you are feeling happy today! 🌸'],
        excited: ['excited', 'Woohoo! Channel that energy! ⭐'],
        love: ['love', 'Sending warm bunny hugs! 💕'],
        sleepy: ['sleepy', 'Take a gentle pace and sip some water ☕'],
        sad: ['love', 'I am right here with you. Take it one step at a time 🤍']
      };
      const [expr, reply] = moodReplies[mood] || ['happy', 'Thanks for checking in!'];
      setPetExpression(expr, reply);
      sendBLECommand(`MOOD:${mood.toUpperCase()}`);
      saveState();
      renderHome();
    });
  });

  document.getElementById('new-quote-btn').addEventListener('click', () => {
    const q = MOTIVATIONAL_QUOTES[Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)];
    document.getElementById('daily-motivation-text').textContent = `"${q}"`;
  });

  document.getElementById('weather-display').addEventListener('click', () => {
    const presets = [
      { temp: 24, condition: 'Sunny', icon: '☀️' },
      { temp: 21, condition: 'Breezy', icon: '🌤️' },
      { temp: 19, condition: 'Cozy Rain', icon: '🌧️' },
      { temp: 27, condition: 'Clear', icon: '✨' }
    ];
    const next = presets[(presets.findIndex(p => p.icon === state.weather.icon) + 1) % presets.length];
    state.weather = next;
    saveState();
    renderHeader();
    sendBLECommand(`WEATHER:${next.temp}C ${next.condition}`);
    showToast(`Weather updated: ${next.icon} ${next.temp}°C ${next.condition}`);
  });
}

// ==================== FOCUS TIMER & AMBIENT AUDIO ====================
function setupFocusEvents() {
  document.querySelectorAll('.mode-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      if (pomoState.running) pauseTimer();
      document.querySelectorAll('.mode-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      setPomoMode(pill.dataset.pomoMode);
    });
  });

  document.getElementById('timer-start-btn').addEventListener('click', startTimer);
  document.getElementById('timer-pause-btn').addEventListener('click', pauseTimer);
  document.getElementById('timer-reset-btn').addEventListener('click', resetTimer);

  ['custom-focus-min', 'custom-short-min', 'custom-long-min'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
      state.focus.focusMin = Math.max(1, parseInt(document.getElementById('custom-focus-min').value, 10) || 25);
      state.focus.shortMin = Math.max(1, parseInt(document.getElementById('custom-short-min').value, 10) || 5);
      state.focus.longMin = Math.max(1, parseInt(document.getElementById('custom-long-min').value, 10) || 15);
      saveState();
      if (!pomoState.running) setPomoMode(pomoState.mode);
    });
  });

  // Web Audio API Ambient Noise Generator
  document.querySelectorAll('.sound-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sound-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      playAmbientSound(btn.dataset.sound);
    });
  });
}

function setPomoMode(mode) {
  pomoState.mode = mode;
  const mins = mode === 'focus' ? state.focus.focusMin : mode === 'short' ? state.focus.shortMin : state.focus.longMin;
  pomoState.totalSec = mins * 60;
  pomoState.remainingSec = pomoState.totalSec;
  document.getElementById('timer-status-label').textContent =
    mode === 'focus' ? 'Ready to focus' : 'Break time ready';
  updateTimerUI();
}

function startTimer() {
  if (pomoState.running) return;
  pomoState.running = true;
  document.getElementById('timer-start-btn').disabled = true;
  document.getElementById('timer-pause-btn').disabled = false;

  if (pomoState.mode === 'focus') {
    document.getElementById('timer-status-label').textContent = 'Deep focus in progress...';
    setPetExpression('focused', 'Focus mode ON! You got this! 🎧', false);
  } else {
    document.getElementById('timer-status-label').textContent = 'Cozy break time...';
    setPetExpression('sleepy', 'Rest your eyes and stretch~ ☕', false);
  }

  sendBLECommand(`POMO:START,${pomoState.remainingSec},${pomoState.mode.toUpperCase()}`);

  pomoState.intervalId = setInterval(() => {
    pomoState.remainingSec -= 1;
    updateTimerUI();

    if (pomoState.remainingSec % 5 === 0) {
      sendBLECommand(`POMO:TICK,${pomoState.remainingSec}`);
    }

    if (pomoState.remainingSec <= 0) {
      completeTimerSession();
    }
  }, 1000);
}

function pauseTimer() {
  pomoState.running = false;
  clearInterval(pomoState.intervalId);
  document.getElementById('timer-start-btn').disabled = false;
  document.getElementById('timer-pause-btn').disabled = true;
  document.getElementById('timer-status-label').textContent = 'Paused';
  sendBLECommand('POMO:PAUSE');
}

function resetTimer() {
  pauseTimer();
  setPomoMode(pomoState.mode);
  sendBLECommand('POMO:RESET');
}

function completeTimerSession() {
  pauseTimer();
  sendBLECommand('POMO:DONE');
  sendBLECommand('ALERT:POMODORO DONE!');

  if (pomoState.mode === 'focus') {
    const mins = state.focus.focusMin;
    state.focus.totalSessions += 1;
    state.focus.totalMinutes += mins;
    state.focus.todaySessions += 1;
    state.focus.todayMinutes += mins;

    const dayIdx = (new Date().getDay() + 6) % 7; // Mon=0..Sun=6
    state.focus.weeklyMinutes[dayIdx] = (state.focus.weeklyMinutes[dayIdx] || 0) + mins;

    state.garden.seeds += 1;
    advanceQuest('q1', 1);
    setPetExpression('excited', 'Woohoo! Session complete +1 Seed! 🌱');
    awardRewards(40, 30, 'Focus Session Complete');
    triggerBrowserNotification('NEXA Focus Complete!', `Awesome job! You completed ${mins} mins of focus.`);
  } else {
    setPetExpression('happy', 'Break over! Ready when you are ✨');
    showToast('Break finished! Ready for another round?');
  }

  setPomoMode(pomoState.mode);
  renderAll();
}

function updateTimerUI() {
  const m = Math.floor(pomoState.remainingSec / 60).toString().padStart(2, '0');
  const s = (pomoState.remainingSec % 60).toString().padStart(2, '0');
  document.getElementById('timer-display').textContent = `${m}:${s}`;

  const ring = document.getElementById('timer-progress-ring');
  const circumference = 553;
  const fraction = pomoState.totalSec > 0 ? pomoState.remainingSec / pomoState.totalSec : 0;
  ring.style.strokeDashoffset = circumference * (1 - fraction);
}

// Web Audio API Procedural Ambient Sound Engine
let audioCtx = null;
let activeNoiseNode = null;

function playAmbientSound(type) {
  if (activeNoiseNode) {
    try { activeNoiseNode.stop(); } catch (_) {}
    activeNoiseNode = null;
  }
  if (type === 'off') return;

  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const bufferSize = 2 * audioCtx.sampleRate;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);

  let lastOut = 0.0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    // Pink/Brownian soothing filter
    output[i] = (lastOut + 0.04 * white) / 1.04;
    lastOut = output[i];
    output[i] *= type === 'rain' ? 0.35 : type === 'stream' ? 0.25 : 0.18;
  }

  const whiteNoise = audioCtx.createBufferSource();
  whiteNoise.buffer = noiseBuffer;
  whiteNoise.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = type === 'rain' ? 950 : type === 'stream' ? 520 : 340;

  whiteNoise.connect(filter);
  filter.connect(audioCtx.destination);
  whiteNoise.start(0);
  activeNoiseNode = whiteNoise;
}

// ==================== BUDDY & DIGITAL GARDEN ====================
function setupBuddyEvents() {
  document.getElementById('rename-pet-btn').addEventListener('click', () => {
    const nextName = prompt('Enter a cute name for your bunny:', state.pet.name);
    if (nextName && nextName.trim()) {
      state.pet.name = nextName.trim().slice(0, 16);
      saveState();
      renderAll();
      sendBLECommand(`NAME:${state.pet.name}`);
      showToast(`Renamed buddy to ${state.pet.name}!`);
    }
  });

  document.getElementById('action-feed-btn').addEventListener('click', () => {
    state.pet.hunger = Math.min(100, state.pet.hunger + 15);
    state.pet.friendship += 5;
    advanceQuest('q3', 1);
    setPetExpression('love', 'Yummy strawberries! Thank you! 🍓');
    awardRewards(10, 5, 'Fed Bunny');
  });

  document.getElementById('action-play-btn').addEventListener('click', () => {
    state.pet.happiness = Math.min(100, state.pet.happiness + 15);
    state.pet.friendship += 8;
    advanceQuest('q3', 1);
    setPetExpression('excited', 'Wheee! Playing with yarn is so fun! 🧶');
    awardRewards(15, 5, 'Played with Bunny');
  });

  document.getElementById('action-pet-btn').addEventListener('click', () => {
    state.pet.happiness = Math.min(100, state.pet.happiness + 10);
    state.pet.friendship += 4;
    setPetExpression('love', 'Purr~ Warm cuddles are the best 💖');
    awardRewards(5, 2, 'Cuddled Bunny');
  });

  document.getElementById('action-dance-btn').addEventListener('click', () => {
    setPetExpression('dancing', 'Bunny dance party! 🎶💃');
  });

  document.querySelectorAll('#expression-buttons .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      setPetExpression(chip.dataset.expr, `Expression: ${chip.textContent}`);
    });
  });
}

function handleGardenPlotClick(index) {
  const plot = state.garden.plots[index];
  if (plot.stage === 0) {
    if (state.garden.seeds <= 0) {
      showToast('No seeds yet! Complete a task or Pomodoro to earn seeds 🌱', 'error');
      return;
    }
    state.garden.seeds -= 1;
    plot.stage = 1;
    plot.waterCount = 1;
    showToast('Planted a seed! Tap again to water & grow 💧', 'success');
    sendBLECommand('GARDEN:PLANTED');
  } else if (plot.stage < 3) {
    plot.stage += 1;
    plot.waterCount += 1;
    if (plot.stage === 3) {
      state.memories.totalFlowersBloomed += 1;
      addMemory(`Bloomed a ${plot.flower} in the Digital Garden!`);
      setPetExpression('excited', `A ${plot.flower} bloomed in our garden!`);
      awardRewards(25, 20, 'Flower Bloomed');
      sendBLECommand('GARDEN:BLOOM');
    } else {
      showToast('Watered sprout! Almost blooming 🌿');
    }
  } else {
    // Harvest flower for coins and reset plot
    plot.stage = 0;
    plot.waterCount = 0;
    const flowers = ['🌷', '🌸', '🌻', '🌺', '🌼'];
    plot.flower = flowers[Math.floor(Math.random() * flowers.length)];
    awardRewards(10, 15, 'Harvested Flower');
  }
  saveState();
  renderBuddy();
}

// ==================== PLANNER (TASKS, TIMETABLE, HABITS, NOTES, JOURNAL) ====================
function setupPlannerEvents() {
  // Tasks
  document.getElementById('add-task-form').addEventListener('submit', e => {
    e.preventDefault();
    const title = document.getElementById('task-title-input').value.trim();
    const date = document.getElementById('task-date-input').value || getTodayKey();
    const priority = document.getElementById('task-priority-input').value;
    if (!title) return;

    state.tasks.unshift({
      id: 't_' + Date.now(),
      title,
      date,
      priority,
      completed: false
    });
    document.getElementById('task-title-input').value = '';
    saveState();
    renderAll();
    syncTasksToOLED();
    showToast('Task added!');
  });

  // Timetable
  document.getElementById('add-timetable-form').addEventListener('submit', e => {
    e.preventDefault();
    const day = document.getElementById('tt-day-input').value;
    const time = document.getElementById('tt-time-input').value;
    const subject = document.getElementById('tt-subject-input').value.trim();
    if (!subject) return;

    state.timetable.push({ id: 'tt_' + Date.now(), day, time, subject });
    document.getElementById('tt-subject-input').value = '';
    saveState();
    renderPlanner();
    showToast('Study slot added!');
  });

  // Habits
  document.getElementById('add-habit-form').addEventListener('submit', e => {
    e.preventDefault();
    const name = document.getElementById('habit-input').value.trim();
    if (!name) return;
    state.habits.push({ id: 'h_' + Date.now(), name, doneDates: [] });
    document.getElementById('habit-input').value = '';
    saveState();
    renderPlanner();
  });

  // Notes
  document.getElementById('add-note-form').addEventListener('submit', e => {
    e.preventDefault();
    const title = document.getElementById('note-title-input').value.trim();
    const body = document.getElementById('note-body-input').value.trim();
    if (!title || !body) return;

    state.notes.unshift({ id: 'n_' + Date.now(), title, body, createdAt: getTodayKey() });
    document.getElementById('note-title-input').value = '';
    document.getElementById('note-body-input').value = '';
    setPetExpression('happy', 'Note saved & synced to OLED! 📝');
    sendBLECommand(`NOTE:${title} - ${body}`.slice(0, 64));
    saveState();
    renderPlanner();
    showToast('Note saved & sent to ESP32 OLED!', 'success');
  });

  // Daily Journal
  document.getElementById('add-journal-form').addEventListener('submit', e => {
    e.preventDefault();
    const text = document.getElementById('journal-entry-input').value.trim();
    if (!text) return;
    state.journal.unshift({ id: 'j_' + Date.now(), text, date: getTodayKey() });
    document.getElementById('journal-entry-input').value = '';
    awardRewards(15, 10, 'Gratitude Journal');
    saveState();
    renderPlanner();
  });
}

function toggleTask(taskId) {
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;
  task.completed = !task.completed;

  if (task.completed) {
    state.memories.totalTasksCompleted += 1;
    state.garden.seeds += 1;
    advanceQuest('q2', 1);
    setPetExpression('excited', 'Task done! Celebration time! 🎉');
    awardRewards(20, 15, 'Task Completed');
    sendBLECommand(`ALERT:TASK DONE!`);
    if (state.memories.totalTasksCompleted % 3 === 0) {
      state.mysteryChestsAvailable += 1;
      showToast('🎁 Bonus Milestone! +1 Mystery Chest unlocked!', 'success');
    }
  }
  saveState();
  syncTasksToOLED();
  renderAll();
}

function deleteTask(taskId) {
  state.tasks = state.tasks.filter(t => t.id !== taskId);
  saveState();
  syncTasksToOLED();
  renderAll();
}

function toggleHabitToday(habitId) {
  const habit = state.habits.find(h => h.id === habitId);
  if (!habit) return;
  const today = getTodayKey();
  const idx = habit.doneDates.indexOf(today);
  if (idx >= 0) {
    habit.doneDates.splice(idx, 1);
  } else {
    habit.doneDates.push(today);
    awardRewards(10, 5, 'Habit Checked');
  }
  saveState();
  renderPlanner();
}

function syncTasksToOLED() {
  const pending = state.tasks.filter(t => !t.completed).length;
  const total = state.tasks.length;
  const nextTask = state.tasks.find(t => !t.completed);
  const label = nextTask ? nextTask.title.slice(0, 18) : 'All Done!';
  sendBLECommand(`TASKS:${total - pending}/${total},${label}`);
}

// ==================== MORE TAB (QUESTS, SHOP, CHESTS, BACKUP) ====================
function setupMoreEvents() {
  document.getElementById('open-mystery-btn').addEventListener('click', () => {
    if (state.mysteryChestsAvailable <= 0) return;
    state.mysteryChestsAvailable -= 1;
    const coinPrize = 50 + Math.floor(Math.random() * 50);
    state.garden.seeds += 2;
    setPetExpression('dancing', `Surprise! +${coinPrize} Coins & +2 Seeds! 🎁`);
    sendBLECommand('ALERT:CHEST OPENED!');
    awardRewards(25, coinPrize, 'Mystery Chest');
  });

  document.getElementById('enable-browser-notif-btn').addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast('Browser notifications not supported on this device.', 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      showToast('NEXA browser alerts enabled! 🔔', 'success');
      triggerBrowserNotification('NEXA Connected', 'You will receive Pomodoro & reminder alerts here.');
    } else {
      showToast('Notification permission denied.', 'error');
    }
  });

  document.getElementById('sync-oled-now-btn').addEventListener('click', () => {
    syncFullStateToESP32();
    showToast('Full state synced to ESP32 OLED!', 'success');
  });

  document.getElementById('export-data-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexa-backup-${getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON downloaded!', 'success');
  });

  document.getElementById('import-data-input').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const imported = JSON.parse(ev.target.result);
        state = { ...getDefaultState(), ...imported };
        saveState();
        renderAll();
        showToast('Backup restored successfully!', 'success');
      } catch (_) {
        showToast('Invalid backup JSON file.', 'error');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('reset-demo-btn').addEventListener('click', () => {
    if (confirm('Reset all NEXA progress, coins, and tasks?')) {
      localStorage.removeItem(STORAGE_KEY);
      state = getDefaultState();
      saveState();
      renderAll();
      showToast('App data reset to fresh state.');
    }
  });
}

function claimQuest(questId) {
  const q = state.quests.items.find(i => i.id === questId);
  if (!q || q.claimed || q.progress < q.target) return;
  q.claimed = true;
  setPetExpression('dancing', 'Quest reward claimed! ✨');
  awardRewards(q.rewardXp, q.rewardCoins, q.title);
}

function buyOrEquipShopItem(itemId) {
  const item = SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return;

  const owned = state.pet.ownedItems.includes(item.id);
  if (!owned) {
    if (state.pet.coins < item.price) {
      showToast('Not enough coins! Complete tasks or quests 🪙', 'error');
      return;
    }
    state.pet.coins -= item.price;
    state.pet.ownedItems.push(item.id);
    addMemory(`Bought ${item.name} (${item.emoji})!`);
    showToast(`Purchased ${item.name}!`, 'success');
  }

  if (item.type === 'accessory') {
    state.pet.equippedAccessory = item.id;
  } else if (item.type === 'room') {
    state.pet.equippedRoom = item.id;
  }
  setPetExpression('love', `Ooh, I love the ${item.name}!`);
  saveState();
  renderAll();
}

// ==================== WEB BLUETOOTH (ESP32 BLE) ====================
function setupBLEEvents() {
  document.getElementById('ble-connect-btn').addEventListener('click', async () => {
    if (bleState.connected && bleState.device) {
      bleState.device.gatt.disconnect();
      return;
    }
    await connectToESP32();
  });
}

async function connectToESP32() {
  if (!navigator.bluetooth) {
    showToast('Web Bluetooth requires Chrome on Android/Desktop over HTTPS.', 'error');
    return;
  }

  updateBLEButton('connecting', 'Pairing...');
  try {
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [BLE_CONFIG.SERVICE_UUID] }],
      optionalServices: [BLE_CONFIG.SERVICE_UUID]
    });

    device.addEventListener('gattserverdisconnected', onBLEDisconnected);
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(BLE_CONFIG.SERVICE_UUID);

    const rxChar = await service.getCharacteristic(BLE_CONFIG.RX_CHAR_UUID);
    const txChar = await service.getCharacteristic(BLE_CONFIG.TX_CHAR_UUID);

    await txChar.startNotifications();
    txChar.addEventListener('characteristicvaluechanged', handleESP32Message);

    bleState = { device, server, rxChar, txChar, connected: true };
    updateBLEButton('connected', 'OLED Live');
    setPetExpression('happy', 'ESP32 OLED connected! Yay! 💙');
    showToast('Connected to NEXA ESP32 OLED!', 'success');

    // Sync current state immediately
    setTimeout(syncFullStateToESP32, 400);
  } catch (err) {
    console.error('BLE Error:', err);
    updateBLEButton('disconnected', 'Connect');
    showToast(`Bluetooth: ${err.message || 'Connection cancelled'}`, 'error');
  }
}

function onBLEDisconnected() {
  bleState.connected = false;
  bleState.rxChar = null;
  updateBLEButton('disconnected', 'Connect');
  showToast('ESP32 OLED disconnected.', 'error');
}

function updateBLEButton(statusClass, text) {
  const btn = document.getElementById('ble-connect-btn');
  btn.className = `ble-btn ${statusClass}`;
  document.getElementById('ble-status-text').textContent = text;
}

const bleEncoder = new TextEncoder();
const bleDecoder = new TextDecoder();
let bleWriteQueue = Promise.resolve();

function sendBLECommand(cmd) {
  if (!bleState.connected || !bleState.rxChar) return;
  const payload = bleEncoder.encode(cmd.trim() + '\n');
  bleWriteQueue = bleWriteQueue
    .then(() => bleState.rxChar.writeValue(payload))
    .catch(err => console.warn('BLE Write skipped:', err));
}

function syncFullStateToESP32() {
  const now = new Date();
  const hh = now.getHours().toString().padStart(2, '0');
  const mm = now.getMinutes().toString().padStart(2, '0');
  sendBLECommand(`TIME:${hh}:${mm}`);
  sendBLECommand(`WEATHER:${state.weather.temp}C ${state.weather.condition}`);
  sendBLECommand(`EXPR:${state.pet.expression.toUpperCase()}`);
  sendBLECommand(`STATS:LV=${state.pet.level},XP=${state.pet.xp},COINS=${state.pet.coins}`);
  syncTasksToOLED();
}

function handleESP32Message(event) {
  const raw = bleDecoder.decode(event.target.value).trim();
  if (!raw) return;

  // Handle commands sent from ESP32 buttons/sensors
  if (raw === 'BTN:PET') {
    state.pet.happiness = Math.min(100, state.pet.happiness + 5);
    setPetExpression('love', 'Hardware button pat received! 💖', false);
    showToast('ESP32 touch button patted Mochi!');
  } else if (raw === 'BTN:POMO_TOGGLE') {
    pomoState.running ? pauseTimer() : startTimer();
  } else if (raw.startsWith('STATUS:')) {
    addNotificationLog(`ESP32: ${raw.replace('STATUS:', '')}`);
  }
}

// ==================== CLOCK & NOTIFICATIONS ====================
function startLiveClock() {
  const tick = () => {
    const now = new Date();
    const hh = now.getHours().toString().padStart(2, '0');
    const mm = now.getMinutes().toString().padStart(2, '0');
    document.getElementById('live-clock').textContent = `${hh}:${mm}`;
    if (now.getSeconds() === 0) {
      sendBLECommand(`TIME:${hh}:${mm}`);
    }
  };
  tick();
  setInterval(tick, 1000);
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  addNotificationLog(message);
  setTimeout(() => el.remove(), 3400);
}

function addNotificationLog(text) {
  const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  state.notifications.unshift({ time: now, text });
  state.notifications = state.notifications.slice(0, 15);
}

function addMemory(entry) {
  state.memories.log.unshift(entry);
  state.memories.log = state.memories.log.slice(0, 20);
}

function triggerBrowserNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}

// ==================== MASTER RENDER PIPELINE ====================
function renderAll() {
  renderHeader();
  renderPetVisuals();
  renderHome();
  renderFocus();
  renderBuddy();
  renderPlanner();
  renderMore();
}

function renderHeader() {
  document.getElementById('header-coins').textContent = state.pet.coins;
  document.getElementById('weather-display').textContent = `${state.weather.icon} ${state.weather.temp}°C`;
}

function renderHome() {
  document.getElementById('home-pet-name').textContent = state.pet.name;
  document.getElementById('home-pet-mood-label').textContent = `Feeling ${capitalize(state.pet.expression)} ✨`;
  document.getElementById('home-level').textContent = state.pet.level;

  const xpNeeded = state.pet.level * 100;
  const pct = Math.min(100, Math.round((state.pet.xp / xpNeeded) * 100));
  document.getElementById('home-xp-bar').style.width = `${pct}%`;
  document.getElementById('home-xp-text').textContent = `${state.pet.xp} / ${xpNeeded} XP`;

  document.querySelectorAll('.mood-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mood === state.moodToday);
  });

  const totalTasks = state.tasks.length;
  const doneTasks = state.tasks.filter(t => t.completed).length;
  const progressPct = totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100);
  document.getElementById('home-daily-progress').textContent = `${progressPct}%`;
  document.getElementById('home-tasks-count').textContent = `${doneTasks}/${totalTasks} tasks done`;

  document.getElementById('home-pomo-summary').textContent = `${state.focus.todayMinutes} mins`;
  document.getElementById('home-pomo-sessions').textContent = `${state.focus.todaySessions} sessions`;

  const homeList = document.getElementById('home-task-list');
  homeList.innerHTML = '';
  const previewTasks = state.tasks.slice(0, 3);
  if (previewTasks.length === 0) {
    homeList.innerHTML = `<li class="subtext">No tasks yet. Add one in Planner! 🌸</li>`;
  } else {
    previewTasks.forEach(t => homeList.appendChild(createTaskElement(t)));
  }
}

function renderFocus() {
  document.getElementById('stat-sessions-total').textContent = state.focus.totalSessions;
  document.getElementById('stat-minutes-total').textContent = `${state.focus.totalMinutes}m`;
  document.getElementById('stat-streak-days').textContent = `${state.memories.visits}d`;

  const select = document.getElementById('focus-task-select');
  const currentVal = select.value;
  select.innerHTML = `<option value="">General Study / Deep Work</option>`;
  state.tasks.filter(t => !t.completed).forEach(t => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.title;
    select.appendChild(opt);
  });
  select.value = currentVal;
}

function renderBuddy() {
  document.getElementById('buddy-name-title').textContent = `${state.pet.name}'s Room`;
  document.getElementById('friendship-points').textContent = state.pet.friendship;
  document.getElementById('bar-hunger').style.width = `${state.pet.hunger}%`;
  document.getElementById('bar-happiness').style.width = `${state.pet.happiness}%`;

  const roomEl = document.getElementById('pet-bedroom-stage');
  roomEl.className = `card bedroom-card ${state.pet.equippedRoom}`;

  document.getElementById('room-decor-right').textContent =
    state.pet.ownedItems.includes('decor_plush') ? '🧸' : '🎀';

  // Owned items chips
  const ownedContainer = document.getElementById('owned-items-list');
  ownedContainer.innerHTML = '';
  state.pet.ownedItems.forEach(id => {
    const item = SHOP_ITEMS.find(i => i.id === id);
    if (!item) return;
    const chip = document.createElement('button');
    const isEquipped = state.pet.equippedAccessory === id || state.pet.equippedRoom === id;
    chip.className = `chip ${isEquipped ? 'active' : ''}`;
    chip.textContent = `${item.emoji} ${item.name}`;
    chip.onclick = () => buyOrEquipShopItem(id);
    ownedContainer.appendChild(chip);
  });

  // Digital Garden
  document.getElementById('seed-count').textContent = state.garden.seeds;
  const gardenGrid = document.getElementById('garden-plots');
  gardenGrid.innerHTML = '';
  state.garden.plots.forEach((plot, idx) => {
    const div = document.createElement('div');
    div.className = 'garden-plot';
    const stageIcons = ['🟫', '🌱', '🌿', plot.flower];
    const stageNames = ['Tap to Plant', 'Sprout (Water)', 'Growing (Water)', `${plot.flower} Harvest!`];
    div.innerHTML = `
      <span class="plot-emoji">${stageIcons[plot.stage]}</span>
      <span class="plot-label">${stageNames[plot.stage]}</span>
    `;
    div.onclick = () => handleGardenPlotClick(idx);
    gardenGrid.appendChild(div);
  });
}

function renderPlanner() {
  // Tasks
  const pList = document.getElementById('planner-task-list');
  pList.innerHTML = '';
  state.tasks.forEach(t => pList.appendChild(createTaskElement(t, true)));

  // Timetable
  const ttList = document.getElementById('timetable-list');
  ttList.innerHTML = '';
  state.timetable.forEach(slot => {
    const li = document.createElement('li');
    li.className = 'list-item';
    li.innerHTML = `
      <div>
        <span class="item-title">${slot.subject}</span>
        <span class="item-meta">${slot.day} at ${slot.time}</span>
      </div>
      <button class="del-btn" aria-label="Delete slot">✕</button>
    `;
    li.querySelector('.del-btn').onclick = () => {
      state.timetable = state.timetable.filter(x => x.id !== slot.id);
      saveState();
      renderPlanner();
    };
    ttList.appendChild(li);
  });

  // Habits
  const today = getTodayKey();
  const hList = document.getElementById('habit-list');
  hList.innerHTML = '';
  state.habits.forEach(h => {
    const done = h.doneDates.includes(today);
    const li = document.createElement('li');
    li.className = `list-item ${done ? 'completed' : ''}`;
    li.innerHTML = `
      <div class="item-left">
        <button class="check-circle">${done ? '✓' : ''}</button>
        <div>
          <span class="item-title">${h.name}</span>
          <span class="item-meta">Total check-ins: ${h.doneDates.length}</span>
        </div>
      </div>
    `;
    li.querySelector('.check-circle').onclick = () => toggleHabitToday(h.id);
    hList.appendChild(li);
  });

  // 14-day streak calendar
  const calGrid = document.getElementById('streak-calendar-grid');
  calGrid.innerHTML = '';
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().split('T')[0];
    const hasHabit = state.habits.some(h => h.doneDates.includes(key));
    const cell = document.createElement('div');
    cell.className = `cal-day ${hasHabit || i === 0 ? 'active-day' : ''}`;
    cell.textContent = d.getDate();
    calGrid.appendChild(cell);
  }

  // Notes
  const notesDiv = document.getElementById('notes-list');
  notesDiv.innerHTML = '';
  state.notes.forEach(n => {
    const card = document.createElement('div');
    card.className = 'note-card';
    card.innerHTML = `<h4>${escapeHTML(n.title)}</h4><p>${escapeHTML(n.body)}</p>`;
    notesDiv.appendChild(card);
  });

  // Journal
  const jList = document.getElementById('journal-list');
  jList.innerHTML = '';
  state.journal.forEach(j => {
    const li = document.createElement('li');
    li.className = 'list-item';
    li.innerHTML = `<div><span class="item-title">${escapeHTML(j.text)}</span><span class="item-meta">${j.date}</span></div>`;
    jList.appendChild(li);
  });
}

function renderMore() {
  // Quests
  const qList = document.getElementById('daily-quests-list');
  qList.innerHTML = '';
  state.quests.items.forEach(q => {
    const ready = q.progress >= q.target && !q.claimed;
    const li = document.createElement('li');
    li.className = `list-item ${q.claimed ? 'completed' : ''}`;
    li.innerHTML = `
      <div>
        <span class="item-title">${q.title} (${q.progress}/${q.target})</span>
        <span class="item-meta">+${q.rewardXp} XP • +${q.rewardCoins} Coins</span>
      </div>
      <button class="btn btn-sm ${ready ? 'btn-primary' : 'btn-secondary'}" ${ready ? '' : 'disabled'}>
        ${q.claimed ? 'Claimed' : ready ? 'Claim' : 'In Progress'}
      </button>
    `;
    if (ready) {
      li.querySelector('button').onclick = () => claimQuest(q.id);
    }
    qList.appendChild(li);
  });

  // Mystery Chest
  const chestBtn = document.getElementById('open-mystery-btn');
  const count = state.mysteryChestsAvailable;
  document.getElementById('chest-status-tag').textContent = count > 0 ? `${count} Ready!` : 'Locked';
  chestBtn.disabled = count <= 0;
  chestBtn.textContent = `✨ Open Mystery Chest (${count} Available)`;

  // Shop
  document.getElementById('shop-coins').textContent = state.pet.coins;
  const shopGrid = document.getElementById('pet-shop-grid');
  shopGrid.innerHTML = '';
  SHOP_ITEMS.forEach(item => {
    const owned = state.pet.ownedItems.includes(item.id);
    const equipped = state.pet.equippedAccessory === item.id || state.pet.equippedRoom === item.id;
    const div = document.createElement('div');
    div.className = 'shop-item';
    div.innerHTML = `
      <span class="shop-emoji">${item.emoji}</span>
      <span class="shop-name">${item.name}</span>
      <span class="shop-price">${owned ? 'Owned' : `🪙 ${item.price}`}</span>
      <button class="btn btn-sm ${equipped ? 'btn-secondary' : 'btn-primary'} full-width">
        ${equipped ? 'Equipped' : owned ? 'Equip' : 'Buy'}
      </button>
    `;
    div.querySelector('button').onclick = () => buyOrEquipShopItem(item.id);
    shopGrid.appendChild(div);
  });

  // Analytics Bar Chart
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const maxVal = Math.max(60, ...state.focus.weeklyMinutes);
  const chart = document.getElementById('analytics-bars');
  chart.innerHTML = '';
  state.focus.weeklyMinutes.forEach((mins, idx) => {
    const hPct = Math.round((mins / maxVal) * 100);
    const col = document.createElement('div');
    col.className = 'bar-col';
    col.innerHTML = `<div class="bar-fill" style="height:${hPct}%" title="${mins} mins"></div><span>${days[idx]}</span>`;
    chart.appendChild(col);
  });
  const totalWeek = state.focus.weeklyMinutes.reduce((a, b) => a + b, 0);
  document.getElementById('analytics-summary').textContent =
    `Weekly Focus Total: ${totalWeek} mins • Tasks Completed: ${state.memories.totalTasksCompleted}`;

  // Memories
  document.getElementById('mem-visits').textContent = state.memories.visits;
  document.getElementById('mem-tasks').textContent = state.memories.totalTasksCompleted;
  document.getElementById('mem-flowers').textContent = state.memories.totalFlowersBloomed;
  const memList = document.getElementById('memories-timeline');
  memList.innerHTML = '';
  state.memories.log.slice(0, 6).forEach(entry => {
    const li = document.createElement('li');
    li.className = 'list-item';
    li.innerHTML = `<span class="item-title">✨ ${escapeHTML(entry)}</span>`;
    memList.appendChild(li);
  });

  // Notification History
  const notifList = document.getElementById('notification-history-list');
  notifList.innerHTML = '';
  state.notifications.slice(0, 6).forEach(n => {
    const li = document.createElement('li');
    li.className = 'list-item';
    li.innerHTML = `<div><span class="item-title">${escapeHTML(n.text)}</span><span class="item-meta">${n.time}</span></div>`;
    notifList.appendChild(li);
  });
}

function createTaskElement(task, showDelete = false) {
  const li = document.createElement('li');
  li.className = `list-item ${task.completed ? 'completed' : ''}`;
  li.innerHTML = `
    <div class="item-left">
      <button class="check-circle" aria-label="Toggle task">${task.completed ? '✓' : ''}</button>
      <div>
        <span class="item-title">${task.priority === 'high' ? '⭐ ' : ''}${escapeHTML(task.title)}</span>
        <span class="item-meta">Due: ${task.date}</span>
      </div>
    </div>
    ${showDelete ? '<button class="del-btn" aria-label="Delete task">✕</button>' : ''}
  `;
  li.querySelector('.check-circle').onclick = () => toggleTask(task.id);
  if (showDelete) {
    li.querySelector('.del-btn').onclick = () => deleteTask(task.id);
  }
  return li;
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}
