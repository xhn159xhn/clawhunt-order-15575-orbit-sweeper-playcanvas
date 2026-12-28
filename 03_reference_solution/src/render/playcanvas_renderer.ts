import * as pc from 'playcanvas';
import { ARENA_CONFIG, type OrbitSweeperSimulation, type SimEnemy } from '../core/simulation.mjs';

function makeMat(
  diffuse: [number, number, number],
  emissive: [number, number, number] = [0, 0, 0],
  metalness = 0.25,
  gloss = 0.65,
  opacity = 1
): pc.StandardMaterial {
  const m = new pc.StandardMaterial();
  m.diffuse = new pc.Color(diffuse[0], diffuse[1], diffuse[2]);
  m.emissive = new pc.Color(emissive[0], emissive[1], emissive[2]);
  m.useMetalness = true;
  m.metalness = metalness;
  m.gloss = gloss;
  if (opacity < 1) {
    m.opacity = opacity;
    m.blendType = pc.BLEND_NORMAL;
  }
  m.update();
  return m;
}

export class PlayCanvasRenderer {
  private app: pc.Application;
  private cameraEntity: pc.Entity;
  private playerRoot: pc.Entity;
  private playerTurret: pc.Entity;
  private playerShieldRing: pc.Entity;
  private playerCoreMesh: pc.Entity;
  private aimReticle: pc.Entity;

  private enemyEntities = new Map<number, { root: pc.Entity; core?: pc.Entity; kind: string }>();
  private bulletEntities = new Map<number, pc.Entity>();
  private pickupEntities = new Map<number, pc.Entity>();
  private particleEntities = new Map<number, pc.Entity>();

  private mats: Record<string, pc.StandardMaterial>;

