importScripts('i18n.js');

const OFFSCREEN_PATH = 'offscreen.html';
// All alarm mutations share a queue, including popup requests and alarm events.
let pending = Promise.resolve();
function enqueue(task) {
  const result = pending.then(task);
  pending = result.catch(error => console.error('Alarm operation failed:', error));
  return result;
}
async function getAlarms() {
  const { alarms = {} } = await chrome.storage.local.get('alarms');
  return alarms;
}
async function offscreenExists() {
  return (await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_PATH)]
  })).length > 0;
}
async function showAlertWindow({ focus = true } = {}) {
  const { alertWindowId } = await chrome.storage.session.get('alertWindowId');
  let existing;
  if (Number.isInteger(alertWindowId)) {
    try { existing = await chrome.windows.get(alertWindowId); } catch { /* Window was closed. */ }
  }
  if (existing) {
    // An arriving alarm must be visible, including a previously minimized window.
    // Dismissal uses clearAlertAttention(), never this function.
    if (focus) await chrome.windows.update(existing.id, { state: 'normal', focused: true });
  } else {
    const window = await chrome.windows.create({
      url: chrome.runtime.getURL('alert.html'), type: 'popup',
      width: 440, height: 540, focused: focus
    });
    await chrome.storage.session.set({ alertWindowId: window.id });
  }
  const { alertWindowId: id } = await chrome.storage.session.get('alertWindowId');
  await chrome.windows.update(id, { drawAttention: true });
}
async function clearAlertAttention() {
  const { alertWindowId } = await chrome.storage.session.get('alertWindowId');
  if (Number.isInteger(alertWindowId)) {
    // Keep the completed view open: closing a focused popup can activate
    // another Chrome window through the operating system's focus handling.
    try { await chrome.windows.update(alertWindowId, { drawAttention: false }); }
    catch { await chrome.storage.session.remove('alertWindowId'); }
  }
}
async function dismissRinging() {
  const alarms = await getAlarms();
  const ids = Object.values(alarms).filter(item => item.ringing).map(item => item.id);
  for (const id of ids) {
    await chrome.alarms.clear(id);
    delete alarms[id];
  }
  await chrome.storage.local.set({ alarms });
  await syncEffects();
  await Promise.allSettled(ids.map(id => chrome.notifications.clear(id)));
}
chrome.windows.onRemoved.addListener(id => {
  enqueue(async () => {
    const { alertWindowId } = await chrome.storage.session.get('alertWindowId');
    if (id !== alertWindowId) return;
    await chrome.storage.session.remove('alertWindowId');
    // Closing the visible alarm window is an explicit way to silence it.
    await dismissRinging();
  });
});
async function syncEffects() {
  const alarms = Object.values(await getAlarms());
  await chrome.action.setBadgeBackgroundColor({ color: '#e53935' });
  const ringing = alarms.some(item => item.ringing);
  const { language = 'en' } = await chrome.storage.local.get('language');
  await chrome.action.setBadgeText({ text: ringing ? '!' : alarms.length ? String(alarms.length) : '' });
  await chrome.action.setTitle({ title: ringing ? translate(language, 'alarmTitle') : 'Quick Alarm' });
  const playing = alarms.some(item => item.ringing && item.sound);
  const exists = await offscreenExists();
  if (playing && !exists) {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'Repeat alarm audio until the user dismisses the alarm'
    });
  }
  if (playing || exists) {
    await chrome.runtime.sendMessage({ target: 'offscreen', type: 'set-playing', playing });
  }
  if (!ringing) await clearAlertAttention();
}
async function dismiss(id) {
  const alarms = await getAlarms();
  if (!alarms[id]) return;
  await chrome.alarms.clear(id);
  delete alarms[id];
  await chrome.storage.local.set({ alarms });
  // Stop audio before clearing the notification, even if notifications fail.
  await syncEffects();
  await chrome.notifications.clear(id);
}
async function ring(id) {
  const alarms = await getAlarms();
  const item = alarms[id];
  if (!item || item.ringing) return;
  item.ringing = true;
  await chrome.storage.local.set({ alarms });
  const { language = 'en' } = await chrome.storage.local.get('language');
  // Notification failures must not prevent the sound or the popup Stop control.
  try {
    await chrome.notifications.create(id, {
      type: 'basic', iconUrl: 'icons/icon128.png', title: '⏰ Quick Alarm',
      message: item.label || translate(language, 'defaultLabel'),
      buttons: [{ title: translate(language, 'stop') }],
      priority: 2, requireInteraction: true
    });
  } catch (error) { console.error('Notification failed:', error); }
  try { await showAlertWindow(); } catch (error) { console.error('Alarm window failed:', error); }
  await syncEffects();
}
chrome.alarms.onAlarm.addListener(alarm => { enqueue(() => ring(alarm.name)); });
chrome.notifications.onClicked.addListener(id => { enqueue(() => dismiss(id)); });
chrome.notifications.onButtonClicked.addListener(id => { enqueue(() => dismiss(id)); });
chrome.notifications.onClosed.addListener((id, byUser) => {
  if (byUser) enqueue(() => dismiss(id));
});
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== 'background' || sender.id !== chrome.runtime.id) return;
  enqueue(async () => {
    if (message.type === 'add') {
      const { item } = message;
      if (!item || typeof item.id !== 'string' || !item.id.startsWith('alarm_') ||
          !Number.isFinite(item.when) || item.when <= Date.now() ||
          typeof item.label !== 'string' || typeof item.sound !== 'boolean') {
        throw new Error('Invalid alarm.');
      }
      const alarms = await getAlarms();
      alarms[item.id] = { id: item.id, when: item.when, label: item.label.slice(0, 80), sound: item.sound };
      await chrome.storage.local.set({ alarms });
      try {
        await chrome.alarms.create(item.id, { when: item.when });
      } catch (error) {
        delete alarms[item.id];
        await chrome.storage.local.set({ alarms });
        throw error;
      }
      await syncEffects();
    } else if (message.type === 'dismiss') {
      await dismiss(message.id);
    } else if (message.type === 'dismiss-ringing') {
      await dismissRinging();
    } else if (message.type === 'show-alert') {
      if (Object.values(await getAlarms()).some(item => item.ringing)) await showAlertWindow({ focus: true });
    } else { throw new Error('Unknown alarm operation.'); }
  }).then(() => respond({ ok: true }), error => respond({ ok: false, error: error.message }));
  return true;
});
// Recover persisted alarms after browser restart or extension reload.
async function restore(showWindow = false) {
  const alarms = await getAlarms();
  for (const item of Object.values(alarms)) {
    if (item.ringing) continue;
    if (item.when <= Date.now()) await ring(item.id);
    else if (!(await chrome.alarms.get(item.id))) {
      // Chrome may retain this schedule across worker restarts. Preserve it.
      await chrome.alarms.create(item.id, { when: item.when });
    }
  }
  if (showWindow && Object.values(await getAlarms()).some(item => item.ringing)) {
    try { await showAlertWindow(); } catch (error) { console.error('Alarm window failed:', error); }
  }
  await syncEffects();
}
chrome.runtime.onStartup.addListener(() => { enqueue(() => restore(true)); });
chrome.runtime.onInstalled.addListener(() => { enqueue(() => restore(true)); });
enqueue(restore);
