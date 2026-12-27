'use strict';
// Background script: rings the countdown timer and the alarm clock, with a notification, whether or not
// a Square One tab is open. The page saves when each one is due (squareone_clock in storage); this script
// keeps a browser alarm set for each, sets them again when the browser starts, and plays the sound in a
// hidden "offscreen" page (a background script can't play audio itself).
importScripts('clockcore.js');
const C = self.SquareOneClock;
const CLOCK_KEY = 'squareone_clock';
const ALARMS = { timer: 'squareone-timer', alarm: 'squareone-alarm' };

const readClock = async () => C.normalize((await chrome.storage.local.get(CLOCK_KEY))[CLOCK_KEY]);
const readSettings = async () => ((await chrome.storage.local.get('squareone')).squareone || {}).settings || {};

// One browser alarm for the timer's end and one for the alarm clock. Something already past (it came
// due while the browser was closed) goes off right away.
async function syncAlarms(c) {
  c = C.normalize(c);
  const want = { timer: c.timer.end, alarm: c.alarm.on ? c.alarm.at : null };
  for (const [k, name] of Object.entries(ALARMS)) {
    const cur = await chrome.alarms.get(name);
    const when = want[k] ? Math.max(want[k], Date.now() + 500) : null;
    if (!when) { if (cur) await chrome.alarms.clear(name); continue; }
    if (!cur || Math.abs(cur.scheduledTime - when) > 500) chrome.alarms.create(name, { when });
  }
}