  constructor(canvas: HTMLCanvasElement) {
    this.app = new pc.Application(canvas, {
      graphicsDeviceOptions: { antialias: true, alpha: false, preserveDrawingBuffer: true },
    });
    this.app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    this.app.scene.ambientLight = new pc.Color(0.28, 0.34, 0.44);

    this.mats = {
      floor: makeMat([0.07, 0.11, 0.18], [0.01, 0.02, 0.04], 0.3, 0.45),
      gridLine: makeMat([0.14, 0.26, 0.4], [0.06, 0.15, 0.26], 0.1, 0.5),
      rail: makeMat([0.16, 0.42, 0.6], [0.08, 0.38, 0.58], 0.5, 0.8),
      pillar: makeMat([0.18, 0.24, 0.34], [0.02, 0.05, 0.09], 0.4, 0.55),
      pillarAccent: makeMat([0.12, 0.72, 0.96], [0.1, 0.55, 0.82], 0.2, 0.9),
      playerHull: makeMat([0.16, 0.62, 0.88], [0.04, 0.22, 0.36], 0.55, 0.8),
      playerDash: makeMat([0.55, 0.95, 1.0], [0.35, 0.85, 1.0], 0.2, 0.95),
      playerHit: makeMat([1.0, 0.3, 0.3], [0.85, 0.15, 0.15], 0.1, 0.8),
      playerTurret: makeMat([0.85, 0.92, 0.98], [0.12, 0.22, 0.3], 0.65, 0.85),
      shieldHalo: makeMat([0.18, 0.88, 0.96], [0.12, 0.68, 0.82], 0.1, 0.9, 0.32),
      scout: makeMat([0.92, 0.24, 0.28], [0.45, 0.08, 0.1], 0.35, 0.75),
      turret: makeMat([0.96, 0.58, 0.12], [0.48, 0.24, 0.02], 0.45, 0.7),
      charger: makeMat([0.66, 0.28, 0.92], [0.35, 0.08, 0.55], 0.5, 0.75),
      bossHull: makeMat([0.28, 0.22, 0.32], [0.08, 0.05, 0.1], 0.65, 0.8),
      bossCoreP1: makeMat([0.98, 0.62, 0.14], [0.85, 0.42, 0.05], 0.2, 0.95),
      bossCoreP2: makeMat([1.0, 0.16, 0.18], [0.95, 0.1, 0.12], 0.2, 0.95),
      bulletPlayer: makeMat([0.35, 0.92, 1.0], [0.3, 0.88, 1.0], 0.1, 0.95),
      bulletEnemy: makeMat([1.0, 0.38, 0.12], [0.95, 0.28, 0.06], 0.1, 0.95),
      pickupShield: makeMat([0.1, 0.95, 0.78], [0.08, 0.82, 0.65], 0.15, 0.95),
      particleCyan: makeMat([0.3, 0.92, 1.0], [0.25, 0.85, 1.0], 0.1, 0.9),
      particleOrange: makeMat([1.0, 0.55, 0.12], [0.9, 0.4, 0.05], 0.1, 0.9),
      particleRed: makeMat([1.0, 0.2, 0.22], [0.9, 0.12, 0.12], 0.1, 0.9),
      reticle: makeMat([0.22, 0.85, 1.0], [0.2, 0.75, 0.95], 0.1, 0.9, 0.75),
    };

    // Camera (top-down tilted tactical view)
    this.cameraEntity = new pc.Entity('MainCamera');
    this.cameraEntity.addComponent('camera', {
      clearColor: new pc.Color(0.025, 0.045, 0.085),
      fov: 45,
      nearClip: 0.5,
      farClip: 120,
    });
    this.cameraEntity.setPosition(0, 27.5, 16.5);
    this.cameraEntity.lookAt(0, 0, 0.8);
    this.app.root.addChild(this.cameraEntity);

    // Key + rim lighting
    const dirLight = new pc.Entity('KeyLight');
    dirLight.addComponent('light', {
      type: 'directional',
      color: new pc.Color(0.92, 0.96, 1.0),
      intensity: 1.45,
    });
    dirLight.setEulerAngles(55, 30, 0);
    this.app.root.addChild(dirLight);

    const rimLight = new pc.Entity('RimLight');
    rimLight.addComponent('light', {
      type: 'directional',
      color: new pc.Color(0.35, 0.65, 1.0),
      intensity: 0.65,
    });
    rimLight.setEulerAngles(40, -140, 0);
    this.app.root.addChild(rimLight);

    this._buildArena();

    // Player Mech multi-part hierarchy
    this.playerRoot = new pc.Entity('PlayerMech');
    this.playerCoreMesh = new pc.Entity('PlayerHull');
    this.playerCoreMesh.addComponent('render', { type: 'cylinder', material: this.mats.playerHull });
    this.playerCoreMesh.setLocalScale(1.36, 0.56, 1.36);
    this.playerCoreMesh.setLocalPosition(0, 0.36, 0);
    this.playerRoot.addChild(this.playerCoreMesh);

    this.playerTurret = new pc.Entity('PlayerTurret');
    this.playerTurret.setLocalPosition(0, 0.76, 0);
    const turretCap = new pc.Entity('TurretCap');
    turretCap.addComponent('render', { type: 'box', material: this.mats.playerTurret });
    turretCap.setLocalScale(0.74, 0.34, 0.74);
    this.playerTurret.addChild(turretCap);

    const barrelL = new pc.Entity('BarrelL');
    barrelL.addComponent('render', { type: 'box', material: this.mats.pillarAccent });
    barrelL.setLocalScale(0.9, 0.14, 0.14);
    barrelL.setLocalPosition(0.55, 0, -0.18);
    this.playerTurret.addChild(barrelL);

    const barrelR = new pc.Entity('BarrelR');
    barrelR.addComponent('render', { type: 'box', material: this.mats.pillarAccent });
    barrelR.setLocalScale(0.9, 0.14, 0.14);
    barrelR.setLocalPosition(0.55, 0, 0.18);
    this.playerTurret.addChild(barrelR);
    this.playerRoot.addChild(this.playerTurret);

    this.playerShieldRing = new pc.Entity('PlayerShieldHalo');
    this.playerShieldRing.addComponent('render', { type: 'torus', material: this.mats.shieldHalo });
    this.playerShieldRing.setLocalScale(1.9, 1.9, 1.9);
    this.playerShieldRing.setLocalPosition(0, 0.45, 0);
    this.playerRoot.addChild(this.playerShieldRing);
    this.app.root.addChild(this.playerRoot);

    this.aimReticle = new pc.Entity('AimReticle');
    this.aimReticle.addComponent('render', { type: 'torus', material: this.mats.reticle });
    this.aimReticle.setLocalScale(0.9, 0.9, 0.9);
    this.aimReticle.setPosition(0, 0.08, 0);
    this.app.root.addChild(this.aimReticle);

    window.addEventListener('resize', () => this.app.resizeCanvas());
    this.app.start();
  }

