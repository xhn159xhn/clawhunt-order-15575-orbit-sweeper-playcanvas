export const ARENA_CONFIG = {
  arena: {
    halfWidth: 18,
    halfDepth: 12,
    pillars: [
      { id: 'nw', x: -7.5, z: -4.5, halfSize: 1.35 },
      { id: 'ne', x: 7.5, z: -4.5, halfSize: 1.35 },
      { id: 'sw', x: -7.5, z: 4.5, halfSize: 1.35 },
      { id: 'se', x: 7.5, z: 4.5, halfSize: 1.35 },
    ],
  },
  player: {
    radius: 0.72,
    maxHp: 100,
    maxShields: 3,
    initialShields: 1,
    speed: 10.5,
    dashSpeed: 28.0,
    dashDuration: 0.22,
    dashCooldown: 1.8,
    fireRate: 8.5,
    heatPerShot: 9,
    heatCoolDelay: 0.25,
    heatCoolRate: 34,
    overheatResetAt: 35,
    bulletSpeed: 29.0,
    bulletDamage: 18,
  },
  waves: [
    {
      wave: 1,
      spawns: [
        { kind: 'scout', x: -14, z: -9 },
        { kind: 'scout', x: 14, z: -9 },
        { kind: 'turret', x: 0, z: -9.5 },
        { kind: 'scout', x: -14, z: 9 },
      ],
    },
    {
      wave: 2,
      spawns: [
        { kind: 'scout', x: -15, z: -8 },
        { kind: 'turret', x: -10, z: -9.5 },
        { kind: 'turret', x: 10, z: -9.5 },
        { kind: 'charger', x: 0, z: -9.5 },
        { kind: 'scout', x: 15, z: 8 },
      ],
    },
    {
      wave: 3,
      spawns: [
        { kind: 'charger', x: -11, z: -9.5 },
        { kind: 'charger', x: 11, z: -9.5 },
        { kind: 'turret', x: -15, z: 0 },
        { kind: 'turret', x: 15, z: 0 },
        { kind: 'scout', x: -6, z: 9.5 },
        { kind: 'scout', x: 6, z: 9.5 },
      ],
    },
  ],
  boss: {
    name: 'AEGIS DREADNOUGHT',
    maxHp: 480,
    radius: 2.1,
    spawnX: 0,
    spawnZ: -7.5,
    phase2Threshold: 0.5,
  },
};

