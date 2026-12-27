'use strict';
// Timer alarm sounds, made with the Web Audio API (no sound files). Shared by the page (startpage.html)
// and the background sound player (offscreen.html), so both ring the same way.
//
// SquareOneSounds.play(id, { seconds, volume }) starts ringing and returns a stop() function.
// seconds: 0 plays the sound once; otherwise it repeats until that many seconds have passed.
// volume: 0 to 1.
(() => {
  // Each sound schedules one round at time `t` and says how long that round lasts (including a pause).
  function tone(ac, out, t, { freq, type = 'sine', dur = 0.3, attack = 0.01, peak = 1, glideTo = null }) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  // A struck bell: a few out-of-tune partials that fade at different speeds.
  function bell(ac, out, t, freq, dur, peak = 1) {
    [[1, 1], [2.76, 0.45], [5.4, 0.25], [8.93, 0.12]].forEach(([mult, amp], i) => {
      tone(ac, out, t, { freq: freq * mult, dur: dur / (1 + i * 0.6), attack: 0.005, peak: peak * amp });
    });
  }

  const SOUNDS = [
    {
      id: 'chime', name: 'Chime',
      round(ac, out, t) {
        bell(ac, out, t, 1318.5, 1.4, 0.5);
        bell(ac, out, t + 0.35, 1046.5, 1.6, 0.5);
        return 2;
      },
    },
    {
      id: 'beeps', name: 'Digital alarm',
      round(ac, out, t) {
        for (let i = 0; i < 4; i++) tone(ac, out, t + i * 0.14, { freq: 2000, type: 'square', dur: 0.08, attack: 0.005, peak: 0.75 });
        return 1;
      },
    },
    {
      id: 'bell', name: 'Bell',
      round(ac, out, t) {
        bell(ac, out, t, 660, 2.8, 0.55);
        return 2.5;
      },
    },
    {
      id: 'rise', name: 'Gentle rise',
      round(ac, out, t) {
        [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(ac, out, t + i * 0.18, { freq: f, type: 'triangle', dur: 0.5, attack: 0.03, peak: 0.85 }));
        return 1.8;
      },
    },
    {
      id: 'buzzer', name: 'Buzzer',
      round(ac, out, t) {
        tone(ac, out, t, { freq: 180, type: 'sawtooth', dur: 0.7, attack: 0.01, peak: 0.8 });
        return 1.1;
      },
    },
    {
      id: 'siren', name: 'Siren',
      round(ac, out, t) {
        tone(ac, out, t, { freq: 600, type: 'triangle', dur: 0.6, attack: 0.02, peak: 0.85, glideTo: 1200 });
        tone(ac, out, t + 0.6, { freq: 1200, type: 'triangle', dur: 0.6, attack: 0.02, peak: 0.85, glideTo: 600 });
        return 1.25;
      },
    },
  ];

  function play(id, { seconds = 0, volume = 0.8 } = {}) {
    const sound = SOUNDS.find((s) => s.id === id) || SOUNDS[0];
    let ac;
    try { ac = new AudioContext(); } catch (e) { return () => {}; }
    const out = ac.createGain();
    out.gain.value = Math.max(0, Math.min(1, volume));
    // A limiter, so overlapping notes never clip into distortion.
    const limit = ac.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.1;
    out.connect(limit).connect(ac.destination);
    const start = ac.currentTime + 0.05;
    const end = start + Math.max(0, seconds);
    let next = start;
    let stopped = false;
    // Schedule rounds a little ahead of time; a timer keeps adding more until the length is reached.
    const fill = () => {
      while (!stopped && next < ac.currentTime + 1.5 && (next === start || next < end)) {
        next += sound.round(ac, out, next);
      }
    };
    fill();
    const loop = setInterval(fill, 400);
    const total = (Math.max(next, end) - start + 3) * 1000;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearInterval(loop);
      clearTimeout(closer);
      out.gain.setTargetAtTime(0, ac.currentTime, 0.03);
      setTimeout(() => ac.close().catch(() => {}), 200);
      if (stop.onend) stop.onend();
    };
    const closer = setTimeout(stop, seconds ? (seconds + 2) * 1000 : total);
    stop.ctx = ac;
    return stop;
  }

  // Whether this page may play sound right now. Browsers (Brave especially) keep audio "suspended" until
  // the page has been clicked; this resolves to true once the sound is really playing.
  async function canPlay(stop, wait = 400) {
    const ac = stop && stop.ctx;
    if (!ac) return false;
    if (ac.state !== 'running') { try { await Promise.race([ac.resume(), new Promise((r) => setTimeout(r, wait))]); } catch (e) { /* blocked */ } }
    return ac.state === 'running';
  }

  self.SquareOneSounds = { list: SOUNDS.map(({ id, name }) => ({ id, name })), play, canPlay };
})();