  private _buildArena(): void {
    const hw = ARENA_CONFIG.arena.halfWidth;
    const hd = ARENA_CONFIG.arena.halfDepth;

    const floor = new pc.Entity('OrbitalDeck');
    floor.addComponent('render', { type: 'box', material: this.mats.floor });
    floor.setLocalScale(hw * 2, 0.4, hd * 2);
    floor.setPosition(0, -0.2, 0);
    this.app.root.addChild(floor);

    // Subtle deck grid lines
    for (let x = -hw + 3; x <= hw - 3; x += 3) {
      const line = new pc.Entity(`GridX_${x}`);
      line.addComponent('render', { type: 'box', material: this.mats.gridLine });
      line.setLocalScale(0.06, 0.02, hd * 2 - 0.4);
      line.setPosition(x, 0.01, 0);
      this.app.root.addChild(line);
    }
    for (let z = -hd + 3; z <= hd - 3; z += 3) {
      const line = new pc.Entity(`GridZ_${z}`);
      line.addComponent('render', { type: 'box', material: this.mats.gridLine });
      line.setLocalScale(hw * 2 - 0.4, 0.02, 0.06);
      line.setPosition(0, 0.01, z);
      this.app.root.addChild(line);
    }

    // Perimeter glowing rails
    const rails: Array<[number, number, number, number]> = [
      [0, -hd - 0.25, hw * 2 + 0.9, 0.45],
      [0, hd + 0.25, hw * 2 + 0.9, 0.45],
      [-hw - 0.25, 0, 0.45, hd * 2 + 0.9],
      [hw + 0.25, 0, 0.45, hd * 2 + 0.9],
    ];
    rails.forEach(([x, z, sx, sz], i) => {
      const rail = new pc.Entity(`Rail_${i}`);
      rail.addComponent('render', { type: 'box', material: this.mats.rail });
      rail.setLocalScale(sx, 0.6, sz);
      rail.setPosition(x, 0.3, z);
      this.app.root.addChild(rail);
    });

    // 4 symmetric cover pillars with glowing top trim
    for (const p of ARENA_CONFIG.arena.pillars) {
      const pil = new pc.Entity(`Pillar_${p.id}`);
      pil.addComponent('render', { type: 'box', material: this.mats.pillar });
      pil.setLocalScale(p.halfSize * 2, 1.85, p.halfSize * 2);
      pil.setPosition(p.x, 0.925, p.z);
      this.app.root.addChild(pil);

      const cap = new pc.Entity(`PillarTrim_${p.id}`);
      cap.addComponent('render', { type: 'box', material: this.mats.pillarAccent });
      cap.setLocalScale(p.halfSize * 2 + 0.08, 0.14, p.halfSize * 2 + 0.08);
      cap.setPosition(p.x, 1.9, p.z);
      this.app.root.addChild(cap);
    }
  }

  public screenToArenaPoint(clientX: number, clientY: number): { x: number; z: number } | null {
    const cam = this.cameraEntity.camera;
    if (!cam) return null;
    const from = cam.screenToWorld(clientX, clientY, cam.nearClip);
    const to = cam.screenToWorld(clientX, clientY, cam.farClip);
    const dirY = to.y - from.y;
    if (Math.abs(dirY) < 1e-5) return null;
    const t = -from.y / dirY;
    if (t < 0) return null;
    return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
  }

