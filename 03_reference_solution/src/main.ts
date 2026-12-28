import './styles.css';
import { OrbitSweeperSimulation, type GameSnapshot, type SimInput } from './core/simulation.mjs';
import { PlayCanvasRenderer } from './render/playcanvas_renderer';
import { SoundSynth } from './audio/synth';

interface GameTestApi {
  stepFrames: (frames: number, overrideInput?: SimInput) => GameSnapshot;
  restart: () => GameSnapshot;
  togglePause: () => GameSnapshot;
  spawnBossNow: () => GameSnapshot;
  damageBossTo: (hp: number) => GameSnapshot;
}

declare global {
  interface Window {
    __GAME_STATE__?: () => GameSnapshot;
    __GAME_API__?: GameTestApi;
  }
}

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hpFill = document.getElementById('hp-fill') as HTMLElement;
const hpVal = document.getElementById('hp-val') as HTMLElement;
const shieldPips = document.getElementById('shield-pips') as HTMLElement;
const dashBadge = document.getElementById('dash-badge') as HTMLElement;
const heatFill = document.getElementById('heat-fill') as HTMLElement;
const heatVal = document.getElementById('heat-val') as HTMLElement;
const waveLabel = document.getElementById('wave-label') as HTMLElement;
const enemiesLabel = document.getElementById('enemies-label') as HTMLElement;
const bossBarWrap = document.getElementById('boss-bar-wrap') as HTMLElement;
const bossName = document.getElementById('boss-name') as HTMLElement;
const bossFill = document.getElementById('boss-fill') as HTMLElement;
const scoreVal = document.getElementById('score-val') as HTMLElement;
const overheatBanner = document.getElementById('overheat-banner') as HTMLElement;
const overlayModal = document.getElementById('overlay-modal') as HTMLElement;
const modalTag = document.getElementById('modal-tag') as HTMLElement;
const modalTitle = document.getElementById('modal-title') as HTMLElement;
const modalStats = document.getElementById('modal-stats') as HTMLElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;

const sim = new OrbitSweeperSimulation();
const renderer = new PlayCanvasRenderer(canvas);
const synth = new SoundSynth();

