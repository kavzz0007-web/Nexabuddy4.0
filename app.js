(() => {
'use strict';
const SVC = '12345678-1234-1234-1234-123456789001';
const RXU = '12345678-1234-1234-1234-123456789002';
const TXU = '12345678-1234-1234-1234-123456789003';
const MAX_BYTES = 180; // longer commands are refused, never truncated
const KEY = 'nexa_state_v1';
const $ = id => document.getElementById(id);
const enc = new TextEncoder(), dec = new TextDecoder();
const clean = s => String(s).replace(/\s+/g, ' ').trim();

/* ---------- state ---------- */
const def = { xp: 0, streak: 0, last: '', seeds: 1, grown: 0, notes: [], tasks: [], hist: [], ach: [] };
let S;
try { S = Object.assign({}, def, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = Object.assign({}, def); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save data'); } };
const level = () => Math.floor(S.xp / 100) + 1;

function toast(t) {
  const e = $('toast'); e.textContent = t; e.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2800);
}

/* ---------- BLE ---------- */
let dev = null, rx = null, tx = null, connected = false, queue = Promise.resolve(), lastCmd = { c: '', t: 0 }, manual = false;

function setConn(on, txt) {
  connected = on;
  $('dot').className = 'dot' + (on ? ' ok' : '');
  $('connText').textContent = txt;
  $('devStatus').textContent = on ? 'Connected' : txt;
}
function log(m) {
  const el = $('devLog'), lines = (el.dataset.l ? el.dataset.l.split('\n') : []);
  lines.push(new Date().toLocaleTimeString() + '  ' + m);
  el.dataset.l = lines.slice(-6).join('\n'); el.textContent = el.dataset.l;
}
async function link() {
  const server = await dev.gatt.connect();
  const svc = await server.getPrimaryService(SVC);
  rx = await svc.getCharacteristic(RXU);
  tx = await svc.getCharacteristic(TXU);
  tx.removeEventListener('characteristicvaluechanged', onRx);
  tx.addEventListener('characteristicvaluechanged', onRx);
  await tx.startNotifications();
  setConn(true, 'Connected');
  toast('Connected to NEXA');
  syncAll();
}
async function connect() {
  if (!navigator.bluetooth) { toast('Web Bluetooth is not supported here. Use Chrome on Android over HTTPS.'); return; }
  if (connected) { toast('Already connected'); return; }
  manual = false;
  try {
    setConn(false, 'Connecting…');
    if (dev) { try { await link(); return; } catch (e) { log('Reconnect failed, choosing device'); } }
    dev = await navigator.bluetooth.requestDevice({
      filters: [{ name: 'WorkBuddy' }, { namePrefix: 'Work' }, { namePrefix: 'WORK' }],
      optionalServices: [SVC]
    });
    dev.removeEventListener('gattserverdisconnected', onDrop);
    dev.addEventListener('gattserverdisconnected', onDrop);
    await link();
  } catch (e) {
    setConn(false, 'Disconnected');
    toast(e.name === 'NotFoundError' ? 'No device selected' : 'Bluetooth error: ' + e.message);
  }
}
function disconnect() {
  manual = true;
  if (dev && dev.gatt.connected) dev.gatt.disconnect();
  setConn(false, 'Disconnected');
}
function onDrop() {
  rx = tx = null;
  setConn(false, 'Disconnected');
  if (manual) return;
  toast('Connection lost. Retrying…');
  setTimeout(async () => {
    if (connected || manual) return;
    try { await link(); } catch (e) { setConn(false, 'Disconnected'); toast('Reconnect failed. Tap Connect / Reconnect.'); }
  }, 1500);
}
function send(cmd, quiet) {
  if (!connected || !rx) { if (!quiet) toast('Connect to NEXA first'); return false; }
  const bytes = enc.encode(cmd);
  if (bytes.length > MAX_BYTES) { toast('Too long for Bluetooth (max ' + MAX_BYTES + ' bytes). Shorten it.'); return false; }
  const now = Date.now();
  if (cmd === lastCmd.c && now - lastCmd.t < 400) return false; // duplicate guard
  lastCmd = { c: cmd, t: now };
  queue = queue
    .then(() => rx.properties.write ? rx.writeValueWithResponse(bytes) : rx.writeValueWithoutResponse(bytes))
    .catch(e => toast('Send failed: ' + e.message));
  return true;
}
function onRx(e) {
  dec.decode(e.target.value).split('\n').map(clean).filter(Boolean).forEach(handle);
}
function handle(m) {
  log(m);
  if (m === 'CONNECTED') toast('Device is ready');
  else if (m.startsWith('STATUS:')) $('devStatus').textContent = m.slice(7);
  else if (m.startsWith('TIMELEFT:')) syncLeft(m.slice(9));
  else if (m === 'TIMER:DONE' || m === 'EVENT:POMO_DONE') pomoDone();
  else if (m.startsWith('ERROR:')) toast('Device error: ' + m.slice(6));
}

/* ---------- navigation and buttons ---------- */
function showPage(p) {
  document.querySelectorAll('.page').forEach(s => s.classList.toggle('on', s.id === p));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.p === p));
  window.scrollTo(0, 0);
}
const MOODS = { HAPPY: '◕ᴗ◕', SAD: '╥﹏╥', SLEEPY: '-ᴗ- zZ', EXCITED: '★ᴗ★', SURPRISED: '◉o◉', LOVE: '♡ᴗ♡', FOCUSED: '•̀_•́' };
const ANIMS = ['NORMAL', 'DANCE', 'CELEBRATE', 'SLEEP', 'BLINK'];
const PAGES = ['PET', 'CLOCK', 'TIMER', 'MESSAGE', 'WEATHER', 'TASK', 'NOTE', 'GARDEN', 'ROOM', 'MEMORY', 'AUTO'];
const cap = s => s[0] + s.slice(1).toLowerCase();
function build(id, items, cls, fn) {
  const box = $(id);
  items.forEach(i => {
    const b = document.createElement('button');
    b.textContent = cap(i); b.dataset.k = i; b.onclick = () => fn(i, b);
    box.appendChild(b);
  });
}
function setMood(m) {
  document.querySelectorAll('.face').forEach(f => f.textContent = MOODS[m]);
  document.querySelectorAll('#moods button').forEach(b => b.classList.toggle('sel', b.dataset.k === m));
  $('petLine').textContent = 'Feeling ' + m.toLowerCase() + '!';
  send('MOOD:' + m);
}
function setAnim(a) {
  document.querySelectorAll('.bunny').forEach(b => {
    b.className = 'bunny' + (a === 'NORMAL' ? '' : ' a-' + a);
  });
  document.querySelectorAll('#anims button').forEach(b => b.classList.toggle('sel', b.dataset.k === a));
  send('ANIM:' + a);
}
build('moods', Object.keys(MOODS), '', setMood);
build('anims', ANIMS, '', setAnim);
build('pages', PAGES, '', p => send('PAGE:' + p));

/* ---------- time and weather ---------- */
let W = null;
const pad = n => String(n).padStart(2, '0');
const timeStr = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); };
function sendTime(quiet) { return send('TIME:' + timeStr(), quiet); }
setInterval(() => {
  $('clock').textContent = timeStr();
  if (new Date().getSeconds() === 0) sendTime(true);
}, 1000);
$('clock').textContent = timeStr();
function cond(c) {
  if (c === 0) return 'CLEAR';
  if (c <= 3) return 'CLOUDY';
  if (c === 45 || c === 48) return 'FOG';
  if (c >= 71 && c <= 77) return 'SNOW';
  if (c >= 95) return 'STORM';
  return 'RAIN';
}
// Weather integration point: swap this URL builder to use another provider.
const weatherUrl = (lat, lon) => 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current=temperature_2m,weather_code';
function loadWeather() {
  if (!navigator.geolocation) { $('wx').textContent = 'No location'; return; }
  navigator.geolocation.getCurrentPosition(async p => {
    try {
      const r = await fetch(weatherUrl(p.coords.latitude.toFixed(2), p.coords.longitude.toFixed(2)));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      W = { t: Math.round(j.current.temperature_2m) + '°C', c: cond(j.current.weather_code) };
      $('wx').textContent = W.t + ' ' + cap(W.c);
      sendWeather(true);
    } catch (e) { $('wx').textContent = 'Unavailable'; toast('Weather error: ' + e.message); }
  }, () => { $('wx').textContent = 'Location off'; }, { timeout: 12000 });
}
function sendWeather(quiet) {
  if (!W) { if (!quiet) toast('Weather not loaded yet'); return false; }
  const a = send('TEMP:' + W.t, quiet), b = send('WEATHER:' + W.c, quiet);
  return a || b;
}