  private _createEnemyEntity(e: SimEnemy): { root: pc.Entity; core?: pc.Entity; kind: string } {
    const root = new pc.Entity(`Enemy_${e.id}`);
    if (e.kind === 'scout') {
      const body = new pc.Entity('ScoutCone');
      body.addComponent('render', { type: 'cone', material: this.mats.scout });
      body.setLocalScale(1.15, 1.35, 1.15);
      body.setLocalPosition(0, 0.65, 0);
      root.addChild(body);
      this.app.root.addChild(root);
      return { root, kind: e.kind };
    }
    if (e.kind === 'turret') {
      const body = new pc.Entity('TurretOct');
      body.addComponent('render', { type: 'cylinder', material: this.mats.turret });
      body.setLocalScale(1.5, 0.95, 1.5);
      body.setLocalPosition(0, 0.5, 0);
      root.addChild(body);
      this.app.root.addChild(root);
      return { root, kind: e.kind };
    }
    if (e.kind === 'charger') {
      const body = new pc.Entity('ChargerHull');
      body.addComponent('render', { type: 'box', material: this.mats.charger });
      body.setLocalScale(1.9, 1.2, 1.9);
      body.setLocalPosition(0, 0.65, 0);
      root.addChild(body);
      this.app.root.addChild(root);
      return { root, kind: e.kind };
    }
    // Boss: Aegis Dreadnought multi-part dreadnought
    const hull = new pc.Entity('BossHull');
    hull.addComponent('render', { type: 'box', material: this.mats.bossHull });
    hull.setLocalScale(4.6, 1.25, 2.5);
    hull.setLocalPosition(0, 0.9, 0);
    root.addChild(hull);

    const wingL = new pc.Entity('BossWingL');
    wingL.addComponent('render', { type: 'box', material: this.mats.pillar });
    wingL.setLocalScale(1.5, 0.85, 3.2);
    wingL.setLocalPosition(-2.6, 0.75, 0.35);
    root.addChild(wingL);

    const wingR = new pc.Entity('BossWingR');
    wingR.addComponent('render', { type: 'box', material: this.mats.pillar });
    wingR.setLocalScale(1.5, 0.85, 3.2);
    wingR.setLocalPosition(2.6, 0.75, 0.35);
    root.addChild(wingR);

    const core = new pc.Entity('BossReactorCore');
    core.addComponent('render', { type: 'sphere', material: this.mats.bossCoreP1 });
    core.setLocalScale(1.55, 1.55, 1.55);
    core.setLocalPosition(0, 1.55, 0);
    root.addChild(core);

    this.app.root.addChild(root);
    return { root, core, kind: e.kind };
  }

