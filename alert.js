let language = 'en';
let revision = 0;
let closeTimer;
const AUTO_CLOSE_DELAY = 6000;
const t = key => translate(language, key);
async function dismiss(type, id) {
  try {
    const result = await chrome.runtime.sendMessage({ target: 'background', type, id });
    if (!result?.ok) throw new Error(result?.error);
  } catch {
    document.getElementById('error').textContent = t('actionFailed');
  }
}
document.getElementById('stop-all').addEventListener('click', () => dismiss('dismiss-ringing'));
async function render() {
  const current = ++revision;
  const settings = await chrome.storage.local.get(['alarms', 'language']);
  if (current !== revision) return;
  language = settings.language === 'vi' ? 'vi' : 'en';
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  const alarms = Object.values(settings.alarms || {}).filter(item => item.ringing);
  if (alarms.length) {
    clearTimeout(closeTimer);
    closeTimer = undefined;
  } else if (closeTimer === undefined) {
    closeTimer = setTimeout(() => window.close(), AUTO_CLOSE_DELAY);
  }
  document.title = alarms.length ? `⏰ ${t('alarmTitle')}` : t('allStopped');
  document.getElementById('stop-all').hidden = !alarms.length;
  document.querySelector('.bell').classList.toggle('stopped', !alarms.length);
  document.querySelector('.hint').textContent = t(alarms.length ? 'closeStops' : 'stoppedHint');
  const list = document.getElementById('alarms');
  list.replaceChildren();
  for (const alarm of alarms) {
    const row = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = alarm.label || t('defaultLabel');
    const stop = document.createElement('button');
    stop.textContent = t('stop');
    stop.addEventListener('click', () => dismiss('dismiss', alarm.id));
    row.append(label, stop);
    list.appendChild(row);
  }
  if (!alarms.length) document.querySelector('h1').textContent = t('allStopped');
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.alarms || changes.language)) render();
});
render();