/* ---------- pomodoro ---------- */
const DUR = 1500;
let left = DUR, running = false, endAt = 0, sid = 1, rewarded = 0, timer = null;
const fmt = s => pad(Math.floor(Math.max(0, s) / 60)) + ':' + pad(Math.max(0, s) % 60);
function drawPomo() {
  $('pomoTime').textContent = fmt(left);
  $('pbar').style.width = ((DUR - left) / DUR * 100) + '%';
  const st = running ? 'Focusing… stay with it!' : left === 0 ? 'Session complete!' : left === DUR ? 'Ready for a 25-minute session' : 'Paused';
  $('pomoState').textContent = st;
  $('homePomo').textContent = running ? fmt(left) : left === 0 ? 'Done' : left === DUR ? 'Ready' : 'Paused ' + fmt(left);
}
function tickPomo() {
  left = Math.ceil((endAt - Date.now()) / 1000);
  if (left <= 0) { left = 0; pomoDone(); return; }
  drawPomo();
}
function startPomo() {
  if (running) return;
  if (left <= 0) resetPomo(true);
  running = true; endAt = Date.now() + left * 1000;
  clearInterval(timer); timer = setInterval(tickPomo, 250);
  send('START'); drawPomo();
}
function pausePomo() {
  if (!running) return;
  tickPomo(); if (!running) return;
  running = false; clearInterval(timer);
  send('PAUSE'); drawPomo();
}
function resetPomo(silent) {
  running = false; clearInterval(timer); left = DUR; sid++;
  if (!silent) send('RESET');
  drawPomo();
}
function syncLeft(v) {
  let s = NaN; const m = /^(\d+):(\d+)$/.exec(v);
  if (m) s = +m[1] * 60 + +m[2]; else if (/^\d+$/.test(v)) s = +v;
  if (isNaN(s) || !running) return;
  if (Math.abs(s - left) > 2) { left = s; endAt = Date.now() + s * 1000; drawPomo(); }
}
function pomoDone() {
  if (rewarded === sid) return; // website and ESP32 may both report; reward once
  rewarded = sid; running = false; clearInterval(timer); left = 0;
  drawPomo(); addXp(50); S.seeds++; save(); render();
  unlock('focus');
  notify('NEXA', 'Focus session complete! +50 XP and a new seed', 'MSG:Focus done! Great job!');
}

