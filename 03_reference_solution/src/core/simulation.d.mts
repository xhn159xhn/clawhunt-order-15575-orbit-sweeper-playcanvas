export interface ArenaPillar {
  id: string;
  x: number;
  z: number;
  halfSize: number;
}

export interface ArenaConfig {
  arena: {
    halfWidth: number;
    halfDepth: number;
    pillars: ArenaPillar[];
  };
  player: {
    radius: number;
    maxHp: number;
    maxShields: number;
    initialShields: number;
    speed: number;
    dashSpeed: number;
    dashDuration: number;
    dashCooldown: number;
    fireRate: number;
    heatPerShot: number;
    heatCoolDelay: number;
    heatCoolRate: number;
    overheatResetAt: number;
    bulletSpeed: number;
    bulletDamage: number;
  };
  waves: Array<{ wave: number; spawns: Array<{ kind: string; x: number; z: number }> }>;
  boss: {
    name: string;
    maxHp: number;
    radius: number;
    spawnX: number;
    spawnZ: number;
    phase2Threshold: number;
  };
}

export declare const ARENA_CONFIG: ArenaConfig;

export interface SimInput {
  moveX?: number;
  moveZ?: number;
  aimX?: number;
  aimZ?: number;
  firing?: boolean;
  dashPressed?: boolean;
}

export interface SimEnemy {
  id: number;
  kind: 'scout' | 'turret' | 'charger' | 'boss';
  x: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  radius: number;
  phase: 1 | 2;
  hitFlash: number;
}

export interface SimBullet {
  id: number;
  fromPlayer: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
  life: number;
}

export interface SimPickup {
  id: number;
  kind: 'shield';
  x: number;
  z: number;
  radius: number;
  age: number;
}

export interface SimParticle {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface SimEvent {
  type: string;
  [key: string]: unknown;
}

export interface GameSnapshot {
  phase: 'playing' | 'paused' | 'victory' | 'defeat';
  wave: number;
  totalWaves: number;
  bossActive: boolean;
  score: number;
  kills: number;
  elapsed: number;
  player: {
    x: number;
    z: number;
    vx: number;
    vz: number;
    aimAngle: number;
    hp: number;
    maxHp: number;
    shields: number;
    maxShields: number;
    heat: number;
    overheated: boolean;
    dashTimer: number;
    dashCooldownTimer: number;
    invulnerable: boolean;
  };
  enemies: Array<{
    id: number;
    kind: 'scout' | 'turret' | 'charger' | 'boss';
    x: number;
    z: number;
    hp: number;
    maxHp: number;
    radius: number;
    phase: 1 | 2;
  }>;
  boss: {
    id: number;
    kind: 'boss';
    x: number;
    z: number;
    hp: number;
    maxHp: number;
    phase: 1 | 2;
  } | null;
  bulletsCount: number;
  pickupsCount: number;
}

export declare class OrbitSweeperSimulation {
  phase: 'playing' | 'paused' | 'victory' | 'defeat';
  wave: number;
  totalWaves: number;
  bossActive: boolean;
  score: number;
  kills: number;
  elapsed: number;
  shakeTimer: number;
  player: {
    x: number;
    z: number;
    vx: number;
    vz: number;
    aimAngle: number;
    hp: number;
    maxHp: number;
    shields: number;
    maxShields: number;
    heat: number;
    overheated: boolean;
    dashTimer: number;
    dashCooldownTimer: number;
    invulnerable: boolean;
    hitFlashTimer: number;
  };
  enemies: SimEnemy[];
  bullets: SimBullet[];
  pickups: SimPickup[];
  particles: SimParticle[];
  constructor();
  reset(): void;
  togglePause(): void;
  drainEvents(): SimEvent[];
  step(dt: number, input?: SimInput): void;
  snapshot(): GameSnapshot;
}
