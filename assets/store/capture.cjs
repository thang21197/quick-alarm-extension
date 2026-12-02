// Run against an isolated Chrome dev profile: node assets/store/capture.cjs
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const endpoint = 'http://127.0.0.1:9236';
const out = __dirname;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let sequence = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    const job = pending.get(message.id);
    if (job) { pending.delete(message.id); message.error ? job.reject(message.error) : job.resolve(message.result); }
  };
  return {
    close: () => socket.close(),
    send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
  };
}
async function evaluate(client, expression) {
  const reply = await client.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (reply.exceptionDetails) throw new Error(JSON.stringify(reply.exceptionDetails));
  return reply.result.value;
}
async function newPage(url) {
  const target = await (await fetch(endpoint + '/json/new?' + encodeURIComponent(url), { method: 'PUT' })).json();
  const client = await connect(target.webSocketDebuggerUrl);
  await client.send('Page.enable');
  return { target, client };
}
async function viewport(client, width, height, scale = 1) {
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
}
async function screenshot(client, name, format = 'png') {
  const result = await client.send('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality: 95 } : {}), captureBeyondViewport: false });
  await fs.writeFile(path.join(out, name), Buffer.from(result.data, 'base64'));
}
async function dataImage(file) { return 'data:image/png;base64,' + (await fs.readFile(file)).toString('base64'); }
async function main() {
  if (!process.argv.includes('--render-only')) {
  const targets = await (await fetch(endpoint + '/json/list')).json();
  const worker = targets.find(target => target.url.endsWith('/background.js') && target.url.startsWith('chrome-extension://'));
  const base = worker ? worker.url.replace('background.js', '') : 'chrome-extension://aoboegggegpjgpkcfgcbfmophmnakpmk/';
  const popup = await newPage(base + 'popup.html');
  await delay(500);
  assert.equal(await evaluate(popup.client, 'typeof chrome.storage'), 'object', 'Extension must be loaded');
  const previous = await evaluate(popup.client, 'chrome.storage.local.get("alarms")');
  assert.equal(Object.keys(previous.alarms || {}).length, 0, 'Use an empty test profile, not personal alarm data');
  await evaluate(popup.client, 'chrome.storage.local.set({language:"en"})');
  const samples = [['alarm_store_focus', 'Finish your focus session', 25], ['alarm_store_water', 'Take a water break', 45]];
  for (const [id, label, minutes] of samples) {
    const response = await evaluate(popup.client, `chrome.runtime.sendMessage({target:'background',type:'add',item:{id:${JSON.stringify(id)},label:${JSON.stringify(label)},when:Date.now()+${minutes}*60000,sound:true}})`);
    assert.equal(response.ok, true);
  }
  await evaluate(popup.client, 'document.getElementById("minutes").value="15"; document.getElementById("label").value="Stretch and reset"');
  await delay(200);
  const popupHeight = await evaluate(popup.client, 'document.body.scrollHeight');
  await viewport(popup.client, 320, popupHeight, 2);
  await screenshot(popup.client, 'source/countdown.png');
  await evaluate(popup.client, `chrome.runtime.sendMessage({target:'background',type:'add',item:{id:'alarm_store_due',label:'Time to stretch and reset',when:Date.now()+1200,sound:false}})`);
  await delay(2600);
  const pages = await (await fetch(endpoint + '/json/list')).json();
  const alertTarget = pages.find(target => target.url === base + 'alert.html');
  assert.ok(alertTarget, 'Alarm window must open');
  const alert = await connect(alertTarget.webSocketDebuggerUrl);
  await viewport(alert, 440, 550, 2);
  await alert.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await delay(200);
  await screenshot(alert, 'source/alarm.png');
  await evaluate(popup.client, "chrome.runtime.sendMessage({target:'background',type:'dismiss-ringing'})");
  for (const [id] of samples) await evaluate(popup.client, `chrome.runtime.sendMessage({target:'background',type:'dismiss',id:${JSON.stringify(id)}})`);
  await evaluate(popup.client, 'chrome.storage.session.get("alertWindowId").then(s=>chrome.windows.remove(s.alertWindowId))');
  alert.close();
  popup.client.close();
  await fetch(endpoint + '/json/close/' + popup.target.id);

  }
  const logo = await dataImage(path.resolve(out, '../icon-design/alarm-master.png'));
  const countdown = await dataImage(path.join(out, 'source/countdown.png'));
  const alarm = await dataImage(path.join(out, 'source/alarm.png'));
  const styles = `*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#132c50;background:#eef5ff} .canvas{width:1280px;height:800px;position:relative;overflow:hidden;background:radial-gradient(ellipse at 100% 0%,#d0e8ff 0%,transparent 60%),linear-gradient(135deg,#f4f8ff,#edf4ff)} .brand{position:absolute;left:76px;top:64px;display:flex;align-items:center;gap:14px;font-size:21px;font-weight:700;letter-spacing:-.5px}.brand img{width:54px;height:54px;object-fit:contain}.copy{position:absolute;left:80px;top:215px;width:535px}.eyebrow{color:#1766d3;font-size:15px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin-bottom:22px}h1{font-size:64px;line-height:1.08;letter-spacing:-3px;margin:0 0 26px;font-weight:750}.desc{font-size:23px;line-height:1.55;color:#52677f;max-width:470px;margin:0}.chips{display:flex;gap:10px;margin-top:34px}.chip{font-size:15px;color:#225794;background:#dfeeff;border:1px solid #c9def6;padding:11px 14px;border-radius:24px}.foot{position:absolute;bottom:54px;left:80px;font-size:16px;color:#566d86}.panel{position:absolute;right:94px;top:130px;background:#fff;border:1px solid #d9e5f1;border-radius:20px;overflow:hidden;box-shadow:0 28px 65px #1c457b24}.bar{height:39px;display:flex;align-items:center;gap:6px;padding:0 14px;background:#f8fafc;border-bottom:1px solid #e9edf4}.bar i{width:7px;height:7px;border-radius:50%;background:#c5d1df}.bar span{margin-left:12px;font-size:12px;color:#63758b}.panel img{display:block;width:100%;height:auto}.label{position:absolute;right:98px;bottom:22px;color:#647a92;font-size:13px}`;
  const shell = (title, html, css = styles) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${css}</style></head><body>${html}</body></html>`;
  const brand = `<div class="brand"><img src="${logo}" alt="">Quick Alarm &amp; Reminder</div>`;
  const bar = '<div class="bar"><i></i><i></i><i></i><span>Quick Alarm &amp; Reminder</span></div>';
  const shots = [
    ['01-countdown', shell('Set a timer', `<div class="canvas">${brand}<div class="copy"><div class="eyebrow">A little reminder. A better day.</div><h1>Make time<br>for what matters.</h1><p class="desc">Set a countdown, name your reminder,<br>and get back to your day.</p><div class="chips"><span class="chip">Quick presets</span><span class="chip">Custom reminders</span></div></div><div class="panel" style="width:384px">${bar}<img src="${countdown}" alt="Actual extension countdown interface"></div><div class="foot">Simple timers. Right in Chrome.</div><div class="label">Actual extension interface · Sample reminders</div></div>`),1280,800],
    ['02-alarm', shell('Clear reminders', `<div class="canvas" style="background:radial-gradient(ellipse at 100% 0%,#ffe1c4,transparent 65%),#fff9f2">${brand}<div class="copy" style="width:480px;top:225px"><div class="eyebrow" style="color:#af4c29">Know what is ringing.</div><h1>Your reminder.<br>Front and center.</h1><p class="desc">A clear alarm window.<br>Your message. An easy way to stop.</p><div class="chips"><span class="chip" style="background:#ffe8d6;color:#984622;border-color:#f2cfb4">Stop one or stop all</span></div></div><div class="panel" style="width:440px;right:64px;top:100px;background:#fff8ee">${bar}<img src="${alarm}" alt="Actual extension alarm window"></div><div class="foot">Optional repeating sound. English &amp; Vietnamese.</div></div>`),1280,800],
    ['03-small-promo', shell('Quick Alarm & Reminder', `<div class="tile"><div class="tag">TIMERS &amp; REMINDERS</div><h1>Quick Alarm<br><span>&amp; Reminder</span></h1><p>Simple timers.<br>Timely reminders.</p><img src="${logo}" alt="Alarm clock"><div class="bottom">Made for your everyday moments.</div></div>`, `*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#13345b}.tile{width:440px;height:280px;position:relative;overflow:hidden;background:radial-gradient(circle at 100% 0%,#cbe7ff,transparent 70%),#edf5ff;padding:28px}.tag{font-size:10px;font-weight:700;letter-spacing:1.7px;color:#1e66bd}h1{font-size:33px;line-height:1.12;letter-spacing:-1.2px;margin:18px 0 14px}h1 span{font-size:27px}p{font-size:16px;line-height:1.45;color:#506780;margin:0}.tile img{position:absolute;width:158px;height:158px;object-fit:contain;right:13px;top:57px}.bottom{position:absolute;left:28px;bottom:23px;font-size:11px;color:#47668c}`),440,280]
  ];
  const design = await newPage('about:blank');
  for (const [name, html, width, height] of shots) {
    await fs.writeFile(path.join(out, name + '.html'), html);
    await viewport(design.client, width, height);
    const tree = await design.client.send('Page.getFrameTree');
    await design.client.send('Page.setDocumentContent', { frameId: tree.frameTree.frame.id, html });
    await evaluate(design.client, 'Promise.all(Array.from(document.images, img => img.decode()))');
    await screenshot(design.client, name + '.jpg', 'jpeg');
    console.log(`Created ${name}.jpg (${width}x${height})`);
  }
  design.client.close();
  await fetch(endpoint + '/json/close/' + design.target.id);
}
main().catch(error => { console.error(error); process.exit(1); });