async function hasPlayer() {
  return (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;
}
// Stopping can be asked for twice at once (the notification and the storage change it causes), so a
// player that is already gone is fine.
async function stopRinging() {
  try { if (await hasPlayer()) await chrome.offscreen.closeDocument(); } catch (e) { /* already closed */ }
}
// Returns false if the browser wouldn't open the player (then the notification says so).
// The player page can't read storage (offscreen pages only get chrome.runtime), so it gets the sound
// settings in its address.
async function startRinging(st) {
  await stopRinging();
  const q = new URLSearchParams({ tone: st.timerTone || 'chime', seconds: C.ringSeconds(st), volume: (Number(st.timerVolume) || 80) / 100 });
  try {
    await chrome.offscreen.createDocument({ url: 'offscreen.html?' + q, reasons: ['AUDIO_PLAYBACK'], justification: 'Plays the timer and alarm clock sound' });
    return true;
  } catch (e) {
    console.error('Square One: could not open the alarm sound player:', e);
    return hasPlayer();
  }
}
const BLOCKED_NOTE = 'No sound: the browser blocked it here. Keep a Square One tab open that you have clicked in, and it will ring there.';

// Sets off whatever is due: saves it as gone off, shows the notification and starts the sound.
let firing = Promise.resolve();
function fireDue() {
  firing = firing.then(async () => {
    const st = await readSettings();
    const r = C.fire(await readClock(), st);
    if (!r) return;
    await chrome.storage.local.set({ [CLOCK_KEY]: r.clk });
    const buttons = [];
    if (r.clk.ring.until) buttons.push({ title: 'Stop alarm' });
    if (r.what === 'alarm') buttons.push({ title: `Snooze ${C.SNOOZE_MIN} min` });
    chrome.notifications.create(ALARMS[r.what], {
      type: 'basic', iconUrl: 'icons/icon128.png', title: r.title, message: r.message,
      buttons, requireInteraction: true, priority: 2,
    });
    if (!r.clk.ring.until) return;
    // First choice: a Square One tab you're looking at (and have clicked in) sees the saved state and
    // rings, marking ring.by = 'tab'. Give it a moment; if none has, the hidden player rings.
    await new Promise((ok) => setTimeout(ok, 900));
    const now = await readClock();
    if (!now.ring.until || now.ring.by) return;
    if (!(await startRinging(st))) chrome.notifications.update(ALARMS[r.what], { contextMessage: BLOCKED_NOTE });
  }).catch((e) => console.error(e));
  return firing;
}

chrome.alarms.onAlarm.addListener((a) => { if (Object.values(ALARMS).includes(a.name)) fireDue(); });
// A tab you're looking at noticed something is due (a browser alarm can run a moment late).
chrome.runtime.onMessage.addListener((msg) => {
  if (!msg) return;
  if (msg.type === 'clock-due') fireDue();
  // The player finished ringing on its own.
  if (msg.type === 'ring-done') silence();
  // A tab took the ringing but couldn't play sound after all.
  if (msg.type === 'clock-ring-free') {
    Promise.all([readClock(), readSettings()]).then(([c, st]) => { if (c.ring.until > Date.now() && !c.ring.by) startRinging(st); });
  }
  // The hidden player wasn't allowed to play sound: say so on the notification, with what to do.
  if (msg.type === 'player-blocked') {
    readClock().then((c) => {
      const id = ALARMS[c.ring.what || 'timer'];
      chrome.notifications.update(id, { contextMessage: BLOCKED_NOTE });
    });
  }
});

// A tile marked "reuse open tab": switch to a tab already on that site, if there is one.
// The page opens the address itself when no tab matches, so this only answers found / not found.
function sameSpot(tabUrl, target) {
  try {
    const t = new URL(tabUrl);
    if (target.pathname === '/') return t.origin === target.origin;
    return tabUrl.startsWith(target.origin + target.pathname);
  } catch { return false; }
}
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'focus-open-tab') return;
  (async () => {
    let target;
    try { target = new URL(msg.url); } catch { return sendResponse({ found: false }); }
    const tabs = await chrome.tabs.query({});
    const match = tabs.find((t) => t.url && sameSpot(t.url, target));
    if (!match) return sendResponse({ found: false });
    await chrome.tabs.update(match.id, { active: true });
    await chrome.windows.update(match.windowId, { focused: true });
    sendResponse({ found: true });
    // "Then close Square One": the tab that sent this is the Square One page, so close it.
    if (msg.closeSelf && sender && sender.tab) chrome.tabs.remove(sender.tab.id);
  })().catch(() => sendResponse({ found: false }));
  return true; // answers after the async work
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[CLOCK_KEY]) return;
  const c = C.normalize(changes[CLOCK_KEY].newValue);
  syncAlarms(c);
  // Stopped from a tab or the notification, reset, or finished ringing.
  if (!c.ring.until) stopRinging();
});
chrome.runtime.onStartup.addListener(async () => syncAlarms(await readClock()));
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  // A fresh install (not an update) turns on the page's one-time tip about hiding the browser's footer.
  if (reason === 'install') await chrome.storage.local.set({ squareone_footer_tip: { show: true, views: 0 } });
  syncAlarms(await readClock());
});

async function silence() {
  const c = await readClock();
  if (c.ring.until) {
    c.ring = { until: 0, what: null, by: null };
    c.rev = Math.random().toString(36).slice(2);
    await chrome.storage.local.set({ [CLOCK_KEY]: c });
  }
  await stopRinging();
}
async function snooze() {
  await chrome.storage.local.set({ [CLOCK_KEY]: C.snooze(await readClock()) });
  await stopRinging();
}

const isOurs = (id) => Object.values(ALARMS).includes(id);
chrome.notifications.onButtonClicked.addListener((id, i) => {
  if (!isOurs(id)) return;
  chrome.notifications.clear(id);
  // Buttons: [Stop alarm] [Snooze] when there's sound; just [Snooze] for a silent alarm clock.
  readSettings().then((st) => {
    const snoozeIndex = C.soundOn(st) ? 1 : 0;
    if (id === ALARMS.alarm && i === snoozeIndex) snooze(); else silence();
  });
});
chrome.notifications.onClosed.addListener((id, byUser) => { if (isOurs(id) && byUser) silence(); });
// Clicking the notification itself stops the sound and opens a new tab showing the clock.
chrome.notifications.onClicked.addListener((id) => {
  if (!isOurs(id)) return;
  silence();
  chrome.notifications.clear(id);
  chrome.tabs.create({});
});
