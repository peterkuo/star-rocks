'use strict';

(function (root) {
  const FIXED_DT = 1 / 60;
  const W = 480;
  const H = 360;

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str ?? 'star-rocks');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1;
  }

  function createRng(seedValue) {
    let a = typeof seedValue === 'number' ? (seedValue >>> 0) || 1 : hashSeed(seedValue);
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function wrap(v, max) {
    if (v < 0) return v + max;
    if (v >= max) return v - max;
    return v;
  }

  function makeRock(rng, x, y, size) {
    const r = size === 3 ? 28 : (size === 2 ? 17 : 10);
    const spd = (size === 3 ? 42 : (size === 2 ? 68 : 102)) + rng() * 24;
    const ang = rng() * Math.PI * 2;
    const verts = [];
    const count = 9;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const rad = r * (0.76 + rng() * 0.36);
      verts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
    }
    return {
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      rot: rng() * Math.PI * 2,
      vrot: (rng() - 0.5) * 2.2,
      size, // 3=large, 2=medium, 1=small
      r,
      pts: size === 3 ? 20 : (size === 2 ? 50 : 100),
      verts
    };
  }

  function spawnWaveRocks(state, count) {
    state.rocks = [];
    for (let i = 0; i < count; i++) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 20; tries++) {
        x = state._rng() * W;
        y = state._rng() * H;
        if (Math.hypot(x - state.ship.x, y - state.ship.y) > 95) break;
      }
      state.rocks.push(makeRock(state._rng, x, y, 3));
    }
  }

  function createInitialState(options = {}) {
    const wave = Math.max(1, Number(options.wave) || 1);
    const seed = options.seed ? String(options.seed) : `rocks-${wave}`;
    const rng = createRng(`${seed}:w${wave}`);
    const state = {
      status: 'playing', // 'playing' | 'gameover'
      seed,
      wave,
      score: 0,
      lives: 3,
      ship: { x: W / 2, y: H / 2, vx: 0, vy: 0, ang: -Math.PI / 2, invuln: 2.0, fireCd: 0, warpCd: 0, thrusting: false },
      bullets: [],
      rocks: [],
      sparks: [],
      events: [],
      _rng: rng
    };
    spawnWaveRocks(state, Math.min(8, 3 + wave));
    return state;
  }

  function triggerWarp(state) {
    if (state.status !== 'playing' || state.ship.warpCd > 0) return false;
    state.ship.x = 36 + state._rng() * (W - 72);
    state.ship.y = 36 + state._rng() * (H - 72);
    state.ship.vx *= 0.25;
    state.ship.vy *= 0.25;
    state.ship.invuln = Math.max(state.ship.invuln, 0.55);
    state.ship.warpCd = 2.5;
    state.events.push({ type: 'warp' });
    return true;
  }

  function stepFixed(state, input = {}, dt = FIXED_DT) {
    state.events = [];
    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const sp = state.sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) state.sparks.splice(i, 1);
    }
    if (state.status !== 'playing') return state;

    const s = state.ship;
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
    if (s.fireCd > 0) s.fireCd = Math.max(0, s.fireCd - dt);
    if (s.warpCd > 0) s.warpCd = Math.max(0, s.warpCd - dt);

    // Rotation & zero-gravity thrust
    const turnSpd = 4.3;
    if (input.left) s.ang -= turnSpd * dt;
    if (input.right) s.ang += turnSpd * dt;
    s.thrusting = Boolean(input.thrust);
    if (s.thrusting) {
      const accel = 260;
      s.vx += Math.cos(s.ang) * accel * dt;
      s.vy += Math.sin(s.ang) * accel * dt;
      const spd = Math.hypot(s.vx, s.vy);
      if (spd > 240) {
        s.vx = (s.vx / spd) * 240;
        s.vy = (s.vy / spd) * 240;
      }
    }
    // Gentle space drag so controls feel crisp and non-frustrating
    s.vx *= Math.pow(0.988, dt * 60);
    s.vy *= Math.pow(0.988, dt * 60);
    s.x = wrap(s.x + s.vx * dt, W);
    s.y = wrap(s.y + s.vy * dt, H);

    // Fire pulse
    if (input.fire && s.fireCd <= 0 && state.bullets.length < 6) {
      s.fireCd = 0.16;
      const bSpd = 380;
      state.bullets.push({
        x: wrap(s.x + Math.cos(s.ang) * 14, W),
        y: wrap(s.y + Math.sin(s.ang) * 14, H),
        vx: Math.cos(s.ang) * bSpd + s.vx * 0.25,
        vy: Math.sin(s.ang) * bSpd + s.vy * 0.25,
        life: 0.95
      });
      state.events.push({ type: 'shoot' });
    }

    // Update bullets
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const b = state.bullets[i];
      b.x = wrap(b.x + b.vx * dt, W);
      b.y = wrap(b.y + b.vy * dt, H);
      b.life -= dt;
      if (b.life <= 0) { state.bullets.splice(i, 1); continue; }

      let hit = false;
      for (let j = state.rocks.length - 1; j >= 0; j--) {
        const rk = state.rocks[j];
        if (Math.hypot(b.x - rk.x, b.y - rk.y) < rk.r + 3) {
          hit = true;
          state.score += rk.pts;
          for (let k = 0; k < 6; k++) {
            const a = state._rng() * Math.PI * 2;
            const sp = 40 + state._rng() * 90;
            state.sparks.push({ x: rk.x, y: rk.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35 });
          }
          state.rocks.splice(j, 1);
          if (rk.size > 1) {
            state.rocks.push(makeRock(state._rng, rk.x, rk.y, rk.size - 1));
            state.rocks.push(makeRock(state._rng, rk.x, rk.y, rk.size - 1));
          }
          state.events.push({ type: 'boom', size: rk.size });
          break;
        }
      }
      if (hit) state.bullets.splice(i, 1);
    }

    // Update rocks & ship collision
    for (const rk of state.rocks) {
      rk.x = wrap(rk.x + rk.vx * dt, W);
      rk.y = wrap(rk.y + rk.vy * dt, H);
      rk.rot += rk.vrot * dt;

      if (s.invuln <= 0 && Math.hypot(rk.x - s.x, rk.y - s.y) < rk.r + 9) {
        state.lives -= 1;
        for (let k = 0; k < 10; k++) {
          const a = state._rng() * Math.PI * 2;
          const sp = 50 + state._rng() * 110;
          state.sparks.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.48 });
        }
        s.x = W / 2;
        s.y = H / 2;
        s.vx = 0;
        s.vy = 0;
        s.invuln = 2.2;
        state.events.push({ type: 'hit' });
        if (state.lives <= 0) {
          state.status = 'gameover';
          state.events.push({ type: 'gameover', score: state.score });
        }
        break;
      }
    }

    // Wave clear -> spawn next wave seamlessly
    if (state.status === 'playing' && state.rocks.length === 0) {
      state.wave += 1;
      state.score += 250 * state.wave;
      s.invuln = Math.max(s.invuln, 1.5);
      spawnWaveRocks(state, Math.min(9, 3 + state.wave));
      state.events.push({ type: 'wave', wave: state.wave });
    }

    return state;
  }

  const api = { FIXED_DT, W, H, createInitialState, triggerWarp, stepFixed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StarRocksEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
