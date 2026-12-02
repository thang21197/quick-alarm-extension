const audio = new Audio(chrome.runtime.getURL('sounds/beep.wav'));
audio.volume = 1;
audio.loop = true;
const RING_MS = 15_000;
const PAUSE_MS = 3_000;
let playing = false;
let timer;

function ringCycle() {
  if (!playing) return;
  audio.currentTime = 0;
  audio.play().catch(error => console.error('Alarm audio failed:', error));
  timer = setTimeout(() => {
    audio.pause();
    audio.currentTime = 0;
    if (playing) timer = setTimeout(ringCycle, PAUSE_MS);
  }, RING_MS);
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== 'offscreen' || message.type !== 'set-playing') return;
  if (message.playing && !playing) {
    playing = true;
    ringCycle();
  } else if (!message.playing) {
    playing = false;
    clearTimeout(timer);
    audio.pause();
    audio.currentTime = 0;
  }
  respond({ ok: true });
});
