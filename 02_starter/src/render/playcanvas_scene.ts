import * as pc from 'playcanvas';
import config from '../arena_config.json';
import type { GameSnapshot } from '../core/types';

export class StarterPlayCanvasScene {
  private app: pc.Application;
  private playerRoot: pc.Entity;

  constructor(canvas: HTMLCanvasElement) {
    this.app = new pc.Application(canvas, {
      graphicsDeviceOptions: { antialias: true, alpha: false },
    });
    this.app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    this.app.scene.ambientLight = new pc.Color(0.32, 0.38, 0.48);

    const camera = new pc.Entity('Camera');
    camera.addComponent('camera', {
      clearColor: new pc.Color(0.04, 0.06, 0.11),
      fov: 46,
    });
    camera.setPosition(0, 27, 17);
    camera.lookAt(0, 0, 0);
    this.app.root.addChild(camera);

    const light = new pc.Entity('SunLight');
    light.addComponent('light', { type: 'directional', color: new pc.Color(0.95, 0.98, 1), intensity: 1.35 });
    light.setEulerAngles(52, 28, 0);
    this.app.root.addChild(light);

    const floorMat = new pc.StandardMaterial();
    floorMat.diffuse = new pc.Color(0.11, 0.16, 0.24);
    floorMat.update();

    const floor = new pc.Entity('ArenaFloor');
    floor.addComponent('render', { type: 'box', material: floorMat });
    floor.setLocalScale(config.arena.halfWidth * 2, 0.4, config.arena.halfDepth * 2);
    floor.setPosition(0, -0.2, 0);
    this.app.root.addChild(floor);

    const pillarMat = new pc.StandardMaterial();
    pillarMat.diffuse = new pc.Color(0.24, 0.31, 0.42);
    pillarMat.update();
    for (const p of config.arena.pillars) {
      const ent = new pc.Entity(`Pillar_${p.id}`);
      ent.addComponent('render', { type: 'box', material: pillarMat });
      ent.setLocalScale(p.halfSize * 2, 2.2, p.halfSize * 2);
      ent.setPosition(p.x, 1.1, p.z);
      this.app.root.addChild(ent);
    }

    const playerMat = new pc.StandardMaterial();
    playerMat.diffuse = new pc.Color(0.22, 0.74, 0.97);
    playerMat.emissive = new pc.Color(0.08, 0.35, 0.52);
    playerMat.update();
    this.playerRoot = new pc.Entity('PlayerMech');
    this.playerRoot.addComponent('render', { type: 'cylinder', material: playerMat });
    this.playerRoot.setLocalScale(1.3, 0.9, 1.3);
    this.app.root.addChild(this.playerRoot);

    this.app.start();
  }

  public sync(snap: GameSnapshot): void {
    this.playerRoot.setPosition(snap.player.x, 0.45, snap.player.z);
  }
}
