'use strict';

(function () {
  const E = window.StarRocksEngine;
  const A = window.StarRocksAudio;
  const STORE_KEY = 'star_rocks_v1';
  const LANG_KEY = 'star_rocks_lang';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const playCol = document.getElementById('playCol');
  const DIALOG = document.querySelector('dialog');
  const TOAST = document.getElementById('toast');
  const OVERLAY = document.getElementById('resultOverlay');

  const els = {
    version: document.getElementById('version'),
    activeVersion: document.getElementById('activeVersion'),
    scoreVal: document.getElementById('scoreVal'),
    bestVal: document.getElementById('bestVal'),
    waveVal: document.getElementById('waveVal'),
    livesVal: document.getElementById('livesVal'),
    mScore: document.getElementById('mScore'),
    mBest: document.getElementById('mBest'),
    mWave: document.getElementById('mWave'),
    mLives: document.getElementById('mLives'),
    btnLeft: document.getElementById('btnLeft'),
    btnRight: document.getElementById('btnRight'),
    btnThrust: document.getElementById('btnThrust'),
    btnFire: document.getElementById('btnFire'),
    btnWarp: document.getElementById('btnWarp'),
    warpBtn: document.getElementById('warpBtn'),
    fullscreenBtn: document.getElementById('fullscreenBtn'),
    fsExitBtn: document.getElementById('fsExitBtn'),
    restartBtn: document.getElementById('restartBtn'),
    mRestartBtn: document.getElementById('mRestartBtn'),
    themeBtn: document.getElementById('themeBtn'),
    mThemeBtn: document.getElementById('mThemeBtn'),
    soundBtn: document.getElementById('soundBtn'),
    mSoundBtn: document.getElementById('mSoundBtn'),
    shareBtn: document.getElementById('shareBtn'),
    mShareBtn: document.getElementById('mShareBtn'),
    help: document.getElementById('help'),
    mHelpBtn: document.getElementById('mHelpBtn'),
    closeHelp: document.getElementById('close'),
    language: document.getElementById('language'),
    feedback: document.getElementById('feedback'),
    overlayTitle: document.getElementById('overlayTitle'),
    overlayDesc: document.getElementById('overlayDesc'),
    overlayPrimaryBtn: document.getElementById('overlayPrimaryBtn'),
    overlayShareBtn: document.getElementById('overlayShareBtn')
  };

  let curLang = 'zh-TW';
  let bestScore = 0;
  let theme = 'vec';
  let muted = false;
  let state = E.createInitialState({ wave: 1 });
  let lastTs = 0;
  let acc = 0;
  let toastTimer = 0;

  const input = { left: false, right: false, thrust: false, fire: false };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (typeof d.best === 'number') bestScore = d.best;
        if (d.theme === 'geo' || d.theme === 'vec') theme = d.theme;
        if (typeof d.muted === 'boolean') muted = d.muted;
      }
    } catch {}
    document.body.dataset.theme = theme;
    A.setMuted(muted);
  }

  function savePrefs() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ best: bestScore, theme, muted })); } catch {}
  }

  function detectLang() {
    const qs = new URLSearchParams(location.search).get('lang');
    if (qs && messages[qs]) return qs;
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved && saved !== 'auto' && messages[saved]) return saved;
    } catch {}
    const nav = (navigator.language || 'en').toLowerCase();
    if (nav.startsWith('zh-tw') || nav.startsWith('zh-hk') || nav.startsWith('zh-hant')) return 'zh-TW';
    if (nav.startsWith('zh')) return 'zh-CN';
    const base = nav.split('-')[0];
    return messages[base] ? base : 'en';
  }

  function t(key) {
    return (messages[curLang] && messages[curLang][key]) || (messages.en && messages.en[key]) || '';
  }

  function showToast(msg) {
    TOAST.textContent = msg;
    try {
      if (typeof TOAST.showPopover === 'function') {
        if (TOAST.matches(':popover-open')) TOAST.hidePopover();
        TOAST.showPopover();
      }
    } catch {}
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      try { if (typeof TOAST.hidePopover === 'function' && TOAST.matches(':popover-open')) TOAST.hidePopover(); } catch {}
    }, 2000);
  }

  function applyI18n() {
    document.documentElement.lang = curLang;
    document.documentElement.dir = curLang === 'ar' ? 'rtl' : 'ltr';
    const title = t('appTitle');
    document.title = title === 'Star Rocks' ? title : `${title} — Star Rocks`;
    document.querySelectorAll('[data-text]').forEach((node) => {
      const key = node.getAttribute('data-text');
      if (key) node.textContent = t(key);
    });
    if (els.feedback) {
      els.feedback.href = `https://peterkuo.github.io/webApps/feedback/?app=star-rocks&lang=${encodeURIComponent(curLang)}`;
    }
    const more = document.getElementById('moreApps');
    if (more) more.setAttribute('aria-label', t('moreAppsAria'));
    updateSoundLabels();
    updateFullscreenLabel();
    if (els.language && els.language.options.length > 0) {
      els.language.options[0].textContent = `${t('auto')} (${messages[curLang].name})`;
    }
    syncOverlayText();
  }

  function initLanguageAndDialog() {
    const ver = (typeof RELEASE === 'string' && RELEASE) ? RELEASE : 'v001';
    if (els.version) els.version.textContent = ver;
    if (els.activeVersion) els.activeVersion.textContent = ver;

    if (els.language) {
      els.language.innerHTML = '';
      const autoOpt = document.createElement('option');
      autoOpt.value = 'auto';
      autoOpt.textContent = t('auto');
      els.language.appendChild(autoOpt);
      Object.keys(messages).forEach((code) => {
        const opt = document.createElement('option');
        opt.value = code;
        opt.textContent = messages[code].name || code;
        els.language.appendChild(opt);
      });
      let saved = 'auto';
      try { saved = localStorage.getItem(LANG_KEY) || 'auto'; } catch {}
      curLang = detectLang();
      els.language.value = (saved !== 'auto' && messages[saved]) ? saved : 'auto';
      els.language.addEventListener('change', () => {
        const val = els.language.value;
        try { localStorage.setItem(LANG_KEY, val); } catch {}
        curLang = val === 'auto' ? detectLang() : val;
        applyI18n();
      });
    } else {
      curLang = detectLang();
    }

    applyI18n();

    const openHelp = () => {
      resetInput();
      A.pauseBgm();
      if (DIALOG && typeof DIALOG.showModal === 'function' && !DIALOG.open) DIALOG.showModal();
    };
    els.help.addEventListener('click', openHelp);
    els.mHelpBtn.addEventListener('click', openHelp);
    els.closeHelp.addEventListener('click', () => { if (DIALOG && DIALOG.open) DIALOG.close(); });
    DIALOG.addEventListener('click', (e) => { if (e.target === DIALOG) DIALOG.close(); });
    DIALOG.addEventListener('close', () => { A.resumeBgm(); });
  }

  function updateSoundLabels() {
    els.soundBtn.textContent = muted ? t('soundOff') : t('soundOn');
    els.mSoundBtn.textContent = muted ? '🔇' : '🔊';
  }

  function updateFullscreenLabel() {
    const supported = Boolean(document.fullscreenEnabled && playCol && typeof playCol.requestFullscreen === 'function');
    if (els.fullscreenBtn) {
      els.fullscreenBtn.hidden = !supported;
      els.fullscreenBtn.textContent = document.fullscreenElement ? t('exitFullscreen') : t('fullscreen');
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenEnabled || !playCol) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else playCol.requestFullscreen().catch(() => {});
  }

  function resetInput() {
    input.left = false;
    input.right = false;
    input.thrust = false;
    input.fire = false;
  }

  function syncHud() {
    if (state.score > bestScore) {
      bestScore = state.score;
      savePrefs();
    }
    els.scoreVal.textContent = String(state.score);
    els.bestVal.textContent = String(bestScore);
    els.waveVal.textContent = String(state.wave);
    els.livesVal.textContent = String(state.lives);
    els.mScore.textContent = String(state.score);
    els.mBest.textContent = String(bestScore);
    els.mWave.textContent = String(state.wave);
    els.mLives.textContent = String(state.lives);
  }

  function syncOverlayText() {
    if (state.status === 'gameover') {
      els.overlayTitle.textContent = t('gameOverTitle');
      els.overlayDesc.textContent = `${t('waveLabel')} ${state.wave} · ${t('scoreLabel')} ${state.score} · ${t('bestLabel')} ${bestScore}`;
      OVERLAY.hidden = false;
    } else {
      OVERLAY.hidden = true;
    }
  }

  function restartGame() {
    A.unlock();
    state = E.createInitialState({ wave: 1 });
    resetInput();
    syncHud();
    syncOverlayText();
  }

  function doWarp() {
    A.unlock();
    if (E.triggerWarp(state)) A.warp();
  }

  async function doShare() {
    const shareText = `${t('appTitle')} — ${t('waveLabel')} ${state.wave} | ${t('scoreLabel')} ${state.score} (${t('bestLabel')} ${bestScore})`;
    const shareUrl = location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: t('appTitle'), text: shareText, url: shareUrl });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const payload = `${shareText}\n${shareUrl}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(payload);
        showToast(t('shareCopied'));
        return;
      } catch {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = payload;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(ok ? t('shareCopied') : t('shareFailed'));
    } catch {
      showToast(t('shareFailed'));
    }
  }

  function draw() {
    const isGeo = theme === 'geo';
    ctx.fillStyle = isGeo ? '#f8fafc' : '#03050a';
    ctx.fillRect(0, 0, E.W, E.H);

    // Subtle vector grid in geo mode
    if (isGeo) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      for (let x = 40; x < E.W; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, E.H); ctx.stroke();
      }
      for (let y = 40; y < E.H; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(E.W, y); ctx.stroke();
      }
    }

    // Rocks (glowing vector polygons)
    ctx.strokeStyle = isGeo ? '#0f172a' : '#e2f1ff';
    ctx.lineWidth = 2;
    for (const rk of state.rocks) {
      ctx.save();
      ctx.translate(rk.x, rk.y);
      ctx.rotate(rk.rot);
      ctx.beginPath();
      rk.verts.forEach((v, idx) => {
        if (idx === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Bullets
    ctx.fillStyle = isGeo ? '#0284c7' : '#38bdf8';
    for (const b of state.bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sparks
    ctx.fillStyle = isGeo ? '#ea580c' : '#fbbf24';
    for (const sp of state.sparks) {
      ctx.globalAlpha = Math.max(0, sp.life * 2.4);
      ctx.fillRect(sp.x - 1.5, sp.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    // Player vector ship
    const s = state.ship;
    const blink = s.invuln > 0 && Math.floor(s.invuln * 14) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    ctx.translate(s.x, s.y);
    ctx.rotate(s.ang);
    ctx.strokeStyle = isGeo ? '#0284c7' : '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -9);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 9);
    ctx.closePath();
    ctx.stroke();

    if (s.thrusting) {
      ctx.strokeStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(-16 - Math.random() * 6, 0);
      ctx.lineTo(-8, 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'shoot') A.shoot();
      else if (ev.type === 'boom') A.boom(ev.size);
      else if (ev.type === 'hit') A.hit();
      else if (ev.type === 'wave') A.wave();
    }
  }

  function tick(ts) {
    if (DIALOG && DIALOG.open) {
      lastTs = 0;
      draw();
      requestAnimationFrame(tick);
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    acc += dt;
    while (acc >= E.FIXED_DT) {
      const prevStatus = state.status;
      E.stepFixed(state, input, E.FIXED_DT);
      handleEvents(state.events);
      if (state.status !== prevStatus) syncOverlayText();
      acc -= E.FIXED_DT;
    }
    syncHud();
    draw();
    requestAnimationFrame(tick);
  }

  function bindHold(el, key) {
    if (!el) return;
    const down = (e) => { e.preventDefault(); A.unlock(); input[key] = true; };
    const up = () => { input[key] = false; };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }

  bindHold(els.btnLeft, 'left');
  bindHold(els.btnRight, 'right');
  bindHold(els.btnThrust, 'thrust');
  bindHold(els.btnFire, 'fire');

  window.addEventListener('keydown', (e) => {
    if (DIALOG && DIALOG.open) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'].includes(e.code)) e.preventDefault();
    A.unlock();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = true;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') input.thrust = true;
    if (e.code === 'Space') input.fire = true;
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyH') && !e.repeat) doWarp();
    if (e.code === 'KeyF' && !e.repeat) toggleFullscreen();
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') input.thrust = false;
    if (e.code === 'Space') input.fire = false;
  });

  window.addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetInput(); });
  document.addEventListener('fullscreenchange', updateFullscreenLabel);

  document.querySelectorAll('button').forEach((btn) => {
    if (!btn.closest('dialog')) btn.addEventListener('click', () => btn.blur());
  });

  els.btnWarp.addEventListener('click', doWarp);
  els.warpBtn.addEventListener('click', doWarp);
  els.fullscreenBtn.addEventListener('click', toggleFullscreen);
  els.fsExitBtn.addEventListener('click', toggleFullscreen);
  els.restartBtn.addEventListener('click', restartGame);
  els.mRestartBtn.addEventListener('click', restartGame);
  els.overlayPrimaryBtn.addEventListener('click', restartGame);
  els.shareBtn.addEventListener('click', doShare);
  els.mShareBtn.addEventListener('click', doShare);
  els.overlayShareBtn.addEventListener('click', doShare);

  const toggleTheme = () => {
    theme = theme === 'vec' ? 'geo' : 'vec';
    document.body.dataset.theme = theme;
    savePrefs();
  };
  els.themeBtn.addEventListener('click', toggleTheme);
  els.mThemeBtn.addEventListener('click', toggleTheme);

  const toggleSound = () => {
    muted = !muted;
    A.setMuted(muted);
    savePrefs();
    updateSoundLabels();
  };
  els.soundBtn.addEventListener('click', toggleSound);
  els.mSoundBtn.addEventListener('click', toggleSound);

  loadPrefs();
  initLanguageAndDialog();
  syncHud();
  syncOverlayText();
  requestAnimationFrame(tick);
})();

/* Retro Encyclopedia Fullscreen Max-Fill Fit v2 */
;(function () {
  function fitFsCanvas() {
    const fsEl = document.fullscreenElement;
    const all = document.querySelectorAll('canvas:not(#contactSheet)');
    if (!fsEl) {
      all.forEach(function (cv) {
        cv.style.removeProperty('width');
        cv.style.removeProperty('height');
      });
      return;
    }
    const cv = fsEl.querySelector('canvas:not(#contactSheet)');
    if (!cv) return;
    const wrap = cv.parentElement || fsEl;
    const availW = Math.max(100, wrap.clientWidth);
    const availH = Math.max(100, wrap.clientHeight);
    const cw = cv.width || 480;
    const ch = cv.height || 320;
    const scale = Math.min(availW / cw, availH / ch);
    cv.style.setProperty('width', Math.floor(cw * scale) + 'px', 'important');
    cv.style.setProperty('height', Math.floor(ch * scale) + 'px', 'important');
  }
  function scheduleFit() {
    fitFsCanvas();
    requestAnimationFrame(fitFsCanvas);
    setTimeout(fitFsCanvas, 120);
  }
  document.addEventListener('fullscreenchange', scheduleFit);
  window.addEventListener('resize', function () {
    if (document.fullscreenElement) fitFsCanvas();
  });
})();
