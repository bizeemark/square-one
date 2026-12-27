'use strict';
// Rings with the sound, length and volume bg.js puts in this page's address (offscreen pages can't read
// storage), then tells bg.js it's done so it closes the page. Stopping it anywhere (Stop alarm under the
// clock, the notification) makes bg.js close the page, which stops the sound.
(async () => {
  const q = new URLSearchParams(location.search);
  const stop = SquareOneSounds.play(q.get('tone') || 'chime', {
    seconds: Number(q.get('seconds')) || 0,
    volume: Number(q.get('volume')) || 0.8,
  });
  stop.onend = () => chrome.runtime.sendMessage({ type: 'ring-done' }).catch(() => {});
  self.player = stop; // for checking from the extension's console: player.ctx.state should be 'running'
  // If the browser won't let this hidden page play sound, tell bg.js (it notes it on the notification).
  if (!(await SquareOneSounds.canPlay(stop, 800))) chrome.runtime.sendMessage({ type: 'player-blocked' }).catch(() => {});
})();
