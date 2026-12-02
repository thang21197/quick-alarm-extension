const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const event = () => ({ addListener(fn) { this.listener = fn; } });
async function worker(initial = {}, existingAlarms = []) {
  let state = structuredClone(initial);
  let offscreen = false;
  const notifications = [];
  const audio = [];
  const scheduled = new Map(existingAlarms);
  const created = [];
  const session = {};
  const windows = new Map();
  const attention = [];
  let windowSequence = 0;
  const chrome = {
    windows: {
      onRemoved: event(),
      async create(options) { const w = { id: ++windowSequence, ...options }; windows.set(w.id, w); return w; },
      async get(id) { if (!windows.has(id)) throw new Error('No window'); return windows.get(id); },
      async update(id, options) { assert.ok(windows.has(id)); attention.push(options); },
      async remove(id) { windows.delete(id); chrome.windows.onRemoved.listener(id); }
    },
    storage: { session: {
      async get(key) { return { [key]: session[key] }; },
      async set(values) { Object.assign(session, values); },
      async remove(key) { delete session[key]; }
    }, local: {
      async get(key) { return { [key]: structuredClone(state[key]) }; },
      async set(values) { Object.assign(state, structuredClone(values)); }
    } },
    runtime: {
      id: 'test', onMessage: event(), onStartup: event(), onInstalled: event(), getURL: name => `chrome-extension://test/${name}`,
      async getContexts() { return offscreen ? [{}] : []; },
      async sendMessage(message) { audio.push(message.playing); }
    },
    offscreen: { async createDocument() { assert.equal(offscreen, false); offscreen = true; } },
    action: { async setTitle() {}, async setBadgeText() {}, async setBadgeBackgroundColor() {} },
    alarms: {
      onAlarm: event(),
      async get(id) { return scheduled.get(id); },
      async create(id, data) { created.push(id); scheduled.set(id, data); },
      async clear(id) { scheduled.delete(id); }
    },
    notifications: {
      onClicked: event(), onClosed: event(), onButtonClicked: event(),
      async create(id, data) { notifications.push({ id, ...data }); }, async clear() {}
    }
  };
  const context = vm.createContext({ chrome, console });
  context.importScripts = name => vm.runInContext(source(name), context);
  vm.runInContext(source('background.js'), context);
  const idle = () => vm.runInContext('pending', context);
  await idle();
  const request = message => new Promise(resolve => chrome.runtime.onMessage.listener(
    { target: 'background', ...message }, { id: 'test' }, resolve
  ));
  return { chrome, state, notifications, audio, scheduled, created, idle, request, windows, attention };
}
const alarm = (id, sound = true) => ({ id, sound, label: '', when: Date.now() + 60_000 });

test('completed alert closes after 6 seconds and cancels closing for a new ringing alarm', async () => {
  let settings = { alarms: { alarm_a: { ringing: true } }, language: 'en' };
  let timer, closes = 0;
  const element = () => ({
    addEventListener() {}, replaceChildren() {}, append() {}, appendChild() {},
    classList: { toggle() {} }
  });
  const elements = new Map();
  const getElement = key => {
    if (!elements.has(key)) elements.set(key, element());
    return elements.get(key);
  };
  const context = vm.createContext({
    chrome: { storage: {
      local: { async get() { return settings; } }, onChanged: event()
    } },
    document: {
      documentElement: {}, getElementById: getElement, querySelector: getElement,
      querySelectorAll: () => [], createElement: element
    },
    window: { close() { closes++; } },
    setTimeout(fn, ms) { timer = { fn, ms }; return timer; },
    clearTimeout() { timer = undefined; }
  });
  vm.runInContext(source('i18n.js'), context);
  vm.runInContext(source('alert.js'), context);
  await vm.runInContext('render()', context);
  assert.equal(timer, undefined);

  settings.alarms = {};
  await vm.runInContext('render()', context);
  assert.equal(timer.ms, 6000);
  assert.equal(closes, 0);
  const originalTimer = timer;
  settings.language = 'vi';
  await vm.runInContext('render()', context);
  assert.equal(timer, originalTimer, 'rerender does not restart the countdown');
  assert.match(getElement('.hint').textContent, /6 giây/);

  settings.alarms = { alarm_b: { ringing: true } };
  await vm.runInContext('render()', context);
  assert.equal(timer, undefined);
  assert.equal(closes, 0);

  settings.alarms = {};
  await vm.runInContext('render()', context);
  assert.equal(timer.ms, 6000);
  timer.fn();
  assert.equal(closes, 1);
});