/* ---------- gamification ---------- */
const ACH = { focus: ['🍅', 'First focus'], task: ['✅', 'First task'], note: ['📝', 'First note'], lv2: ['⭐', 'Level 2'], water: ['🌸', 'First bloom'], streak3: ['🔥', '3-day streak'] };
function unlock(id) {
  if (S.ach.includes(id)) return;
  S.ach.push(id); save(); render();
  toast('Achievement: ' + ACH[id][1]); send('ACHIEVEMENT');
}
function addXp(n) {
  const before = level();
  S.xp += n;
  if (level() > before) { S.seeds++; toast('Level up! You are level ' + level()); if (level() >= 2) unlock('lv2'); }
  save(); render(); send('XP:' + S.xp); send('LEVEL:' + level());
}
function syncAll() {
  sendTime(true); sendWeather(true);
  send('XP:' + S.xp, true); send('LEVEL:' + level(), true);
  send('STREAK:' + S.streak, true); send('SEEDS:' + S.seeds, true);
}
function dailyStreak() {
  const today = new Date().toDateString();
  if (S.last === today) return;
  const y = new Date(Date.now() - 864e5).toDateString();
  S.streak = S.last === y ? S.streak + 1 : 1; S.last = today;
  if (S.streak >= 3) unlock('streak3');
  save();
}
function waterGarden() {
  if (S.seeds < 1) { toast('No seeds. Finish a focus session to earn one.'); return; }
  S.seeds--; S.grown++; save(); addXp(10); unlock('water');
  send('WATER'); send('SEEDS:' + S.seeds);
}

