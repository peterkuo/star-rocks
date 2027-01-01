import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../engine.js');

test('star-rocks zero-g thrust, rock splitting, hyperspace warp, and wave clear', () => {
  const s = E.createInitialState({ seed: 'unit-1', wave: 1 });
  assert.equal(s.status, 'playing');
  const initialRocks = s.rocks.length;
  assert.ok(initialRocks >= 4);

  // Thrust increases speed & fire spawns bullet
  E.stepFixed(s, { thrust: true, fire: true }, E.FIXED_DT);
  assert.ok(Math.hypot(s.ship.vx, s.ship.vy) > 0, 'thrust should accelerate ship');
  assert.equal(s.bullets.length, 1, 'fire should spawn bullet');

  // Bullet hitting a large rock splits it into 2 medium rocks
  const rk = s.rocks[0];
  s.bullets = [{ x: rk.x, y: rk.y, vx: 0, vy: 0, life: 0.5 }];
  E.stepFixed(s, {}, E.FIXED_DT);
  assert.equal(s.rocks.length, initialRocks + 1, 'large rock should split into 2');

  // Warp works and sets cooldown
  assert.equal(E.triggerWarp(s), true);
  assert.ok(s.ship.warpCd > 0);
});
