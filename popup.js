const $ = (id) => document.getElementById(id);
let mode = 'countdown';
let language = 'en';
const t = (key) => translate(language, key);
function applyLanguage() {
  document.documentElement.lang = language;
  $('language').value = language;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-placeholder]').forEach(el => { el.placeholder = t(el.dataset.placeholder); el.setAttribute('aria-label', el.placeholder); });
  document.querySelectorAll('.preset').forEach(el => { el.textContent = el.dataset.min + t('minuteUnit'); });
  $('clock').setAttribute('aria-label', t('time'));
  showError('');
}
$('language').addEventListener('change', async () => {
  language = $('language').value;
  applyLanguage();
  await chrome.storage.local.set({ language });
  render();
});
async function request(type, data = {}) {
  const result = await chrome.runtime.sendMessage({ target: 'background', type, ...data });
  if (!result?.ok) throw new Error(result?.error || 'Unable to update alarm.');
}


$('show-alarm').addEventListener('click', () => request('show-alert').catch(e => showError(e.message)));

// ---------- Storage ----------
async function getAlarms() {
  const { alarms = {} } = await chrome.storage.local.get('alarms');
  return alarms;
}

// ---------- Tiện ích ----------
function pad(n) { return String(n).padStart(2, '0'); }
function fmtClock(ts) { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function fmtRemain(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}
function showError(msg) { $('error').textContent = msg || ''; }

// ---------- Tabs ----------
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b === btn));
    $('countdown-box').hidden = mode !== 'countdown';
    $('time-box').hidden = mode !== 'time';
    showError('');
  });
});

document.querySelectorAll('.preset').forEach((btn) => {
  btn.addEventListener('click', () => { $('minutes').value = btn.dataset.min; });
});

// ---------- Tạo báo thức ----------
function computeWhen() {
  if (mode === 'countdown') {
    const min = parseFloat($('minutes').value);
    if (!Number.isFinite(min) || min <= 0) throw new Error(t('invalidMinutes'));
    return Date.now() + min * 60 * 1000;
  }
  const val = $('clock').value;
  if (!val) throw new Error(t('invalidTime'));
  const [h, m] = val.split(':').map(Number);
  const target = new Date();
  target.setHours(h, m, 0, 0);
  if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1); // sang ngày hôm sau
  return target.getTime();
}

$('add').addEventListener('click', async () => {
  try {
    showError('');
    const when = computeWhen();
    const id = `alarm_${crypto.randomUUID()}`;
    const item = {
      id,
      when,
      label: $('label').value.trim(),
      sound: $('sound').checked
    };
    await request('add', { item });
    $('minutes').value = '';
    $('label').value = '';
    render();
  } catch (e) {
    showError(e.message);
  }
});

// ---------- Hủy ----------
async function cancelAlarm(id) {
  try {
    await request('dismiss', { id });
    await render();
  } catch (e) { showError(e.message); }
}

// ---------- Render danh sách ----------
async function render() {
  const alarms = await getAlarms();
  $('show-alarm').hidden = !Object.values(alarms).some(a => a.ringing);
  const now = Date.now();
  const items = Object.values(alarms).sort((a, b) => a.when - b.when);
  const ul = $('list');
  ul.innerHTML = '';
  if (items.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = t('empty');
    ul.appendChild(empty);
    return;
  }
  for (const a of items) {
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="info">
        <div><span class="at">${fmtClock(a.when)}</span> · <span class="remain" data-when="${a.when}" data-ringing="${!!a.ringing}">${a.ringing ? t('ringing') : fmtRemain(a.when - now)}</span></div>
        <div class="lbl"></div>
      </div>
      <button class="cancel">${t(a.ringing ? 'stop' : 'cancel')}</button>`;
    li.querySelector('.lbl').textContent = a.label || t('defaultLabel'); // textContent để tránh XSS
    li.querySelector('.cancel').addEventListener('click', () => cancelAlarm(a.id));
    ul.appendChild(li);
  }
}

// Cập nhật đếm ngược mỗi giây (không render lại toàn bộ)
setInterval(() => {
  document.querySelectorAll('.remain[data-ringing="false"]').forEach((el) => {
    el.textContent = fmtRemain(Number(el.dataset.when) - Date.now());
  });
}, 1000);

// Khi báo thức kêu lúc popup đang mở -> danh sách tự cập nhật
chrome.storage.onChanged.addListener((c, area) => {
  if (area !== 'local') return;
  if (c.language) { language = c.language.newValue === 'vi' ? 'vi' : 'en'; applyLanguage(); }
  if (c.alarms || c.language) render();
});
chrome.storage.local.get('language').then(settings => {
  language = settings.language === 'vi' ? 'vi' : 'en';
  applyLanguage();
  render();
});
