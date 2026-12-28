#!/usr/bin/env node
/**
 * Deterministic 60Hz core simulation test suite for Orbit Sweeper (Order #15575).
 * Runs directly in Node.js (zero browser or npm dependencies) against 03_reference_solution/src/core/simulation.mjs.
 */
import assert from 'node:assert/strict';
import { OrbitSweeperSimulation, ARENA_CONFIG } from '../03_reference_solution/src/core/simulation.mjs';

const DT = 1 / 60;
const results = [];

function runTest(id, reqRef, title, fn) {
  try {
    fn();
    results.push({ id, reqRef, title, passed: true });
    console.log(`  [PASS] ${id} (${reqRef}): ${title}`);
  } catch (err) {
    results.push({ id, reqRef, title, passed: false, error: err.message });
    console.error(`  [FAIL] ${id} (${reqRef}): ${title} -> ${err.message}`);
  }
}

console.log('=== ORBIT SWEEPER CORE SIMULATION SUITE ===');

runTest('T01', 'R2', 'Diagonal movement is unit-normalized and clamped to arena bounds', () => {
  const sim = new OrbitSweeperSimulation();
  sim.enemies = [];
  const startX = sim.player.x;
  const startZ = sim.player.z;
  sim.step(DT, { moveX: 1, moveZ: 1 });
  const moved = Math.hypot(sim.player.x - startX, sim.player.z - startZ);
  const expected = ARENA_CONFIG.player.speed * DT;
  assert.ok(Math.abs(moved - expected) < 1e-3, `Expected diagonal step ${expected}, got ${moved}`);
  for (let i = 0; i < 300; i++) sim.step(DT, { moveX: 1, moveZ: 0 });
  assert.ok(sim.player.x <= ARENA_CONFIG.arena.halfWidth - ARENA_CONFIG.player.radius + 1e-4);
});

runTest('T02', 'R2', 'Player collides and separates cleanly from cover pillars', () => {
  const sim = new OrbitSweeperSimulation();
  sim.enemies = [];
  const pil = ARENA_CONFIG.arena.pillars[2]; // sw: (-7.5, 4.5, halfSize=1.35)
  sim.player.x = pil.x - 3.5;
  sim.player.z = pil.z;
  for (let i = 0; i < 60; i++) sim.step(DT, { moveX: 1, moveZ: 0 });
  assert.ok(sim.player.x <= pil.x - pil.halfSize - ARENA_CONFIG.player.radius + 0.05, `Player penetrated pillar: x=${sim.player.x}`);
});

runTest('T03', 'R3', 'Weapon heat accumulates, locks at 100 (overheat), and unlocks at <= 35', () => {
  const sim = new OrbitSweeperSimulation();
  sim.enemies = [];
  let sawOverheat = false;
  for (let i = 0; i < 200; i++) {
    sim.step(DT, { aimX: 0, aimZ: -10, firing: true });
    if (sim.player.overheated) {
      sawOverheat = true;
      break;
    }
  }
  assert.ok(sawOverheat, 'Weapon never triggered overheat');
  const bulletsAtOverheat = sim.bullets.length;
  sim.step(DT, { aimX: 0, aimZ: -10, firing: true });
  assert.equal(sim.bullets.length, bulletsAtOverheat, 'Weapon fired while overheated');

  let unlocked = false;
  for (let i = 0; i < 200; i++) {
    sim.step(DT, { aimX: 0, aimZ: -10, firing: true });
    if (!sim.player.overheated) {
      assert.ok(sim.player.heat <= ARENA_CONFIG.player.overheatResetAt + 1e-2);
      unlocked = true;
      break;
    }
  }
  assert.ok(unlocked, 'Weapon failed to cool down and unlock');
});

runTest('T04', 'R4', 'Dash grants invulnerability frames (zero HP/shield loss through enemy bullets) and cooldown', () => {
  const sim = new OrbitSweeperSimulation();
  sim.enemies = [];
  const hp0 = sim.player.hp;
  const sh0 = sim.player.shields;
  sim.step(DT, { moveX: 1, moveZ: 0, dashPressed: true });
  assert.equal(sim.player.invulnerable, true, 'Dash did not activate invulnerability');
  assert.ok(sim.player.dashCooldownTimer > 1.5, 'Dash cooldown not set');
  // Place enemy bullet right on player during dash i-frames
  sim.bullets.push({ id: 9999, fromPlayer: false, x: sim.player.x, z: sim.player.z, vx: 0, vz: 0, damage: 50, radius: 0.5, life: 1 });
  sim.step(DT, { moveX: 1, moveZ: 0 });
  assert.equal(sim.player.hp, hp0, 'Player lost HP during dash i-frames');
  assert.equal(sim.player.shields, sh0, 'Player lost shield during dash i-frames');
});

