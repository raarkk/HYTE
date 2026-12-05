// Dedicated Web Worker for drift-free high-precision lyric synchronization
// Eliminates main-thread UI/TV jank by running monotonic performance.now() interpolation off-thread.

let baseTimeSec = 0;
let basePerfMs = 0;
let playing = false;
let durationSec = 0;
let playbackRate = 1.0;
let tickInterval = null;

function emitTick() {
  if (!playing) {
    self.postMessage({ type: 'tick', time: baseTimeSec });
    return;
  }
  const elapsedSec = ((performance.now() - basePerfMs) / 1000) * playbackRate;
  let interpolated = baseTimeSec + Math.max(0, elapsedSec);
  if (durationSec > 0 && interpolated > durationSec) {
    interpolated = durationSec;
  }
  self.postMessage({ type: 'tick', time: Number(interpolated.toFixed(3)) });
}

function startTicker() {
  if (tickInterval !== null) return;
  tickInterval = setInterval(emitTick, 50);
}

function stopTicker() {
  if (tickInterval !== null) {
    clearInterval(tickInterval);
    tickInterval = null;
  }
}

self.onmessage = function (e) {
  const msg = e.data || {};
  if (msg.type === 'sync') {
    const incomingTime = typeof msg.time === 'number' && Number.isFinite(msg.time) ? msg.time : 0;
    const incomingDur = typeof msg.duration === 'number' && Number.isFinite(msg.duration) ? msg.duration : 0;
    const incomingRate =
      typeof msg.playbackRate === 'number' && Number.isFinite(msg.playbackRate)
        ? Math.max(0.5, Math.min(2.0, msg.playbackRate))
        : 1.0;
    const incomingPlaying = Boolean(msg.isPlaying);

    baseTimeSec = Math.max(0, incomingTime);
    basePerfMs = performance.now();
    durationSec = incomingDur;
    playbackRate = incomingRate;
    playing = incomingPlaying;

    if (playing) {
      startTicker();
      emitTick();
    } else {
      stopTicker();
      emitTick();
    }
  } else if (msg.type === 'stop') {
    playing = false;
    stopTicker();
  }
};