/* ---------- notifications ---------- */
const SECRETS = ['Hey bestie, take a little break!', "I'm proud of you!", 'One more task, we got this!', 'Drink some water!', "You're doing amazing!"];
function notify(title, body, cmd) {
  S.hist.unshift({ t: Date.now(), m: body }); S.hist = S.hist.slice(0, 30); save(); renderHist();
  if ('Notification' in window && Notification.permission === 'granted') { try { new Notification(title, { body }); } catch (e) { /* not available on this browser */ } }
  toast(body);
  if (cmd) send(cmd, true);
}
async function askPerm() {
  if (!('Notification' in window)) { toast('Notifications are not supported in this browser'); return; }
  const r = await Notification.requestPermission();
  toast(r === 'granted' ? 'Notifications allowed' : 'Notifications are blocked');
}
function remind() {
  const t = clean($('remText').value), mins = Math.max(0, parseInt($('remMin').value, 10) || 0);
  if (!t) { toast('Type a reminder first'); return; }
  if (enc.encode('REMIND:' + t).length > MAX_BYTES) { toast('Reminder is too long'); return; }
  const fire = () => notify('NEXA reminder', t, 'REMIND:' + t);
  if (mins === 0) fire(); else { setTimeout(fire, mins * 60000); toast('Reminder set for ' + mins + ' min. Keep this page open.'); }
  $('remText').value = '';
}

