export type GamePhase = 'playing' | 'paused' | 'victory' | 'defeat';
export type EnemyKind = 'scout' | 'turret' | 'charger' | 'boss';

export interface InputState {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  firing: boolean;
  dashPressed: boolean;
}

export interface PlayerState {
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
}

export interface EnemyState {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  phase: 1 | 2;
}

export interface BulletState {
  id: number;
  fromPlayer: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
}

export interface PickupState {
  id: number;
  kind: 'shield';
  x: number;
  z: number;
  radius: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  wave: number;
  totalWaves: number;
  score: number;
  kills: number;
  elapsed: number;
  player: PlayerState;
  enemies: EnemyState[];
  boss: EnemyState | null;
  bulletsCount: number;
  pickupsCount: number;
}
