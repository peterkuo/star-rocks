'use strict';

(function (root) {
  let ctx = null;
  let muted = false;
  let unlocked = false;
  let bgmTimer = 0;
  let bgmStep = 0;
  // Classic 1979 vector arcade 2-note deep pulse heartbeat
  const PULSE = [92, 78];

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof AudioContext !== 'undefined') {
      try { ctx = new AudioContext(); } catch { return null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type = 'square', gainVal = 0.06, endFreq = null, delay = 0) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(35, endFreq), now + dur);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  function startBgm() {
    if (muted || !unlocked || bgmTimer || typeof setInterval !== 'function') return;
    bgmTimer = setInterval(() => {
      if (muted || (typeof document !== 'undefined' && document.hidden)) return;
      const ac = ensureContext();
      if (!ac) return;
      tone(PULSE[bgmStep % 2], 0.11, 'triangle', 0.045, PULSE[bgmStep % 2] * 0.85);
      bgmStep = (bgmStep + 1) % 2;
    }, 380);
  }
  function stopBgm() { if (bgmTimer) clearInterval(bgmTimer); bgmTimer = 0; }

  const api = {
    setMuted(val) { muted = Boolean(val); if (muted) stopBgm(); else if (unlocked) startBgm(); },
    pauseBgm() { stopBgm(); },
    resumeBgm() { if (!muted && unlocked) startBgm(); },
    unlock() { unlocked = true; ensureContext(); startBgm(); },
    shoot() { tone(880, 0.06, 'square', 0.045, 220); },
    boom(size) { tone(size === 3 ? 95 : (size === 2 ? 130 : 180), 0.16, 'sawtooth', 0.085, 38); },
    warp() { tone(320, 0.18, 'sine', 0.07, 960); },
    hit() { tone(120, 0.3, 'sawtooth', 0.11, 36); },
    wave() {
      tone(440, 0.08, 'square', 0.06, null, 0);
      tone(660, 0.08, 'square', 0.06, null, 0.09);
      tone(880, 0.15, 'square', 0.07, null, 0.18);
    },
    release() {
      stopBgm();
      if (!ctx) return;
      try {
        if (typeof ctx.close === 'function') ctx.close().catch(() => {});
        else if (typeof ctx.suspend === 'function') ctx.suspend().catch(() => {});
      } catch {}
      ctx = null;
    }
  };

  if (typeof root.addEventListener === 'function') {
    root.addEventListener('pagehide', () => api.release());
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StarRocksAudio = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