const keys = new Set<string>();
let mouseDown = false;
let dashQueued = false;
let aimWorldX = 0;
let aimWorldZ = -4;

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    dashQueued = true;
  } else if (e.code === 'KeyP') {
    sim.togglePause();
  } else if (e.code === 'KeyR') {
    sim.reset();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

canvas.addEventListener('pointermove', (e) => {
  const pt = renderer.screenToArenaPoint(e.clientX, e.clientY);
  if (pt) {
    aimWorldX = pt.x;
    aimWorldZ = pt.z;
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 0) mouseDown = true;
  const pt = renderer.screenToArenaPoint(e.clientX, e.clientY);
  if (pt) {
    aimWorldX = pt.x;
    aimWorldZ = pt.z;
  }
});

window.addEventListener('pointerup', () => {
  mouseDown = false;
});

btnPause.addEventListener('click', () => sim.togglePause());
btnMute.addEventListener('click', () => {
  const muted = synth.toggleMute();
  btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
});
btnRestart.addEventListener('click', () => sim.reset());

function updateHud(): void {
  const s = sim.snapshot();
  const p = s.player;
  hpFill.style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
  hpVal.textContent = `${p.hp}/${p.maxHp}`;

  shieldPips.innerHTML = Array.from({ length: p.maxShields }, (_, i) =>
    `<span class="shield-pip ${i < p.shields ? 'active' : ''}"></span>`
  ).join('');

  const dashReady = p.dashCooldownTimer <= 0.01;
  dashBadge.classList.toggle('ready', dashReady);
  dashBadge.textContent = p.invulnerable
    ? 'DASH I-FRAME'
    : dashReady
      ? 'DASH READY'
      : `CD ${p.dashCooldownTimer.toFixed(1)}s`;

  heatFill.style.width = `${Math.min(100, p.heat)}%`;
  heatFill.classList.toggle('overheated', p.overheated);
  heatVal.textContent = `${Math.round(p.heat)}%`;
  overheatBanner.classList.toggle('hidden', !p.overheated);

  waveLabel.textContent = s.bossActive ? 'FINAL BOSS' : `WAVE ${s.wave} / ${s.totalWaves}`;
  enemiesLabel.textContent = `HOSTILES: ${s.enemies.length} · KILLS: ${s.kills}`;

  if (s.boss) {
    bossBarWrap.classList.remove('hidden');
    bossName.textContent = `AEGIS DREADNOUGHT — PHASE ${s.boss.phase}`;
    bossName.classList.toggle('phase2', s.boss.phase === 2);
    bossFill.style.width = `${Math.max(0, (s.boss.hp / s.boss.maxHp) * 100)}%`;
  } else {
    bossBarWrap.classList.add('hidden');
  }

  scoreVal.textContent = String(s.score).padStart(5, '0');
  btnPause.textContent = s.phase === 'paused' ? 'RESUME [P]' : 'PAUSE [P]';

  if (s.phase === 'victory' || s.phase === 'defeat') {
    overlayModal.classList.remove('hidden');
    modalTag.textContent = s.phase === 'victory' ? 'ORBITAL DECK SECURED' : 'HULL BREACH DETECTED';
    modalTitle.textContent = s.phase === 'victory' ? 'VICTORY' : 'DEFEAT';
    modalStats.textContent = `SCORE: ${s.score} · KILLS: ${s.kills} · TIME: ${s.elapsed.toFixed(1)}s`;
  } else {
    overlayModal.classList.add('hidden');
  }
}

function readLiveInput(): SimInput {
  const moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const moveZ = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const firing = mouseDown || keys.has('KeyJ');
  // Keyboard auto-aim assist toward closest enemy when firing with J
  if (keys.has('KeyJ') && sim.enemies.length > 0) {
    let best = sim.enemies[0];
    let bestD = Infinity;
    for (const e of sim.enemies) {
      const d = Math.hypot(e.x - sim.player.x, e.z - sim.player.z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    aimWorldX = best.x;
    aimWorldZ = best.z;
  }
  const dashPressed = dashQueued;
  dashQueued = false;
  return { moveX, moveZ, aimX: aimWorldX, aimZ: aimWorldZ, firing, dashPressed };
}

// Expose read-only telemetry & deterministic E2E bridge (R10)
window.__GAME_STATE__ = () => sim.snapshot();
window.__GAME_API__ = {
  stepFrames(frames: number, overrideInput?: SimInput) {
    for (let i = 0; i < frames; i++) {
      sim.step(1 / 60, overrideInput || {});
      for (const ev of sim.drainEvents()) synth.play(ev.type);
    }
    renderer.sync(sim, overrideInput?.aimX ?? aimWorldX, overrideInput?.aimZ ?? aimWorldZ);
    updateHud();
    return sim.snapshot();
  },
  restart() {
    sim.reset();
    renderer.sync(sim, aimWorldX, aimWorldZ);
    updateHud();
    return sim.snapshot();
  },
  togglePause() {
    sim.togglePause();
    updateHud();
    return sim.snapshot();
  },
  spawnBossNow() {
    sim.enemies = [];
    sim.wave = sim.totalWaves;
    sim.bossActive = false;
    for (let i = 0; i < 60; i++) sim.step(1 / 60, {});
    renderer.sync(sim, aimWorldX, aimWorldZ);
    updateHud();
    return sim.snapshot();
  },
  damageBossTo(hp: number) {
    const b = sim.enemies.find((e) => e.kind === 'boss');
    if (b) b.hp = hp;
    sim.step(1 / 60, {});
    renderer.sync(sim, aimWorldX, aimWorldZ);
    updateHud();
    return sim.snapshot();
  },
};

let accumulator = 0;
let lastTime = performance.now();
const FIXED_DT = 1 / 60;

function tick(now: number): void {
  const frameDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  accumulator += frameDt;
  while (accumulator >= FIXED_DT) {
    sim.step(FIXED_DT, readLiveInput());
    for (const ev of sim.drainEvents()) synth.play(ev.type);
    accumulator -= FIXED_DT;
  }
  renderer.sync(sim, aimWorldX, aimWorldZ);
  updateHud();
  requestAnimationFrame(tick);
}

renderer.sync(sim, aimWorldX, aimWorldZ);
updateHud();
requestAnimationFrame(tick);