runTest('T05', 'R6', 'Shield absorbs hit first before hull HP is reduced; pickup restores shield up to max', () => {
  const sim = new OrbitSweeperSimulation();
  sim.enemies = [];
  assert.equal(sim.player.shields, 1);
  // Bullet 1 -> absorbed by shield
  sim.bullets.push({ id: 9001, fromPlayer: false, x: sim.player.x, z: sim.player.z, vx: 0, vz: 0, damage: 25, radius: 0.6, life: 1 });
  sim.step(DT, {});
  assert.equal(sim.player.shields, 0);
  assert.equal(sim.player.hp, 100);
  // Bullet 2 -> drains HP
  sim.bullets.push({ id: 9002, fromPlayer: false, x: sim.player.x, z: sim.player.z, vx: 0, vz: 0, damage: 25, radius: 0.6, life: 1 });
  sim.step(DT, {});
  assert.equal(sim.player.hp, 75);
  // Pickup restores shield
  sim.pickups.push({ id: 9003, kind: 'shield', x: sim.player.x, z: sim.player.z, radius: 0.8, age: 0 });
  sim.step(DT, {});
  assert.equal(sim.player.shields, 1);
});

runTest('T06', 'R5', 'Player bullets destroy enemies, increment score & kills, and drop shield every 3rd kill', () => {
  const sim = new OrbitSweeperSimulation();
  // Line up Wave 1 enemies directly in front of player and shoot them
  sim.enemies.forEach((e, i) => {
    e.x = sim.player.x;
    e.z = sim.player.z - 3 - i * 1.4;
    e.hp = 18;
  });
  for (let i = 0; i < 120; i++) {
    sim.step(DT, { aimX: sim.player.x, aimZ: -12, firing: true });
    if (sim.kills >= 3) break;
  }
  assert.ok(sim.kills >= 3, `Expected >=3 kills, got ${sim.kills}`);
  assert.ok(sim.score >= 360, `Expected score >= 360, got ${sim.score}`);
  assert.ok(sim.pickups.length >= 1, 'Expected shield orb drop on 3rd kill');
});

runTest('T07', 'R5 & R7', 'Clearing Waves 1-3 progresses cleanly to Boss Aegis Dreadnought spawn', () => {
  const sim = new OrbitSweeperSimulation();
  for (let w = 1; w <= 3; w++) {
    assert.equal(sim.wave, w);
    assert.ok(sim.enemies.length >= 4, `Wave ${w} should have >= 4 enemies`);
    sim.enemies = [];
    for (let i = 0; i < 60; i++) sim.step(DT, {});
  }
  assert.equal(sim.bossActive, true, 'Boss did not spawn after Wave 3');
  const boss = sim.enemies.find((e) => e.kind === 'boss');
  assert.ok(boss, 'Boss entity missing');
  assert.equal(boss.hp, ARENA_CONFIG.boss.maxHp);
  assert.equal(boss.phase, 1);
});

runTest('T08', 'R7', 'Boss transitions to Phase 2 at <= 50% HP, fires spiral barrage, and victory triggers at 0 HP', () => {
  const sim = new OrbitSweeperSimulation();
  sim.wave = 3;
  sim.enemies = [];
  for (let i = 0; i < 60; i++) sim.step(DT, {});
  const boss = sim.enemies.find((e) => e.kind === 'boss');
  assert.ok(boss);
  boss.hp = Math.floor(boss.maxHp * 0.45);
  let peakEnemyBullets = 0;
  for (let i = 0; i < 70; i++) {
    sim.step(DT, {});
    const cnt = sim.bullets.filter((b) => !b.fromPlayer).length;
    if (cnt > peakEnemyBullets) peakEnemyBullets = cnt;
  }
  assert.equal(boss.phase, 2, 'Boss did not enter Phase 2 below 50% HP');
  assert.ok(peakEnemyBullets >= 8, `Expected Boss Phase 2 spiral bullets >= 8, got ${peakEnemyBullets}`);

  // Kill boss -> victory
  boss.hp = 18;
  sim.player.x = boss.x;
  sim.player.z = boss.z + 4.0;
  for (let i = 0; i < 30; i++) {
    sim.step(DT, { aimX: boss.x, aimZ: boss.z, firing: true });
    if (sim.phase === 'victory') break;
  }
  assert.equal(sim.phase, 'victory', 'Killing Boss did not trigger victory phase');
});

runTest('T09', 'R7 & R8', 'Player HP reaching 0 triggers defeat, pause freezes time, and reset restores clean Wave 1', () => {
  const sim = new OrbitSweeperSimulation();
  sim.enemies = [];
  sim.togglePause();
  assert.equal(sim.phase, 'paused');
  const tPaused = sim.elapsed;
  sim.step(DT, { moveX: 1 });
  assert.equal(sim.elapsed, tPaused, 'Simulation advanced while paused');
  sim.togglePause();
  assert.equal(sim.phase, 'playing');

  sim.player.shields = 0;
  sim.player.hp = 10;
  sim.bullets.push({ id: 9888, fromPlayer: false, x: sim.player.x, z: sim.player.z, vx: 0, vz: 0, damage: 25, radius: 0.6, life: 1 });
  sim.step(DT, {});
  assert.equal(sim.phase, 'defeat');

  sim.reset();
  const snap = sim.snapshot();
  assert.equal(snap.phase, 'playing');
  assert.equal(snap.wave, 1);
  assert.equal(snap.score, 0);
  assert.equal(snap.player.hp, 100);
  assert.equal(snap.enemies.length, 4);
});

const passed = results.filter((r) => r.passed).length;
console.log(`\nCore Simulation Result: ${passed}/${results.length} PASSED`);
if (passed !== results.length) process.exit(1);