test('concurrent alarm additions survive; ringing stays until explicitly stopped', async () => {
  const w = await worker();
  const results = await Promise.all(['alarm_a', 'alarm_b'].map(id => w.request({ type: 'add', item: alarm(id) })));
  assert.ok(results.every(r => r.ok));
  assert.equal(Object.keys(w.state.alarms).length, 2);
  w.chrome.alarms.onAlarm.listener({ name: 'alarm_a' });
  w.chrome.alarms.onAlarm.listener({ name: 'alarm_b' });
  await w.idle();
  assert.equal(w.state.alarms.alarm_a.ringing, true);
  assert.equal(w.notifications[0].message, 'Time is up');
  assert.equal(w.audio.at(-1), true);
  w.chrome.notifications.onClosed.listener('alarm_a', false);
  await w.idle();
  assert.ok(w.state.alarms.alarm_a);
  await w.request({ type: 'dismiss', id: 'alarm_a' });
  assert.equal(w.audio.at(-1), true);
  w.chrome.notifications.onButtonClicked.listener('alarm_b', 0);
  await w.idle();
  assert.equal(w.audio.at(-1), false);
  assert.deepEqual(w.state.alarms, {});
});

test('Vietnamese notifications and silent alarms; notification click dismisses', async () => {
  const w = await worker({ language: 'vi' });
  await w.request({ type: 'add', item: alarm('alarm_silent', false) });
  w.chrome.alarms.onAlarm.listener({ name: 'alarm_silent' });
  await w.idle();
  assert.equal(w.notifications[0].message, 'Hết giờ hẹn');
  assert.equal(w.notifications[0].buttons[0].title, 'Tắt chuông');
  assert.equal(w.audio.includes(true), false);
  w.chrome.notifications.onClicked.listener('alarm_silent');
  await w.idle();
  assert.deepEqual(w.state.alarms, {});
});

test('restore resumes ringing, handles overdue alarms, and schedules future alarms', async () => {
  const w = await worker({ alarms: {
    alarm_ringing: { ...alarm('alarm_ringing'), ringing: true },
    alarm_due: { ...alarm('alarm_due'), when: Date.now() - 1000 },
    alarm_future: alarm('alarm_future')
  } });
  assert.equal(w.state.alarms.alarm_due.ringing, true);
  assert.ok(w.scheduled.has('alarm_future'));
  assert.equal(w.audio.at(-1), true);
});

test('restore preserves existing schedules and only recreates missing alarms', async () => {
  const existing = alarm('alarm_existing');
  const missing = alarm('alarm_missing');
  const savedSchedule = { name: existing.id, scheduledTime: existing.when };
  const w = await worker({ alarms: {
    [existing.id]: existing,
    [missing.id]: missing
  } }, [[existing.id, savedSchedule]]);

  assert.deepEqual(w.created, [missing.id]);
  assert.equal(w.scheduled.get(existing.id), savedSchedule);
  assert.equal(w.scheduled.get(missing.id).when, missing.when);

  // Startup and install can trigger recovery again after worker initialization.
  w.chrome.runtime.onStartup.listener();
  w.chrome.runtime.onInstalled.listener();
  await w.idle();
  assert.deepEqual(w.created, [missing.id]);

  w.scheduled.delete(existing.id);
  w.chrome.runtime.onStartup.listener();
  await w.idle();
  assert.deepEqual(w.created, [missing.id, existing.id]);
  assert.equal(w.scheduled.get(existing.id).when, existing.when);
});