  public sync(sim: OrbitSweeperSimulation, aimWorldX: number, aimWorldZ: number): void {
    const p = sim.player;
    this.playerRoot.setPosition(p.x, 0, p.z);
    // PlayCanvas Y rotation: angle 0 = +X, angle PI/2 = +Z -> deg = -angle * 180 / PI
    this.playerTurret.setLocalEulerAngles(0, (-p.aimAngle * 180) / Math.PI, 0);
    this.playerShieldRing.enabled = p.shields > 0;
    this.playerShieldRing.setLocalEulerAngles(0, sim.elapsed * 95, 0);

    const hullRender = this.playerCoreMesh.render;
    if (hullRender) {
      hullRender.material = p.invulnerable
        ? this.mats.playerDash
        : p.hitFlashTimer > 0
          ? this.mats.playerHit
          : this.mats.playerHull;
    }

    this.aimReticle.setPosition(aimWorldX, 0.08, aimWorldZ);
    this.aimReticle.setEulerAngles(0, sim.elapsed * 120, 0);

    // Subtle camera tracking + hit shake
    const shakeX = sim.shakeTimer > 0 ? Math.sin(sim.elapsed * 75) * 0.42 : 0;
    const shakeZ = sim.shakeTimer > 0 ? Math.cos(sim.elapsed * 63) * 0.42 : 0;
    this.cameraEntity.setPosition(p.x * 0.16 + shakeX, 27.5, 16.5 + p.z * 0.14 + shakeZ);
    this.cameraEntity.lookAt(p.x * 0.12, 0, p.z * 0.12);

    // Sync enemies
    const liveEnemyIds = new Set<number>();
    for (const e of sim.enemies) {
      liveEnemyIds.add(e.id);
      let entry = this.enemyEntities.get(e.id);
      if (!entry) {
        entry = this._createEnemyEntity(e);
        this.enemyEntities.set(e.id, entry);
      }
      entry.root.setPosition(e.x, 0, e.z);
      if (e.kind !== 'boss') {
        entry.root.setEulerAngles(0, sim.elapsed * (e.kind === 'scout' ? 140 : 60), 0);
      } else if (entry.core?.render) {
        entry.core.render.material = e.phase === 2 ? this.mats.bossCoreP2 : this.mats.bossCoreP1;
        const pulse = 1.45 + Math.sin(sim.elapsed * (e.phase === 2 ? 12 : 5)) * 0.16;
        entry.core.setLocalScale(pulse, pulse, pulse);
      }
    }
    for (const [id, entry] of this.enemyEntities.entries()) {
      if (!liveEnemyIds.has(id)) {
        entry.root.destroy();
        this.enemyEntities.delete(id);
      }
    }

    // Sync bullets
    const liveBulletIds = new Set<number>();
    for (const b of sim.bullets) {
      liveBulletIds.add(b.id);
      let ent = this.bulletEntities.get(b.id);
      if (!ent) {
        ent = new pc.Entity(`Bullet_${b.id}`);
        ent.addComponent('render', {
          type: 'sphere',
          material: b.fromPlayer ? this.mats.bulletPlayer : this.mats.bulletEnemy,
        });
        const sc = b.fromPlayer ? 0.42 : 0.56;
        ent.setLocalScale(sc, sc, sc);
        this.app.root.addChild(ent);
        this.bulletEntities.set(b.id, ent);
      }
      ent.setPosition(b.x, 0.72, b.z);
    }
    for (const [id, ent] of this.bulletEntities.entries()) {
      if (!liveBulletIds.has(id)) {
        ent.destroy();
        this.bulletEntities.delete(id);
      }
    }

    // Sync pickups
    const livePickupIds = new Set<number>();
    for (const pk of sim.pickups) {
      livePickupIds.add(pk.id);
      let ent = this.pickupEntities.get(pk.id);
      if (!ent) {
        ent = new pc.Entity(`Pickup_${pk.id}`);
        ent.addComponent('render', { type: 'sphere', material: this.mats.pickupShield });
        ent.setLocalScale(0.92, 0.92, 0.92);
        this.app.root.addChild(ent);
        this.pickupEntities.set(pk.id, ent);
      }
      ent.setPosition(pk.x, 0.7 + Math.sin(pk.age * 5) * 0.22, pk.z);
      ent.setEulerAngles(0, pk.age * 110, 0);
    }
    for (const [id, ent] of this.pickupEntities.entries()) {
      if (!livePickupIds.has(id)) {
        ent.destroy();
        this.pickupEntities.delete(id);
      }
    }

    // Sync particles
    const livePtIds = new Set<number>();
    for (const pt of sim.particles) {
      livePtIds.add(pt.id);
      let ent = this.particleEntities.get(pt.id);
      if (!ent) {
        ent = new pc.Entity(`Pt_${pt.id}`);
        const mat =
          pt.color === 'red'
            ? this.mats.particleRed
            : pt.color === 'orange'
              ? this.mats.particleOrange
              : this.mats.particleCyan;
        ent.addComponent('render', { type: 'box', material: mat });
        this.app.root.addChild(ent);
        this.particleEntities.set(pt.id, ent);
      }
      const s = 0.36 * (pt.life / pt.maxLife);
      ent.setLocalScale(s, s, s);
      ent.setPosition(pt.x, 0.7, pt.z);
    }
    for (const [id, ent] of this.particleEntities.entries()) {
      if (!livePtIds.has(id)) {
        ent.destroy();
        this.particleEntities.delete(id);
      }
    }
  }
}
