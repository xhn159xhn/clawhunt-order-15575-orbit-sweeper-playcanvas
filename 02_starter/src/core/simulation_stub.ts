import config from '../arena_config.json';
import type { GameSnapshot, InputState, PlayerState } from './types';

/**
 * Starter simulation stub.
 * TODO (per 01_spec/requirements.md R2–R10):
 *  - Implement diagonal-normalized movement + arena/pillar collision separation (R2)
 *  - Implement weapon fire cooldown, heat buildup, overheat lockout & cooling (R3)
 *  - Implement Space/Shift dash velocity burst + invulnerability frames + cooldown (R4)
 *  - Implement 3 enemy archetypes + 3-wave progression (R5)
 *  - Implement shield orb drops & shield-first damage absorption (R6)
 *  - Implement 2-phase Aegis Dreadnought Boss fight + Victory/Defeat transitions (R7)
 */
export class StarterSimulation {
  public player: PlayerState = {
    x: 0,
    z: 6,
    vx: 0,
    vz: 0,
    aimAngle: -Math.PI / 2,
    hp: config.player.maxHp,
    maxHp: config.player.maxHp,
    shields: config.player.initialShields,
    maxShields: config.player.maxShields,
    heat: 0,
    overheated: false,
    dashTimer: 0,
    dashCooldownTimer: 0,
    invulnerable: false,
  };

  public step(dt: number, input: InputState): void {
    // Minimal placeholder movement only — candidates must implement full R2–R7 logic.
    const speed = config.player.speed;
    this.player.x = Math.max(-config.arena.halfWidth, Math.min(config.arena.halfWidth, this.player.x + input.moveX * speed * dt));
    this.player.z = Math.max(-config.arena.halfDepth, Math.min(config.arena.halfDepth, this.player.z + input.moveZ * speed * dt));
    this.player.aimAngle = Math.atan2(input.aimZ - this.player.z, input.aimX - this.player.x);
  }

  public snapshot(): GameSnapshot {
    return {
      phase: 'playing',
      wave: 1,
      totalWaves: config.waves.length,
      score: 0,
      kills: 0,
      elapsed: 0,
      player: { ...this.player },
      enemies: [],
      boss: null,
      bulletsCount: 0,
      pickupsCount: 0,
    };
  }
}