test('notification failure does not prevent alarm audio or dismissal', async () => {
  const w = await worker();
  w.chrome.notifications.create = async () => { throw new Error('Notifications unavailable'); };
  await w.request({ type: 'add', item: alarm('alarm_a') });
  w.chrome.alarms.onAlarm.listener({ name: 'alarm_a' });
  await w.idle();
  assert.equal(w.audio.at(-1), true);
  assert.equal((await w.request({ type: 'dismiss', id: 'alarm_a' })).ok, true);
  assert.equal(w.audio.at(-1), false);
});

test('audio repeats 15-second bursts with 3-second pauses and cancels pending repeats', () => {
  let listener, timer, plays = 0, paused = true;
  class Audio {
    constructor() { this.currentTime = 0; }
    play() { plays++; paused = false; return Promise.resolve(); }
    pause() { paused = true; }
  }
  vm.runInNewContext(source('offscreen.js'), {
    Audio, console,
    chrome: { runtime: { getURL: x => x, onMessage: { addListener(fn) { listener = fn; } } } },
    setTimeout(fn, ms) { timer = { fn, ms }; return timer; },
    clearTimeout() { timer = undefined; }
  });
  const send = playing => listener({ target: 'offscreen', type: 'set-playing', playing }, {}, () => {});
  send(true); send(true);
  assert.equal(plays, 1);
  assert.equal(timer.ms, 15000);
  timer.fn();
  assert.equal(paused, true);
  assert.equal(timer.ms, 3000);
  timer.fn();
  assert.equal(plays, 2);
  send(false);
  assert.equal(paused, true);
  assert.equal(timer, undefined);
  send(true);
  timer.fn();
  send(false);
  assert.equal(timer, undefined);
});


test('one visible window for concurrent alarms; closing it silences only ringing alarms', async () => {
  const w = await worker();
  for (const id of ['alarm_a', 'alarm_b', 'alarm_future']) await w.request({ type: 'add', item: alarm(id) });
  w.chrome.alarms.onAlarm.listener({ name: 'alarm_a' });
  w.chrome.alarms.onAlarm.listener({ name: 'alarm_b' });
  await w.idle();
  assert.equal(w.windows.size, 1);
  assert.ok(w.attention.some(options => options.drawAttention));
  await w.chrome.windows.remove([...w.windows.keys()][0]);
  await w.idle();
  assert.equal(w.audio.at(-1), false);
  assert.deepEqual(Object.keys(w.state.alarms), ['alarm_future']);
  assert.ok(w.scheduled.has('alarm_future'));
});

test('stop-all silences alarms without closing or focusing a Chrome window', async () => {
  const w = await worker();
  await w.request({ type: 'add', item: alarm('alarm_a') });
  w.chrome.alarms.onAlarm.listener({ name: 'alarm_a' });
  await w.idle();
  w.attention.length = 0;
  assert.equal((await w.request({ type: 'dismiss-ringing' })).ok, true);
  await w.idle();
  assert.equal(w.windows.size, 1);
  assert.ok(w.attention.every(options => options.focused === undefined && options.state === undefined));
  assert.equal(w.attention.at(-1).drawAttention, false);
  assert.equal(w.audio.at(-1), false);
});


test('arriving alarms focus their own window; dismissing never focuses another window', async () => {
  const w = await worker();
  for (const id of ['alarm_a', 'alarm_b']) await w.request({ type: 'add', item: alarm(id) });
  w.chrome.alarms.onAlarm.listener({ name: 'alarm_a' });
  await w.idle();
  assert.equal([...w.windows.values()][0].focused, true);
  w.chrome.alarms.onAlarm.listener({ name: 'alarm_b' });
  await w.idle();
  assert.ok(w.attention.some(options => options.focused === true && options.state === 'normal'));
  await w.request({ type: 'show-alert' });
  assert.ok(w.attention.some(options => options.focused === true));
  w.attention.length = 0;
  await w.request({ type: 'dismiss', id: 'alarm_a' });
  await w.request({ type: 'dismiss', id: 'alarm_b' });
  assert.equal(w.windows.size, 1);
  assert.ok(w.attention.every(options => !options.focused && !options.state));
  assert.equal(w.audio.at(-1), false);
});
