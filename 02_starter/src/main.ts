import { StarterSimulation } from './core/simulation_stub';
import { StarterPlayCanvasScene } from './render/playcanvas_scene';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const sim = new StarterSimulation();
const scene = new StarterPlayCanvasScene(canvas);
const keys = new Set<string>();

window.addEventListener('keydown', (e) => keys.add(e.code));
window.addEventListener('keyup', (e) => keys.delete(e.code));

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const moveX = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const moveZ = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
  sim.step(dt, { moveX, moveZ, aimX: sim.player.x, aimZ: sim.player.z - 5, firing: false, dashPressed: false });
  scene.sync(sim.snapshot());
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
