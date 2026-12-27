'use strict';
// Shared by the page (app.js) and the background script (bg.js): the saved clock state, and what
// happens when the countdown timer or the alarm clock goes off.
//
// Saved in storage as squareone_clock:
//   mode    which one the clock shows: 'clock' | 'timer' | 'stopwatch' | 'alarm'
//   timer   { dur, end, left, done }  end = when it runs out (while running); left = what's left (paused)
//   sw      { start, acc }            start = when it was last started; acc = time counted before that
//   alarm   { time: 'HH:MM', on, daily, at, snoozed }   at = the next moment it goes off
//   ring    { until, what, by }       ringing until this moment, for 'timer' or 'alarm' (0 = quiet);
//                                     by = 'tab' once an open tab has taken over the ringing
//   rev     a random tag for each save, so a tab can ignore the echo of its own saves
(() => {
  const SNOOZE_MIN = 10;

  const defaults = () => ({
    mode: 'clock',
    timer: { dur: 25 * 60000, end: null, left: 25 * 60000, done: false },
    sw: { start: null, acc: 0 },
    alarm: { time: '07:00', on: false, daily: false, at: null, snoozed: false },
    ring: { until: 0, what: null, by: null },
    rev: '',
  });

  // Fills in anything missing (older saves, or a first run).
  function normalize(d) {
    const b = defaults();
    if (!d || typeof d !== 'object') return b;
    return {
      ...b, ...d,
      timer: { ...b.timer, ...(d.timer || {}) },
      sw: { ...b.sw, ...(d.sw || {}) },
      alarm: { ...b.alarm, ...(d.alarm || {}) },
      ring: { ...b.ring, ...(d.ring || {}) },
    };
  }

  // The next time the clock reads HH:MM, after `now`.
  function nextAt(time, now = Date.now()) {
    const [h, m] = String(time).split(':').map(Number);
    const d = new Date(now);
    d.setHours(h || 0, m || 0, 0, 0);
    if (d.getTime() <= now) d.setDate(d.getDate() + 1);
    return d.getTime();
  }

  // 1:05:09, 25:00, 0:07
  function fmtSpan(ms) {
    const t = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  }
  // "7:30 AM" or "07:30", for the alarm.
  function fmtTime(time, h24) {
    const [h, m] = String(time).split(':').map(Number);
    const d = new Date(2000, 0, 1, h || 0, m || 0);
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: !h24 });
  }

  const ringSeconds = (st) => Math.max(0, Math.min(600, Number(st && st.timerRing) || 0));
  const soundOn = (st) => !st || st.timerSound !== false;

  // What is due right now: 'timer', 'alarm', or null.
  function due(c, now = Date.now()) {
    if (c.timer.end && c.timer.end <= now + 1000) return 'timer';
    if (c.alarm.on && c.alarm.at && c.alarm.at <= now + 1000) return 'alarm';
    return null;
  }

  // Marks whatever is due as gone off and starts it ringing. Returns the new state and what went off
  // (with the text for a notification), or null if nothing was due.
  function fire(c, st, now = Date.now()) {
    const what = due(c, now);
    if (!what) return null;
    c = normalize(JSON.parse(JSON.stringify(c)));
    let title, message;
    if (what === 'timer') {
      c.timer = { ...c.timer, end: null, left: 0, done: true };
      title = "Time's up";
      message = `Your ${fmtSpan(c.timer.dur)} timer has finished.`;
    } else {
      const a = c.alarm;
      // A daily alarm moves on to tomorrow; a one-time alarm turns itself off.
      c.alarm = a.daily ? { ...a, at: nextAt(a.time, now + 60000), snoozed: false } : { ...a, on: false, at: null, snoozed: false };
      title = 'Alarm';
      message = `It's ${fmtTime(a.time, st && st.clock24)}.`;
    }
    c.mode = what;
    c.ring = { until: soundOn(st) ? now + (ringSeconds(st) || 3) * 1000 : 0, what, by: null };
    c.rev = Math.random().toString(36).slice(2);
    return { clk: c, what, title, message };
  }

  // Snooze: the alarm goes off again in 10 minutes (a daily alarm then carries on as usual).
  function snooze(c, now = Date.now()) {
    c = normalize(JSON.parse(JSON.stringify(c)));
    c.alarm = { ...c.alarm, on: true, at: now + SNOOZE_MIN * 60000, snoozed: true };
    c.ring = { until: 0, what: null, by: null };
    c.rev = Math.random().toString(36).slice(2);
    return c;
  }

  self.SquareOneClock = { defaults, normalize, nextAt, fmtSpan, fmtTime, ringSeconds, soundOn, due, fire, snooze, SNOOZE_MIN };
})();