/* ---------- notes and tasks ---------- */
let editId = null;
function addNote() {
  const t = $('noteIn').value.trim();
  if (!t) { toast('Write something first'); return; }
  if (editId) { const n = S.notes.find(x => x.id === editId); if (n) n.text = t; } else { S.notes.unshift({ id: Date.now(), text: t }); unlock('note'); }
  cancelNote(); save(); renderNotes();
}
function cancelNote() { editId = null; $('noteIn').value = ''; $('noteBtn').textContent = 'Add note'; $('noteCancel').hidden = true; }
function addTask() {
  const t = clean($('taskIn').value);
  if (!t) { toast('Type a task first'); return; }
  S.tasks.unshift({ id: Date.now(), text: t, done: false }); $('taskIn').value = ''; save(); renderTasks();
}
function mk(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
function btn(txt, fn) { const b = mk('button', txt); b.onclick = fn; return b; }
function renderNotes() {
  const ul = $('noteList'); ul.textContent = '';
  if (!S.notes.length) ul.appendChild(mk('li', 'No notes yet. Add your first one!'));
  S.notes.forEach(n => {
    const li = mk('li'); li.appendChild(mk('span', n.text));
    li.append(
      btn('OLED', () => send('NOTE:' + clean(n.text))),
      btn('Edit', () => { editId = n.id; $('noteIn').value = n.text; $('noteBtn').textContent = 'Save note'; $('noteCancel').hidden = false; $('noteIn').focus(); }),
      btn('Delete', () => { S.notes = S.notes.filter(x => x.id !== n.id); if (editId === n.id) cancelNote(); save(); renderNotes(); })
    );
    ul.appendChild(li);
  });
}
function renderTasks() {
  const ul = $('taskList'); ul.textContent = '';
  if (!S.tasks.length) ul.appendChild(mk('li', 'No tasks yet. Add one above!'));
  S.tasks.forEach(t => {
    const li = mk('li', '', t.done ? 'done' : ''); li.appendChild(mk('span', t.text));
    li.append(
      btn('OLED', () => send('TASK:' + t.text)),
      btn(t.done ? 'Undo' : 'Done', () => { t.done = !t.done; if (t.done) { addXp(10); unlock('task'); } save(); renderTasks(); }),
      btn('Delete', () => { S.tasks = S.tasks.filter(x => x.id !== t.id); save(); renderTasks(); })
    );
    ul.appendChild(li);
  });
  const h = $('homeTasks'); h.textContent = '';
  const open = S.tasks.filter(t => !t.done);
  if (!open.length) h.appendChild(mk('li', 'All clear. Add a task in Notes.'));
  open.slice(0, 3).forEach(t => h.appendChild(mk('li', t.text)));
}
function renderHist() {
  const ul = $('histList'); ul.textContent = '';
  if (!S.hist.length) ul.appendChild(mk('li', 'No notifications yet.'));
  S.hist.forEach(h => ul.appendChild(mk('li', new Date(h.t).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) + '  ' + h.m)));
}
function render() {
  $('xpA').textContent = S.xp; $('lvA').textContent = level(); $('stA').textContent = S.streak;
  $('seedN').textContent = S.seeds; $('grownN').textContent = S.grown;
  const plants = ['🌱', '🌷', '🌸', '🌻'];
  $('garden').textContent = S.grown ? Array.from({ length: Math.min(S.grown, 24) }, (_, i) => plants[i % 4]).join(' ') : '🌱 Plant your first seed!';
  const a = $('achs'); a.textContent = '';
  Object.keys(ACH).forEach(k => a.appendChild(mk('span', ACH[k][0] + ' ' + ACH[k][1], S.ach.includes(k) ? 'on' : '')));
  const h = new Date().getHours();
  $('hello').textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + '! 🌸';
}

/* ---------- event wiring ---------- */
const acts = {
  connect, disconnect,
  showtime: () => { if (connected) { sendTime(); send('PAGE:CLOCK'); } else toast('Connect to NEXA first'); },
  showweather: () => { if (!connected) { toast('Connect to NEXA first'); return; } if (sendWeather()) send('PAGE:WEATHER'); },
  start: startPomo, pause: pausePomo, reset: () => resetPomo(false),
  waterGarden, addnote: addNote, cancelnote: cancelNote, addtask: addTask,
  secret: () => { const m = SECRETS[Math.floor(Math.random() * SECRETS.length)]; notify('NEXA', m, 'MSG:' + m); },
  drinkWater: () => notify('NEXA', 'Drink some water!', 'WATER'),
  takeBreak: () => notify('NEXA', 'Time for a little break!', 'BREAK'),
  notifperm: askPerm, remind,
  clearhist: () => { S.hist = []; save(); renderHist(); },
  resetdata: () => { if (confirm('Delete all notes, tasks, XP and history?')) { localStorage.removeItem(KEY); location.reload(); } }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p) showPage(b.dataset.p);
  else if (b.dataset.cmd) send(b.dataset.cmd);
  else if (b.dataset.act && acts[b.dataset.act]) acts[b.dataset.act]();
});
$('taskIn').addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });

dailyStreak(); render(); renderNotes(); renderTasks(); renderHist(); drawPomo(); loadWeather();
if (!navigator.bluetooth) toast('Bluetooth control needs Chrome on Android (HTTPS).');
})();