const ENEMY_SPECS = {
  scout: { hp: 36, speed: 6.4, radius: 0.68, score: 120, contactDmg: 18, fireInterval: 999 },
  turret: { hp: 54, speed: 3.6, radius: 0.82, score: 200, contactDmg: 16, fireInterval: 1.35 },
  charger: { hp: 96, speed: 2.4, radius: 1.05, score: 320, contactDmg: 24, fireInterval: 1.75 },
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function resolveCircleVsBox(x, z, r, bx, bz, half) {
  const cx = clamp(x, bx - half, bx + half);
  const cz = clamp(z, bz - half, bz + half);
  const dx = x - cx;
  const dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return { x, z, hit: false };
  const d = Math.sqrt(d2);
  if (d > 1e-5) {
    const push = r - d;
    return { x: x + (dx / d) * push, z: z + (dz / d) * push, hit: true };
  }
  const ox = half + r - Math.abs(x - bx);
  const oz = half + r - Math.abs(z - bz);
  if (ox < oz) return { x: x + (x >= bx ? ox : -ox), z, hit: true };
  return { x, z: z + (z >= bz ? oz : -oz), hit: true };
}

function pointHitsPillar(x, z, r) {
  for (const p of ARENA_CONFIG.arena.pillars) {
    const cx = clamp(x, p.x - p.halfSize, p.x + p.halfSize);
    const cz = clamp(z, p.z - p.halfSize, p.z + p.halfSize);
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

/**
 * Deterministic fixed-timestep simulation for Orbit Sweeper (zero DOM dependencies).
 * Shared directly between the PlayCanvas browser app and Node automated tests.
 */
export class OrbitSweeperSimulation {
  constructor() {
    this.nextId = 1;
    this.reset();
  }

  reset() {
    const pc = ARENA_CONFIG.player;
    this.phase = 'playing'; // 'playing' | 'paused' | 'victory' | 'defeat'
    this.wave = 1;
    this.totalWaves = ARENA_CONFIG.waves.length;
    this.bossActive = false;
    this.waveDelayTimer = 0;
    this.score = 0;
    this.kills = 0;
    this.elapsed = 0;
    this.shakeTimer = 0;
    this.events = [];

    this.player = {
      x: 0,
      z: 6.5,
      vx: 0,
      vz: 0,
      aimAngle: -Math.PI / 2,
      hp: pc.maxHp,
      maxHp: pc.maxHp,
      shields: pc.initialShields,
      maxShields: pc.maxShields,
      heat: 0,
      overheated: false,
      fireCooldown: 0,
      sinceLastShot: 1,
      dashTimer: 0,
      dashCooldownTimer: 0,
      dashDirX: 0,
      dashDirZ: -1,
      invulnerable: false,
      hitFlashTimer: 0,
    };

    this.enemies = [];
    this.bullets = [];
    this.pickups = [];
    this.particles = [];
    this._spawnWave(1);
  }

  togglePause() {
    if (this.phase === 'playing') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'playing';
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  _emit(type, payload = {}) {
    this.events.push({ type, ...payload });
  }

  _spawnWave(waveNum) {
    const def = ARENA_CONFIG.waves[waveNum - 1];
    if (!def) return;
    for (const sp of def.spawns) {
      this._spawnEnemy(sp.kind, sp.x, sp.z);
    }
    this._emit('wave_start', { wave: waveNum });
  }

  _spawnEnemy(kind, x, z) {
    const s = ENEMY_SPECS[kind];
    this.enemies.push({
      id: this.nextId++,
      kind,
      x,
      z,
      vx: 0,
      vz: 0,
      hp: s.hp,
      maxHp: s.hp,
      radius: s.radius,
      score: s.score,
      contactDmg: s.contactDmg,
      fireTimer: kind === 'scout' ? 999 : 0.7 + ((this.nextId * 0.23) % 0.6),
      strafeSign: this.nextId % 2 === 0 ? 1 : -1,
      phase: 1,
      hitFlash: 0,
    });
  }

  _spawnBoss() {
    const b = ARENA_CONFIG.boss;
    this.bossActive = true;
    this.enemies.push({
      id: this.nextId++,
      kind: 'boss',
      x: b.spawnX,
      z: b.spawnZ,
      vx: 0,
      vz: 0,
      hp: b.maxHp,
      maxHp: b.maxHp,
      radius: b.radius,
      score: 1500,
      contactDmg: 30,
      fireTimer: 1.0,
      escortTimer: 4.5,
      spiralAngle: 0,
      patrolTime: 0,
      phase: 1,
      hitFlash: 0,
    });
    this._emit('boss_spawn', { name: b.name });
  }

  _spawnShieldPickup(x, z) {
    const aw = ARENA_CONFIG.arena.halfWidth - 1.5;
    const ad = ARENA_CONFIG.arena.halfDepth - 1.5;
    this.pickups.push({
      id: this.nextId++,
      kind: 'shield',
      x: clamp(x, -aw, aw),
      z: clamp(z, -ad, ad),
      radius: 0.75,
      age: 0,
    });
  }

  _spawnBurst(x, z, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (this.elapsed % 1);
      const spd = 3.5 + (i % 3) * 2.2;
      this.particles.push({
        id: this.nextId++,
        x,
        z,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd,
        life: 0.32,
        maxLife: 0.32,
        color,
      });
    }
  }

  _applyPlayerDamage(amount) {
    const p = this.player;
    if (p.invulnerable || this.phase !== 'playing') return false;
    if (p.shields > 0) {
      p.shields -= 1;
      p.hitFlashTimer = 0.2;
      this.shakeTimer = 0.14;
      this._spawnBurst(p.x, p.z, 'cyan', 10);
      this._emit('shield_absorb', { shields: p.shields });
      return true;
    }
    p.hp = Math.max(0, p.hp - amount);
    p.hitFlashTimer = 0.22;
    this.shakeTimer = 0.2;
    this._spawnBurst(p.x, p.z, 'red', 10);
    this._emit('player_hit', { hp: p.hp });
    if (p.hp <= 0) {
      this.phase = 'defeat';
      this._emit('defeat', { score: this.score });
    }
    return true;
  }

  _constrainEntity(ent) {
    const aw = ARENA_CONFIG.arena.halfWidth - ent.radius;
    const ad = ARENA_CONFIG.arena.halfDepth - ent.radius;
    ent.x = clamp(ent.x, -aw, aw);
    ent.z = clamp(ent.z, -ad, ad);
    for (const pil of ARENA_CONFIG.arena.pillars) {
      const res = resolveCircleVsBox(ent.x, ent.z, ent.radius, pil.x, pil.z, pil.halfSize);
      ent.x = res.x;
      ent.z = res.z;
    }
  }

  step(dt, input = {}) {
    if (this.phase !== 'playing') return;
    const h = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += h;
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - h);

    const p = this.player;
    const pc = ARENA_CONFIG.player;

    // 1. Normalize directional movement input (R2)
    let mx = Number(input.moveX || 0);
    let mz = Number(input.moveZ || 0);
    const mLen = Math.hypot(mx, mz);
    if (mLen > 1e-4) {
      mx /= mLen;
      mz /= mLen;
    }

    // Aim angle (R2)
    if (typeof input.aimX === 'number' && typeof input.aimZ === 'number') {
      const dx = input.aimX - p.x;
      const dz = input.aimZ - p.z;
      if (dx * dx + dz * dz > 1e-4) {
        p.aimAngle = Math.atan2(dz, dx);
      }
    }

    // 2. Dash & invulnerability frames (R4)
    if (p.dashCooldownTimer > 0) p.dashCooldownTimer = Math.max(0, p.dashCooldownTimer - h);
    if (input.dashPressed && p.dashTimer <= 0 && p.dashCooldownTimer <= 0) {
      p.dashTimer = pc.dashDuration;
      p.dashCooldownTimer = pc.dashCooldown;
      if (mLen > 1e-4) {
        p.dashDirX = mx;
        p.dashDirZ = mz;
      } else {
        p.dashDirX = Math.cos(p.aimAngle);
        p.dashDirZ = Math.sin(p.aimAngle);
      }
      this._spawnBurst(p.x, p.z, 'cyan', 6);
      this._emit('dash', { x: p.x, z: p.z });
    }

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - h);
      p.invulnerable = p.dashTimer > 0;
      p.vx = p.dashDirX * pc.dashSpeed;
      p.vz = p.dashDirZ * pc.dashSpeed;
    } else {
      p.invulnerable = false;
      p.vx = mx * pc.speed;
      p.vz = mz * pc.speed;
    }

    p.x += p.vx * h;
    p.z += p.vz * h;
    this._constrainEntity({
      get x() { return p.x; }, set x(v) { p.x = v; },
      get z() { return p.z; }, set z(v) { p.z = v; },
      radius: pc.radius,
    });
    if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - h);

    // 3. Weapon heat, overheat lockout & firing (R3)
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - h);
    p.sinceLastShot += h;

    if (input.firing && !p.overheated && p.fireCooldown <= 0) {
      p.fireCooldown = 1 / pc.fireRate;
      p.sinceLastShot = 0;
      p.heat = Math.min(100, p.heat + pc.heatPerShot);
      const dirX = Math.cos(p.aimAngle);
      const dirZ = Math.sin(p.aimAngle);
      this.bullets.push({
        id: this.nextId++,
        fromPlayer: true,
        x: p.x + dirX * 0.95,
        z: p.z + dirZ * 0.95,
        vx: dirX * pc.bulletSpeed,
        vz: dirZ * pc.bulletSpeed,
        damage: pc.bulletDamage,
        radius: 0.24,
        life: 1.8,
      });
      this._emit('shot');
      if (p.heat >= 100) {
        p.overheated = true;
        this._emit('overheat');
      }
    }

    if (p.overheated || p.sinceLastShot >= pc.heatCoolDelay) {
      p.heat = Math.max(0, p.heat - pc.heatCoolRate * h);
      if (p.overheated && p.heat <= pc.overheatResetAt) {
        p.overheated = false;
      }
    }

    // 4. Update enemies & Boss AI (R5 & R7)
    for (const e of this.enemies) {
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - h);
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const ux = dx / dist;
      const uz = dz / dist;

      if (e.kind === 'scout') {
        const spd = ENEMY_SPECS.scout.speed;
        e.vx = ux * spd;
        e.vz = uz * spd;
        e.x += e.vx * h;
        e.z += e.vz * h;
        this._constrainEntity(e);
      } else if (e.kind === 'turret') {
        const spd = ENEMY_SPECS.turret.speed;
        const radial = dist > 9.5 ? 0.6 : dist < 6.0 ? -0.5 : 0;
        const tx = -uz * e.strafeSign;
        const tz = ux * e.strafeSign;
        e.vx = (ux * radial + tx) * spd;
        e.vz = (uz * radial + tz) * spd;
        e.x += e.vx * h;
        e.z += e.vz * h;
        this._constrainEntity(e);
        e.fireTimer -= h;
        if (e.fireTimer <= 0) {
          e.fireTimer = ENEMY_SPECS.turret.fireInterval;
          this._fireEnemyBullet(e.x, e.z, Math.atan2(dz, dx), 13.5, 16);
        }
      } else if (e.kind === 'charger') {
        const spd = ENEMY_SPECS.charger.speed;
        e.vx = ux * spd;
        e.vz = uz * spd;
        e.x += e.vx * h;
        e.z += e.vz * h;
        this._constrainEntity(e);
        e.fireTimer -= h;
        if (e.fireTimer <= 0) {
          e.fireTimer = ENEMY_SPECS.charger.fireInterval;
          const base = Math.atan2(dz, dx);
          for (const off of [-0.24, 0, 0.24]) {
            this._fireEnemyBullet(e.x, e.z, base + off, 12.0, 18);
          }
        }
      } else if (e.kind === 'boss') {
        e.patrolTime += h;
        if (e.phase === 1 && e.hp <= e.maxHp * ARENA_CONFIG.boss.phase2Threshold) {
          e.phase = 2;
          this.shakeTimer = 0.35;
          this._spawnBurst(e.x, e.z, 'orange', 16);
          this._emit('boss_phase2');
        }
        const patrolSpeed = e.phase === 2 ? 1.45 : 0.9;
        const targetX = Math.sin(e.patrolTime * patrolSpeed) * 11.5;
        const targetZ = -8.6 + Math.cos(e.patrolTime * 0.65) * 0.8;
        e.x += (targetX - e.x) * Math.min(1, 3.0 * h);
        e.z += (targetZ - e.z) * Math.min(1, 3.0 * h);

        e.fireTimer -= h;
        if (e.fireTimer <= 0) {
          const aim = Math.atan2(dz, dx);
          if (e.phase === 1) {
            e.fireTimer = 1.25;
            for (const off of [-0.42, -0.21, 0, 0.21, 0.42]) {
              this._fireEnemyBullet(e.x, e.z, aim + off, 13.0, 18);
            }
          } else {
            e.fireTimer = 0.85;
            e.spiralAngle += 0.35;
            const spokes = 10;
            for (let k = 0; k < spokes; k++) {
              const ang = e.spiralAngle + (Math.PI * 2 * k) / spokes;
              this._fireEnemyBullet(e.x, e.z, ang, 12.2, 20);
            }
            this._fireEnemyBullet(e.x, e.z, aim, 15.5, 20);
          }
        }
        e.escortTimer -= h;
        if (e.escortTimer <= 0 && this.enemies.length < 4) {
          e.escortTimer = e.phase === 2 ? 4.2 : 5.2;
          this._spawnEnemy('scout', clamp(e.x + (this.nextId % 2 === 0 ? 3.5 : -3.5), -15, 15), e.z + 2.4);
        }
      }

      // Enemy contact damage against player
      const cdx = p.x - e.x;
      const cdz = p.z - e.z;
      const minDist = pc.radius + e.radius;
      if (cdx * cdx + cdz * cdz < minDist * minDist) {
        if (!p.invulnerable) {
          this._applyPlayerDamage(e.contactDmg);
          const d = Math.hypot(cdx, cdz) || 1;
          p.x += (cdx / d) * 1.1;
          p.z += (cdz / d) * 1.1;
          this._constrainEntity({
            get x() { return p.x; }, set x(v) { p.x = v; },
            get z() { return p.z; }, set z(v) { p.z = v; },
            radius: pc.radius,
          });
        }
      }
    }

    // 5. Update bullets & collisions
    const nextBullets = [];
    const aw = ARENA_CONFIG.arena.halfWidth;
    const ad = ARENA_CONFIG.arena.halfDepth;
    for (const b of this.bullets) {
      b.x += b.vx * h;
      b.z += b.vz * h;
      b.life -= h;
      if (b.life <= 0 || Math.abs(b.x) > aw || Math.abs(b.z) > ad || pointHitsPillar(b.x, b.z, b.radius)) {
        this._spawnBurst(b.x, b.z, b.fromPlayer ? 'cyan' : 'orange', 3);
        continue;
      }

      let consumed = false;
      if (b.fromPlayer) {
        for (const e of this.enemies) {
          const dx = b.x - e.x;
          const dz = b.z - e.z;
          const rr = b.radius + e.radius;
          if (dx * dx + dz * dz <= rr * rr) {
            e.hp -= b.damage;
            e.hitFlash = 0.08;
            consumed = true;
            this._spawnBurst(b.x, b.z, 'cyan', 4);
            this._emit('hit', { kind: e.kind });
            break;
          }
        }
      } else {
        const dx = b.x - p.x;
        const dz = b.z - p.z;
        const rr = b.radius + pc.radius;
        if (dx * dx + dz * dz <= rr * rr) {
          consumed = true;
          this._applyPlayerDamage(b.damage);
        }
      }
      if (!consumed) nextBullets.push(b);
    }
    this.bullets = nextBullets;

    // 6. Remove dead enemies, score, drop shield pickups (R6) & Boss victory (R7)
    const alive = [];
    let bossDefeated = false;
    for (const e of this.enemies) {
      if (e.hp <= 0) {
        this.score += e.score;
        this.kills += 1;
        this._spawnBurst(e.x, e.z, e.kind === 'boss' ? 'red' : 'orange', e.kind === 'boss' ? 24 : 10);
        if (e.kind === 'boss') {
          bossDefeated = true;
          this._emit('boss_kill', { score: this.score });
        } else {
          this._emit('enemy_kill', { kind: e.kind, kills: this.kills });
          if (this.kills % 3 === 0) {
            this._spawnShieldPickup(e.x, e.z);
          }
        }
      } else {
        alive.push(e);
      }
    }
    this.enemies = alive;

    if (bossDefeated) {
      this.enemies = [];
      this.bullets = [];
      this.phase = 'victory';
      return;
    }

    // 7. Pickups (R6)
    const remainPickups = [];
    for (const pk of this.pickups) {
      pk.age += h;
      const dx = p.x - pk.x;
      const dz = p.z - pk.z;
      const rr = pc.radius + pk.radius + 0.35;
      if (dx * dx + dz * dz <= rr * rr) {
        p.shields = Math.min(pc.maxShields, p.shields + 1);
        this.score += 50;
        this._spawnBurst(pk.x, pk.z, 'cyan', 8);
        this._emit('pickup', { shields: p.shields });
      } else {
        remainPickups.push(pk);
      }
    }
    this.pickups = remainPickups;

    // 8. Particles
    this.particles = this.particles.filter((pt) => {
      pt.x += pt.vx * h;
      pt.z += pt.vz * h;
      pt.life -= h;
      return pt.life > 0;
    });

    // 9. Wave progression -> Boss spawn (R5 & R7)
    if (!this.bossActive && this.enemies.length === 0) {
      this.waveDelayTimer += h;
      if (this.waveDelayTimer >= 0.8) {
        this.waveDelayTimer = 0;
        if (this.wave < this.totalWaves) {
          this._spawnShieldPickup(0, 0);
          this.wave += 1;
          this._spawnWave(this.wave);
        } else {
          this._spawnShieldPickup(0, 2);
          this._spawnBoss();
        }
      }
    }
  }

  _fireEnemyBullet(x, z, angle, speed, damage) {
    this.bullets.push({
      id: this.nextId++,
      fromPlayer: false,
      x: x + Math.cos(angle) * 0.9,
      z: z + Math.sin(angle) * 0.9,
      vx: Math.cos(angle) * speed,
      vz: Math.sin(angle) * speed,
      damage,
      radius: 0.28,
      life: 4.0,
    });
  }

  snapshot() {
    const boss = this.enemies.find((e) => e.kind === 'boss') || null;
    return {
      phase: this.phase,
      wave: this.wave,
      totalWaves: this.totalWaves,
      bossActive: this.bossActive,
      score: this.score,
      kills: this.kills,
      elapsed: Number(this.elapsed.toFixed(3)),
      player: {
        x: Number(this.player.x.toFixed(3)),
        z: Number(this.player.z.toFixed(3)),
        vx: Number(this.player.vx.toFixed(3)),
        vz: Number(this.player.vz.toFixed(3)),
        aimAngle: Number(this.player.aimAngle.toFixed(3)),
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        shields: this.player.shields,
        maxShields: this.player.maxShields,
        heat: Number(this.player.heat.toFixed(2)),
        overheated: this.player.overheated,
        dashTimer: Number(this.player.dashTimer.toFixed(3)),
        dashCooldownTimer: Number(this.player.dashCooldownTimer.toFixed(3)),
        invulnerable: this.player.invulnerable,
      },
      enemies: this.enemies.map((e) => ({
        id: e.id,
        kind: e.kind,
        x: Number(e.x.toFixed(2)),
        z: Number(e.z.toFixed(2)),
        hp: e.hp,
        maxHp: e.maxHp,
        radius: e.radius,
        phase: e.phase,
      })),
      boss: boss
        ? {
            id: boss.id,
            kind: boss.kind,
            x: Number(boss.x.toFixed(2)),
            z: Number(boss.z.toFixed(2)),
            hp: boss.hp,
            maxHp: boss.maxHp,
            phase: boss.phase,
          }
        : null,
      bulletsCount: this.bullets.length,
      pickupsCount: this.pickups.length,
    };
  }
}
