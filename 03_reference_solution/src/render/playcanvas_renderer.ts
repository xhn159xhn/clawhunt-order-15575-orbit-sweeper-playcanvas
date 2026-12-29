import * as pc from 'playcanvas';
import { ARENA_CONFIG, type OrbitSweeperSimulation, type SimEnemy } from '../core/simulation.mjs';

interface MatOptions {
  diffuse: [number, number, number];
  emissive?: [number, number, number];
  emissiveIntensity?: number;
  metalness?: number;
  gloss?: number;
  opacity?: number;
  blendType?: number;
  depthWrite?: boolean;
  diffuseMap?: pc.Texture;
  emissiveMap?: pc.Texture;
  opacityMap?: pc.Texture;
  opacityMapChannel?: string;
  cull?: number;
}

function makeMat(opts: MatOptions): pc.StandardMaterial {
  const m = new pc.StandardMaterial();
  m.diffuse = new pc.Color(opts.diffuse[0], opts.diffuse[1], opts.diffuse[2]);
  const em = opts.emissive ?? [0, 0, 0];
  m.emissive = new pc.Color(em[0], em[1], em[2]);
  if (opts.emissiveIntensity !== undefined) {
    m.emissiveIntensity = opts.emissiveIntensity;
  }
  m.useMetalness = true;
  m.metalness = opts.metalness ?? 0.35;
  m.gloss = opts.gloss ?? 0.65;

  if (opts.diffuseMap) m.diffuseMap = opts.diffuseMap;
  if (opts.emissiveMap) m.emissiveMap = opts.emissiveMap;
  if (opts.opacityMap) {
    m.opacityMap = opts.opacityMap;
    m.opacityMapChannel = opts.opacityMapChannel ?? 'r';
  }

  const opacity = opts.opacity ?? 1;
  if (opacity < 1 || opts.opacityMap || opts.blendType !== undefined) {
    m.opacity = opacity;
    m.blendType = opts.blendType ?? pc.BLEND_NORMAL;
  }
  if (opts.depthWrite !== undefined) {
    m.depthWrite = opts.depthWrite;
  }
  if (opts.cull !== undefined) {
    m.cull = opts.cull;
  }
  m.update();
  return m;
}

function createCanvasTexture(
  device: pc.GraphicsDevice,
  canvas: HTMLCanvasElement,
  name: string,
  clamp = true
): pc.Texture {
  const tex = new pc.Texture(device, {
    name,
    width: canvas.width,
    height: canvas.height,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: true,
    minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
    magFilter: pc.FILTER_LINEAR,
    addressU: clamp ? pc.ADDRESS_CLAMP_TO_EDGE : pc.ADDRESS_REPEAT,
    addressV: clamp ? pc.ADDRESS_CLAMP_TO_EDGE : pc.ADDRESS_REPEAT,
    anisotropy: 4,
  });
  tex.setSource(canvas);
  tex.upload();
  return tex;
}

function createDeckTextures(device: pc.GraphicsDevice): {
  diffuseTex: pc.Texture;
  emissiveTex: pc.Texture;
} {
  const size = 1024;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const ctx = diffCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const ectx = emCanvas.getContext('2d')!;

  // Base metallic deck gradient
  const bgGrad = ctx.createRadialGradient(size * 0.5, size * 0.5, 60, size * 0.5, size * 0.5, size * 0.72);
  bgGrad.addColorStop(0, '#16243a');
  bgGrad.addColorStop(0.55, '#101b2d');
  bgGrad.addColorStop(1, '#0a1220');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  // Chamfered armored deck tiles (12 x 8 tactical grid matching 36x24 world)
  const cols = 12;
  const rows = 8;
  const tw = size / cols;
  const th = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * tw;
      const y = r * th;
      const inset = 4;
      const isCenterLane = (c >= 4 && c <= 7) || (r >= 3 && r <= 4);
      const checker = (r + c) % 2 === 0;

      // Plate body fill
      ctx.fillStyle = isCenterLane
        ? checker
          ? '#182840'
          : '#15243a'
        : checker
          ? '#121f33'
          : '#0f1a2c';

      const ch = 8;
      ctx.beginPath();
      ctx.moveTo(x + inset + ch, y + inset);
      ctx.lineTo(x + tw - inset - ch, y + inset);
      ctx.lineTo(x + tw - inset, y + inset + ch);
      ctx.lineTo(x + tw - inset, y + th - inset - ch);
      ctx.lineTo(x + tw - inset - ch, y + th - inset);
      ctx.lineTo(x + inset + ch, y + th - inset);
      ctx.lineTo(x + inset, y + th - inset - ch);
      ctx.lineTo(x + inset, y + inset + ch);
      ctx.closePath();
      ctx.fill();

      // Subtle top-left metallic highlight bevel
      ctx.strokeStyle = 'rgba(130, 185, 235, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + inset, y + th - inset - ch);
      ctx.lineTo(x + inset, y + inset + ch);
      ctx.lineTo(x + inset + ch, y + inset);
      ctx.lineTo(x + tw - inset - ch, y + inset);
      ctx.stroke();

      // Subtle bottom-right dark recess bevel
      ctx.strokeStyle = 'rgba(4, 8, 16, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + tw - inset, y + inset + ch);
      ctx.lineTo(x + tw - inset, y + th - inset - ch);
      ctx.lineTo(x + tw - inset - ch, y + th - inset);
      ctx.lineTo(x + inset + ch, y + th - inset);
      ctx.stroke();

      // Inner subtle tech sub-seam
      ctx.strokeStyle = 'rgba(60, 105, 155, 0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + inset + 9, y + inset + 9, tw - (inset + 9) * 2, th - (inset + 9) * 2);

      // Corner rivets
      ctx.fillStyle = 'rgba(145, 195, 235, 0.22)';
      const rOff = 12;
      ctx.fillRect(x + rOff, y + rOff, 2.5, 2.5);
      ctx.fillRect(x + tw - rOff - 2.5, y + rOff, 2.5, 2.5);
      ctx.fillRect(x + rOff, y + th - rOff - 2.5, 2.5, 2.5);
      ctx.fillRect(x + tw - rOff - 2.5, y + th - rOff - 2.5, 2.5, 2.5);

      // Occasional subtle industrial grating slots on outer flanks
      if ((c === 1 || c === cols - 2) && r >= 1 && r <= rows - 2 && r % 2 === 1) {
        ctx.fillStyle = 'rgba(5, 10, 18, 0.55)';
        for (let s = 0; s < 5; s++) {
          ctx.fillRect(x + 18, y + 26 + s * 14, tw - 36, 5);
        }
      }
    }
  }

  // Brushed metal hairline grain across deck
  ctx.strokeStyle = 'rgba(180, 215, 250, 0.035)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 240; i++) {
    const gy = ((i * 73) % size) + 0.5;
    const gx = (i * 197) % size;
    const len = 60 + ((i * 53) % 180);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + len, gy);
    ctx.stroke();
  }

  // Major glowing cyan energy conduits connecting center -> pylons -> cardinal ports
  const hw = ARENA_CONFIG.arena.halfWidth;
  const hd = ARENA_CONFIG.arena.halfDepth;
  const toU = (wx: number) => ((wx + hw) / (hw * 2)) * size;
  const toV = (wz: number) => ((wz + hd) / (hd * 2)) * size;

  const drawConduit = (x1: number, y1: number, x2: number, y2: number, width = 4) => {
    // Dark recessed channel on diffuse
    ctx.strokeStyle = '#07111e';
    ctx.lineWidth = width + 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Cyan trace on diffuse
    ctx.strokeStyle = '#1fb6e6';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Soft glowing trace on emissive map
    ectx.save();
    ectx.shadowColor = '#1cc8ff';
    ectx.shadowBlur = 12;
    ectx.strokeStyle = '#18a8e0';
    ectx.lineWidth = width + 1;
    ectx.beginPath();
    ectx.moveTo(x1, y1);
    ectx.lineTo(x2, y2);
    ectx.stroke();

    ectx.shadowBlur = 0;
    ectx.strokeStyle = '#7de8ff';
    ectx.lineWidth = Math.max(1.5, width * 0.45);
    ectx.beginPath();
    ectx.moveTo(x1, y1);
    ectx.lineTo(x2, y2);
    ectx.stroke();
    ectx.restore();
  };

  // Cardinal main arteries
  drawConduit(size * 0.5, 44, size * 0.5, size - 44, 3.5);
  drawConduit(44, size * 0.5, size - 44, size * 0.5, 3.5);

  // Conduit branches to each of the 4 reactor pylons
  for (const pil of ARENA_CONFIG.arena.pillars) {
    const px = toU(pil.x);
    const py = toV(pil.z);
    const midX = size * 0.5 + (px - size * 0.5) * 0.45;
    drawConduit(size * 0.5, size * 0.5, midX, py, 3);
    drawConduit(midX, py, px, py, 3);
  }

  // Central Orbital Command Emblem Ring (aspect-corrected to stay perfectly circular on 36x24 deck)
  const cx = size * 0.5;
  const cy = size * 0.5;
  const aspectX = hd / hw; // 24 / 36 = 0.6667

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(aspectX, 1);

  ectx.save();
  ectx.translate(cx, cy);
  ectx.scale(aspectX, 1);

  // Armored dark ring backdrop
  ctx.fillStyle = '#0e192a';
  ctx.beginPath();
  ctx.arc(0, 0, 152, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#2b4363';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, 146, 0, Math.PI * 2);
  ctx.stroke();

  // Outer segmented cyan emblem arcs
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI / 2) + 0.16;
    const a1 = (i + 1) * (Math.PI / 2) - 0.16;

    ctx.strokeStyle = '#38d2ff';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(0, 0, 132, a0, a1);
    ctx.stroke();

    ectx.save();
    ectx.shadowColor = '#1ec8ff';
    ectx.shadowBlur = 14;
    ectx.strokeStyle = '#30c8ff';
    ectx.lineWidth = 5.5;
    ectx.beginPath();
    ectx.arc(0, 0, 132, a0, a1);
    ectx.stroke();
    ectx.restore();
  }

  // Inner tactical reticle ring & radial ticks
  ctx.strokeStyle = '#254261';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    const major = i % 4 === 0;
    const r0 = major ? 64 : 78;
    const r1 = major ? 112 : 96;
    ctx.strokeStyle = major ? '#38d2ff' : '#3a5d82';
    ctx.lineWidth = major ? 4.5 : 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();

    if (major) {
      ectx.strokeStyle = '#3bd6ff';
      ectx.lineWidth = 4;
      ectx.beginPath();
      ectx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ectx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ectx.stroke();
    }
  }

  // Inner diamond emblem
  ctx.strokeStyle = '#f5a623';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(40, 0);
  ctx.lineTo(0, 40);
  ctx.lineTo(-40, 0);
  ctx.closePath();
  ctx.stroke();

  ectx.strokeStyle = 'rgba(245, 166, 35, 0.6)';
  ectx.lineWidth = 3;
  ectx.beginPath();
  ectx.moveTo(0, -40);
  ectx.lineTo(40, 0);
  ectx.lineTo(0, 40);
  ectx.lineTo(-40, 0);
  ectx.closePath();
  ectx.stroke();

  ctx.restore();
  ectx.restore();

  // Hazard chevron helper with independent X/Y band widths for uniform world-space borders
  const drawHazardRect = (rx: number, ry: number, rw: number, rh: number, bandX: number, bandY: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.rect(rx + bandX, ry + bandY, rw - bandX * 2, rh - bandY * 2);
    ctx.clip('evenodd');

    ctx.fillStyle = '#151922';
    ctx.fillRect(rx, ry, rw, rh);

    ctx.strokeStyle = '#d98a18';
    ctx.lineWidth = 9;
    const step = 22;
    for (let d = -rh - rw; d < rw + rh; d += step) {
      ctx.beginPath();
      ctx.moveTo(rx + d, ry);
      ctx.lineTo(rx + d + rh * aspectX, ry + rh);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Perimeter hazard chevron border (world-uniform thickness)
  drawHazardRect(10, 14, size - 20, size - 28, 14, 21);

  // Crisp cyan inner perimeter frame
  ctx.strokeStyle = '#29b8e8';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 42, size - 64, size - 84);

  ectx.save();
  ectx.shadowColor = '#1ec8ff';
  ectx.shadowBlur = 10;
  ectx.strokeStyle = '#26b6e8';
  ectx.lineWidth = 3;
  ectx.strokeRect(32, 42, size - 64, size - 84);
  ectx.restore();

  // Pylon foundation exclusion pads + hazard frames
  for (const pil of ARENA_CONFIG.arena.pillars) {
    const px = toU(pil.x);
    const py = toV(pil.z);
    const padW = ((pil.halfSize * 2) / (hw * 2)) * size + 18;
    const padH = ((pil.halfSize * 2) / (hd * 2)) * size + 26;

    drawHazardRect(px - padW * 0.5, py - padH * 0.5, padW, padH, 7, 10);

    // Subtle cyan coupler nodes around each pylon pad
    ectx.fillStyle = '#2ad0ff';
    ectx.fillRect(px - 8, py - padH * 0.5 - 6, 16, 4);
    ectx.fillRect(px - 8, py + padH * 0.5 + 2, 16, 4);
    ectx.fillRect(px - padW * 0.5 - 5, py - 10, 4, 20);
    ectx.fillRect(px + padW * 0.5 + 1, py - 10, 4, 20);
  }

  return {
    diffuseTex: createCanvasTexture(device, diffCanvas, 'DeckDiffuseTex', true),
    emissiveTex: createCanvasTexture(device, emCanvas, 'DeckEmissiveTex', true),
  };
}

function createArmorPlateTexture(device: pc.GraphicsDevice): pc.Texture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2b3749';
  ctx.fillRect(0, 0, size, size);

  // Brushed horizontal streaks
  ctx.strokeStyle = 'rgba(200, 225, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 160; i++) {
    const y = (i * 37) % size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // 2x2 armored plate subdivisions
  const half = size / 2;
  for (let gy = 0; gy < 2; gy++) {
    for (let gx = 0; gx < 2; gx++) {
      const x = gx * half + 8;
      const y = gy * half + 8;
      const w = half - 16;
      const h = half - 16;

      ctx.fillStyle = (gx + gy) % 2 === 0 ? '#324156' : '#2c394c';
      ctx.fillRect(x, y, w, h);

      ctx.strokeStyle = 'rgba(170, 210, 250, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      ctx.strokeStyle = 'rgba(8, 13, 22, 0.65)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

      // Vent louvers
      ctx.fillStyle = 'rgba(10, 16, 26, 0.65)';
      for (let v = 0; v < 4; v++) {
        ctx.fillRect(x + 26, y + 32 + v * 16, w - 52, 6);
      }

      // Rivet bolts
      ctx.fillStyle = 'rgba(190, 220, 250, 0.35)';
      ctx.fillRect(x + 12, y + 12, 5, 5);
      ctx.fillRect(x + w - 17, y + 12, 5, 5);
      ctx.fillRect(x + 12, y + h - 17, 5, 5);
      ctx.fillRect(x + w - 17, y + h - 17, 5, 5);
    }
  }

  return createCanvasTexture(device, canvas, 'ArmorPlateTex', false);
}

function createContactShadowTexture(device: pc.GraphicsDevice): pc.Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 4, size * 0.5, size * 0.5, size * 0.48);
  grad.addColorStop(0, 'rgb(255,255,255)');
  grad.addColorStop(0.55, 'rgb(165,165,165)');
  grad.addColorStop(1, 'rgb(0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return createCanvasTexture(device, canvas, 'ContactShadowTex', true);
}

interface EnemyVisualEntry {
  root: pc.Entity;
  body: pc.Entity;
  kind: SimEnemy['kind'];
  core?: pc.Entity;
  ring?: pc.Entity;
  turret?: pc.Entity;
  wingTurretL?: pc.Entity;
  wingTurretR?: pc.Entity;
  phaseMaterials?: pc.Entity[];
  flashMeshes?: Array<{ entity: pc.Entity; baseMat: pc.StandardMaterial }>;
  thrusters?: pc.Entity[];
}

interface DashGhost {
  root: pc.Entity;
  life: number;
  maxLife: number;
}

interface StarMote {
  entity: pc.Entity;
  baseY: number;
  phase: number;
  speed: number;
  baseScale: number;
}

export class PlayCanvasRenderer {
  private app: pc.Application;
  private cameraEntity: pc.Entity;

  private playerRoot: pc.Entity;
  private playerChassis: pc.Entity;
  private playerCoreMesh: pc.Entity;
  private playerTurret: pc.Entity;
  private playerBarrelL: pc.Entity;
  private playerBarrelR: pc.Entity;
  private playerRailL: pc.Entity;
  private playerRailR: pc.Entity;
  private playerMuzzleL: pc.Entity;
  private playerMuzzleR: pc.Entity;
  private playerThrusterL: pc.Entity;
  private playerThrusterR: pc.Entity;
  private playerShieldRing: pc.Entity;
  private playerShieldDome: pc.Entity;
  private aimReticle: pc.Entity;

  private pylonRings: pc.Entity[] = [];
  private cornerBeacons: pc.Entity[] = [];
  private starMotes: StarMote[] = [];
  private dashGhosts: DashGhost[] = [];

  private enemyEntities = new Map<number, EnemyVisualEntry>();
  private bulletEntities = new Map<number, { root: pc.Entity; fromPlayer: boolean }>();
  private pickupEntities = new Map<number, { root: pc.Entity; crystal: pc.Entity; ring: pc.Entity }>();
  private particleEntities = new Map<number, pc.Entity>();

  private mats: Record<string, pc.StandardMaterial>;
  private thinRingMesh: pc.Mesh;

  private lastElapsed = 0;
  private lastPlayerHeat = 0;
  private muzzleFlashTimer = 0;
  private recoilOffset = 0;
  private dashGhostCooldown = 0;
  private playerChassisYaw = 90;

  constructor(canvas: HTMLCanvasElement) {
    this.app = new pc.Application(canvas, {
      graphicsDeviceOptions: { antialias: true, alpha: false, preserveDrawingBuffer: true },
    });
    this.app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);
    this.app.setCanvasResolution(pc.RESOLUTION_AUTO);
    this.app.scene.ambientLight = new pc.Color(0.27, 0.34, 0.45);

    const device = this.app.graphicsDevice;
    const { diffuseTex: deckDiffTex, emissiveTex: deckEmTex } = createDeckTextures(device);
    const armorTex = createArmorPlateTexture(device);
    const shadowTex = createContactShadowTexture(device);
    this.thinRingMesh = pc.Mesh.fromGeometry(
      device,
      new pc.TorusGeometry({ tubeRadius: 0.036, ringRadius: 0.5, segments: 36, sides: 12 })
    );

    this.mats = {
      // Arena deck & structures
      deckSurface: makeMat({
        diffuse: [1, 1, 1],
        diffuseMap: deckDiffTex,
        emissive: [1, 1, 1],
        emissiveMap: deckEmTex,
        emissiveIntensity: 1.15,
        metalness: 0.42,
        gloss: 0.62,
      }),
      hullUnder: makeMat({ diffuse: [0.06, 0.09, 0.14], metalness: 0.55, gloss: 0.45 }),
      armorDark: makeMat({
        diffuse: [0.68, 0.76, 0.88],
        diffuseMap: armorTex,
        emissive: [0.015, 0.03, 0.055],
        metalness: 0.58,
        gloss: 0.62,
      }),
      gunmetal: makeMat({ diffuse: [0.16, 0.21, 0.29], emissive: [0.01, 0.02, 0.04], metalness: 0.68, gloss: 0.66 }),
      gunmetalLight: makeMat({ diffuse: [0.32, 0.4, 0.52], emissive: [0.02, 0.04, 0.07], metalness: 0.62, gloss: 0.72 }),
      cyanGlow: makeMat({ diffuse: [0.22, 0.88, 1.0], emissive: [0.16, 0.78, 1.0], emissiveIntensity: 1.35, metalness: 0.15, gloss: 0.92 }),
      cyanSoft: makeMat({ diffuse: [0.14, 0.68, 0.9], emissive: [0.1, 0.52, 0.76], emissiveIntensity: 1.05, metalness: 0.25, gloss: 0.85 }),
      amberHazard: makeMat({ diffuse: [0.95, 0.62, 0.12], emissive: [0.42, 0.22, 0.03], metalness: 0.35, gloss: 0.7 }),
      amberGlow: makeMat({ diffuse: [1.0, 0.72, 0.18], emissive: [0.95, 0.56, 0.08], emissiveIntensity: 1.3, metalness: 0.1, gloss: 0.95 }),
      starDust: makeMat({ diffuse: [0.65, 0.86, 1.0], emissive: [0.55, 0.82, 1.0], emissiveIntensity: 1.25, metalness: 0, gloss: 0.9 }),

      // Contact shadow disc
      contactShadow: makeMat({
        diffuse: [0.01, 0.02, 0.04],
        opacity: 0.62,
        opacityMap: shadowTex,
        opacityMapChannel: 'r',
        blendType: pc.BLEND_NORMAL,
        depthWrite: false,
        metalness: 0,
        gloss: 0,
      }),

      // Player hover-strider
      playerHull: makeMat({ diffuse: [0.18, 0.62, 0.88], emissive: [0.04, 0.18, 0.32], metalness: 0.58, gloss: 0.82 }),
      playerArmorWhite: makeMat({ diffuse: [0.86, 0.92, 0.98], emissive: [0.08, 0.14, 0.22], metalness: 0.52, gloss: 0.84 }),
      playerVisor: makeMat({ diffuse: [0.06, 0.18, 0.3], emissive: [0.14, 0.68, 0.95], emissiveIntensity: 1.1, metalness: 0.8, gloss: 0.95 }),
      playerDash: makeMat({ diffuse: [0.55, 0.96, 1.0], emissive: [0.42, 0.92, 1.0], emissiveIntensity: 1.4, metalness: 0.2, gloss: 0.95 }),
      playerHit: makeMat({ diffuse: [1.0, 0.28, 0.28], emissive: [0.9, 0.15, 0.15], emissiveIntensity: 1.3, metalness: 0.1, gloss: 0.85 }),
      dashGhost: makeMat({
        diffuse: [0.28, 0.92, 1.0],
        emissive: [0.22, 0.85, 1.0],
        emissiveIntensity: 1.25,
        opacity: 0.38,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        metalness: 0,
        gloss: 0.9,
      }),
      shieldHalo: makeMat({
        diffuse: [0.22, 0.92, 1.0],
        emissive: [0.2, 0.85, 1.0],
        emissiveIntensity: 1.35,
        opacity: 0.72,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        metalness: 0,
        gloss: 0.95,
      }),
      shieldDome: makeMat({
        diffuse: [0.16, 0.8, 1.0],
        emissive: [0.08, 0.42, 0.62],
        emissiveIntensity: 0.65,
        opacity: 0.14,
        blendType: pc.BLEND_NORMAL,
        depthWrite: false,
        metalness: 0.1,
        gloss: 0.95,
      }),
      muzzleFlash: makeMat({
        diffuse: [0.85, 0.98, 1.0],
        emissive: [0.72, 0.96, 1.0],
        emissiveIntensity: 1.8,
        opacity: 0.88,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        metalness: 0,
        gloss: 1,
      }),
      railCool: makeMat({ diffuse: [0.25, 0.9, 1.0], emissive: [0.2, 0.82, 1.0], emissiveIntensity: 1.35, metalness: 0.2, gloss: 0.95 }),
      railWarm: makeMat({ diffuse: [1.0, 0.68, 0.16], emissive: [0.95, 0.52, 0.08], emissiveIntensity: 1.4, metalness: 0.2, gloss: 0.95 }),
      railHot: makeMat({ diffuse: [1.0, 0.22, 0.16], emissive: [1.0, 0.16, 0.1], emissiveIntensity: 1.6, metalness: 0.15, gloss: 0.95 }),

      // Enemies
      scoutDark: makeMat({ diffuse: [0.2, 0.14, 0.18], emissive: [0.05, 0.02, 0.03], metalness: 0.62, gloss: 0.72 }),
      scoutCrimson: makeMat({ diffuse: [0.94, 0.24, 0.22], emissive: [0.5, 0.08, 0.06], metalness: 0.38, gloss: 0.78 }),
      scoutThruster: makeMat({ diffuse: [1.0, 0.68, 0.18], emissive: [1.0, 0.52, 0.08], emissiveIntensity: 1.5, metalness: 0, gloss: 0.95 }),

      turretHull: makeMat({ diffuse: [0.36, 0.24, 0.56], emissive: [0.12, 0.06, 0.22], metalness: 0.58, gloss: 0.76 }),
      turretTrim: makeMat({ diffuse: [0.96, 0.62, 0.14], emissive: [0.58, 0.3, 0.04], emissiveIntensity: 1.15, metalness: 0.35, gloss: 0.82 }),

      chargerHull: makeMat({ diffuse: [0.3, 0.2, 0.44], emissive: [0.08, 0.04, 0.14], metalness: 0.65, gloss: 0.72 }),
      chargerArmor: makeMat({ diffuse: [0.52, 0.26, 0.78], emissive: [0.22, 0.08, 0.38], metalness: 0.5, gloss: 0.76 }),
      chargerCore: makeMat({ diffuse: [0.94, 0.32, 1.0], emissive: [0.85, 0.22, 0.95], emissiveIntensity: 1.4, metalness: 0.1, gloss: 0.95 }),

      enemyHitFlash: makeMat({ diffuse: [1.0, 1.0, 1.0], emissive: [0.85, 0.96, 1.0], emissiveIntensity: 1.6, metalness: 0.1, gloss: 0.95 }),

      // Boss Dreadnought
      bossHull: makeMat({
        diffuse: [0.52, 0.44, 0.62],
        diffuseMap: armorTex,
        emissive: [0.06, 0.03, 0.09],
        metalness: 0.68,
        gloss: 0.74,
      }),
      bossWing: makeMat({
        diffuse: [0.42, 0.48, 0.6],
        diffuseMap: armorTex,
        emissive: [0.03, 0.05, 0.08],
        metalness: 0.72,
        gloss: 0.7,
      }),
      bossCoreP1: makeMat({ diffuse: [1.0, 0.68, 0.16], emissive: [0.95, 0.52, 0.06], emissiveIntensity: 1.5, metalness: 0.15, gloss: 0.95 }),
      bossCoreP2: makeMat({ diffuse: [1.0, 0.16, 0.2], emissive: [1.0, 0.1, 0.14], emissiveIntensity: 1.8, metalness: 0.1, gloss: 0.98 }),
      bossHaloP1: makeMat({
        diffuse: [1.0, 0.72, 0.2],
        emissive: [0.95, 0.54, 0.08],
        emissiveIntensity: 1.1,
        opacity: 0.22,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        metalness: 0,
        gloss: 0.95,
      }),
      bossHaloP2: makeMat({
        diffuse: [1.0, 0.18, 0.24],
        emissive: [1.0, 0.12, 0.18],
        emissiveIntensity: 1.25,
        opacity: 0.26,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        metalness: 0,
        gloss: 0.95,
      }),

      // Projectiles, pickups, particles & reticle
      bulletPlayerCore: makeMat({ diffuse: [0.85, 0.98, 1.0], emissive: [0.6, 0.96, 1.0], emissiveIntensity: 1.7, metalness: 0, gloss: 1 }),
      bulletPlayerTrail: makeMat({
        diffuse: [0.22, 0.88, 1.0],
        emissive: [0.16, 0.8, 1.0],
        emissiveIntensity: 1.35,
        opacity: 0.48,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        metalness: 0,
        gloss: 0.95,
      }),
      bulletEnemyCore: makeMat({ diffuse: [1.0, 0.85, 0.35], emissive: [1.0, 0.52, 0.08], emissiveIntensity: 1.7, metalness: 0, gloss: 1 }),
      bulletEnemyGlow: makeMat({
        diffuse: [1.0, 0.28, 0.08],
        emissive: [0.98, 0.22, 0.05],
        emissiveIntensity: 1.4,
        opacity: 0.45,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        metalness: 0,
        gloss: 0.95,
      }),
      pickupShield: makeMat({ diffuse: [0.18, 0.98, 0.82], emissive: [0.12, 0.9, 0.72], emissiveIntensity: 1.45, metalness: 0.15, gloss: 0.95 }),
      pickupHalo: makeMat({
        diffuse: [0.16, 0.95, 0.78],
        emissive: [0.1, 0.82, 0.66],
        opacity: 0.38,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        metalness: 0,
        gloss: 0.9,
      }),
      particleCyan: makeMat({ diffuse: [0.45, 0.96, 1.0], emissive: [0.35, 0.92, 1.0], emissiveIntensity: 1.65, metalness: 0, gloss: 0.95 }),
      particleOrange: makeMat({ diffuse: [1.0, 0.68, 0.16], emissive: [1.0, 0.5, 0.06], emissiveIntensity: 1.65, metalness: 0, gloss: 0.95 }),
      particleRed: makeMat({ diffuse: [1.0, 0.26, 0.26], emissive: [1.0, 0.16, 0.16], emissiveIntensity: 1.65, metalness: 0, gloss: 0.95 }),
      reticle: makeMat({
        diffuse: [0.25, 0.92, 1.0],
        emissive: [0.22, 0.84, 1.0],
        emissiveIntensity: 1.3,
        opacity: 0.82,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        metalness: 0,
        gloss: 0.95,
      }),
    };

    // Camera (top-down tilted tactical view)
    this.cameraEntity = new pc.Entity('MainCamera');
    this.cameraEntity.addComponent('camera', {
      clearColor: new pc.Color(0.018, 0.032, 0.064),
      fov: 45,
      nearClip: 0.5,
      farClip: 140,
    });
    this.cameraEntity.setPosition(0, 27.5, 16.5);
    this.cameraEntity.lookAt(0, 0, 0.8);
    this.app.root.addChild(this.cameraEntity);

    // Rich dual warm/cool directional lighting + cool tactical rim light
    const keyLight = new pc.Entity('KeyLight');
    keyLight.addComponent('light', {
      type: 'directional',
      color: new pc.Color(0.95, 0.98, 1.0),
      intensity: 1.55,
    });
    keyLight.setEulerAngles(54, 28, 0);
    this.app.root.addChild(keyLight);

    const warmRimLight = new pc.Entity('WarmRimLight');
    warmRimLight.addComponent('light', {
      type: 'directional',
      color: new pc.Color(1.0, 0.68, 0.42),
      intensity: 0.46,
    });
    warmRimLight.setEulerAngles(36, -138, 0);
    this.app.root.addChild(warmRimLight);

    const coolRimLight = new pc.Entity('CoolRimLight');
    coolRimLight.addComponent('light', {
      type: 'directional',
      color: new pc.Color(0.28, 0.72, 1.0),
      intensity: 0.58,
    });
    coolRimLight.setEulerAngles(42, 145, 0);
    this.app.root.addChild(coolRimLight);

    this._buildArena();

    // Build Player Hover-Strider & dash afterimage pool
    const playerRig = this._buildPlayerRig();
    this.playerRoot = playerRig.root;
    this.playerChassis = playerRig.chassis;
    this.playerCoreMesh = playerRig.coreMesh;
    this.playerTurret = playerRig.turret;
    this.playerBarrelL = playerRig.barrelL;
    this.playerBarrelR = playerRig.barrelR;
    this.playerRailL = playerRig.railL;
    this.playerRailR = playerRig.railR;
    this.playerMuzzleL = playerRig.muzzleL;
    this.playerMuzzleR = playerRig.muzzleR;
    this.playerThrusterL = playerRig.thrusterL;
    this.playerThrusterR = playerRig.thrusterR;
    this.playerShieldRing = playerRig.shieldRing;
    this.playerShieldDome = playerRig.shieldDome;
    this._initDashGhosts();

    // Upgraded Tactical Aim Reticle
    this.aimReticle = this._buildAimReticle();
    this.app.root.addChild(this.aimReticle);

    window.addEventListener('resize', () => this.app.resizeCanvas());
    this.app.start();
  }

  private _addPart(
    parent: pc.Entity,
    name: string,
    type: 'box' | 'capsule' | 'cone' | 'cylinder' | 'sphere' | 'plane' | 'torus',
    material: pc.StandardMaterial,
    pos: [number, number, number],
    scale: [number, number, number],
    rot: [number, number, number] = [0, 0, 0]
  ): pc.Entity {
    const ent = new pc.Entity(name);
    ent.addComponent('render', { type, material });
    ent.setLocalPosition(pos[0], pos[1], pos[2]);
    ent.setLocalScale(scale[0], scale[1], scale[2]);
    if (rot[0] !== 0 || rot[1] !== 0 || rot[2] !== 0) {
      ent.setLocalEulerAngles(rot[0], rot[1], rot[2]);
    }
    parent.addChild(ent);
    return ent;
  }

  private _addThinRing(
    parent: pc.Entity,
    name: string,
    material: pc.StandardMaterial,
    pos: [number, number, number],
    diameter: number,
    rot: [number, number, number] = [0, 0, 0]
  ): pc.Entity {
    const ent = new pc.Entity(name);
    const mi = new pc.MeshInstance(this.thinRingMesh, material);
    ent.addComponent('render', { meshInstances: [mi] });
    ent.setLocalPosition(pos[0], pos[1], pos[2]);
    ent.setLocalScale(diameter, diameter, diameter);
    if (rot[0] !== 0 || rot[1] !== 0 || rot[2] !== 0) {
      ent.setLocalEulerAngles(rot[0], rot[1], rot[2]);
    }
    parent.addChild(ent);
    return ent;
  }

  private _addContactShadow(parent: pc.Entity, scaleX: number, scaleZ = scaleX): pc.Entity {
    return this._addPart(parent, 'ContactShadow', 'plane', this.mats.contactShadow, [0, 0.025, 0], [scaleX, 1, scaleZ]);
  }

  private _buildAimReticle(): pc.Entity {
    const root = new pc.Entity('AimReticle');
    this._addThinRing(root, 'ReticleRing', this.mats.reticle, [0, 0, 0], 1.15);
    const tickCoords: Array<[number, number, number, number]> = [
      [0.65, 0, 0.28, 0.06],
      [-0.65, 0, 0.28, 0.06],
      [0, 0.65, 0.06, 0.28],
      [0, -0.65, 0.06, 0.28],
    ];
    tickCoords.forEach(([x, z, sx, sz], i) => {
      this._addPart(root, `ReticleTick_${i}`, 'box', this.mats.reticle, [x, 0, z], [sx, 0.03, sz]);
    });
    root.setPosition(0, 0.07, 0);
    return root;
  }

  private _buildPlayerRig() {
    const root = new pc.Entity('PlayerMech');
    this._addContactShadow(root, 2.25, 2.25);

    const chassis = new pc.Entity('PlayerChassis');
    root.addChild(chassis);

    // Sleek cyan/white hover-strider body (+X forward)
    const coreMesh = this._addPart(chassis, 'PlayerHull', 'box', this.mats.playerHull, [0.02, 0.4, 0], [1.18, 0.34, 0.88]);
    this._addPart(chassis, 'PlayerProw', 'box', this.mats.playerArmorWhite, [0.64, 0.36, 0], [0.46, 0.22, 0.56], [0, 0, -14]);
    this._addPart(chassis, 'PlayerWingL', 'box', this.mats.playerArmorWhite, [-0.08, 0.38, -0.62], [0.96, 0.2, 0.34], [10, 10, 0]);
    this._addPart(chassis, 'PlayerWingR', 'box', this.mats.playerArmorWhite, [-0.08, 0.38, 0.62], [0.96, 0.2, 0.34], [-10, -10, 0]);
    this._addPart(chassis, 'PlayerWingTrimL', 'box', this.mats.cyanGlow, [-0.04, 0.44, -0.74], [0.72, 0.06, 0.08], [10, 10, 0]);
    this._addPart(chassis, 'PlayerWingTrimR', 'box', this.mats.cyanGlow, [-0.04, 0.44, 0.74], [0.72, 0.06, 0.08], [-10, -10, 0]);

    // Twin engine pods + glowing exhaust cones
    this._addPart(chassis, 'EnginePodL', 'cylinder', this.mats.gunmetal, [-0.56, 0.4, -0.32], [0.24, 0.36, 0.24], [0, 0, 90]);
    this._addPart(chassis, 'EnginePodR', 'cylinder', this.mats.gunmetal, [-0.56, 0.4, 0.32], [0.24, 0.36, 0.24], [0, 0, 90]);
    const thrusterL = this._addPart(chassis, 'ThrusterFlameL', 'cone', this.mats.cyanGlow, [-0.88, 0.4, -0.32], [0.18, 0.44, 0.18], [0, 0, 90]);
    const thrusterR = this._addPart(chassis, 'ThrusterFlameR', 'cone', this.mats.cyanGlow, [-0.88, 0.4, 0.32], [0.18, 0.44, 0.18], [0, 0, 90]);

    // Rotating turret + tilted canopy + twin railguns + muzzle flashes
    const turret = new pc.Entity('PlayerTurret');
    turret.setLocalPosition(0, 0.72, 0);
    root.addChild(turret);

    this._addPart(turret, 'TurretBody', 'box', this.mats.playerArmorWhite, [-0.04, 0, 0], [0.76, 0.28, 0.68]);
    this._addPart(turret, 'TurretBackFin', 'box', this.mats.playerHull, [-0.4, 0.14, 0], [0.24, 0.18, 0.44], [0, 0, 22]);
    this._addPart(turret, 'CanopyVisor', 'box', this.mats.playerVisor, [0.14, 0.16, 0], [0.46, 0.18, 0.46], [0, 0, -16]);

    // Twin cannon assemblies
    const barrelL = new pc.Entity('BarrelGroupL');
    barrelL.setLocalPosition(0.56, 0.02, -0.22);
    this._addPart(barrelL, 'BreechL', 'box', this.mats.gunmetal, [-0.14, 0, 0], [0.56, 0.16, 0.15]);
    const railL = this._addPart(barrelL, 'RailL', 'box', this.mats.railCool, [0.2, 0.01, 0], [0.68, 0.09, 0.09]);
    const muzzleL = this._addPart(barrelL, 'MuzzleL', 'sphere', this.mats.muzzleFlash, [0.6, 0.01, 0], [0.34, 0.24, 0.24]);
    muzzleL.enabled = false;
    turret.addChild(barrelL);

    const barrelR = new pc.Entity('BarrelGroupR');
    barrelR.setLocalPosition(0.56, 0.02, 0.22);
    this._addPart(barrelR, 'BreechR', 'box', this.mats.gunmetal, [-0.14, 0, 0], [0.56, 0.16, 0.15]);
    const railR = this._addPart(barrelR, 'RailR', 'box', this.mats.railCool, [0.2, 0.01, 0], [0.68, 0.09, 0.09]);
    const muzzleR = this._addPart(barrelR, 'MuzzleR', 'sphere', this.mats.muzzleFlash, [0.6, 0.01, 0], [0.34, 0.24, 0.24]);
    muzzleR.enabled = false;
    turret.addChild(barrelR);

    // Animated shield ring (razor-thin hologram) + subtle translucent dome
    const shieldRing = this._addThinRing(root, 'PlayerShieldHalo', this.mats.shieldHalo, [0, 0.44, 0], 2.28);
    const shieldDome = this._addPart(root, 'PlayerShieldDome', 'sphere', this.mats.shieldDome, [0, 0.54, 0], [2.05, 1.1, 2.05]);

    this.app.root.addChild(root);

    return {
      root,
      chassis,
      coreMesh,
      turret,
      barrelL,
      barrelR,
      railL,
      railR,
      muzzleL,
      muzzleR,
      thrusterL,
      thrusterR,
      shieldRing,
      shieldDome,
    };
  }

  private _initDashGhosts(): void {
    for (let i = 0; i < 6; i++) {
      const ghost = new pc.Entity(`DashGhost_${i}`);
      this._addPart(ghost, 'GhostBody', 'box', this.mats.dashGhost, [0, 0.45, 0], [1.18, 0.34, 0.88]);
      this._addPart(ghost, 'GhostWingL', 'box', this.mats.dashGhost, [-0.1, 0.42, -0.6], [0.9, 0.18, 0.3]);
      this._addPart(ghost, 'GhostWingR', 'box', this.mats.dashGhost, [-0.1, 0.42, 0.6], [0.9, 0.18, 0.3]);
      ghost.enabled = false;
      this.app.root.addChild(ghost);
      this.dashGhosts.push({ root: ghost, life: 0, maxLife: 0.26 });
    }
  }

  private _buildArena(): void {
    const hw = ARENA_CONFIG.arena.halfWidth;
    const hd = ARENA_CONFIG.arena.halfDepth;

    // Thick structural orbital hull beneath the deck
    this._addPart(this.app.root, 'OrbitalHullBase', 'box', this.mats.hullUnder, [0, -0.58, 0], [hw * 2 + 1.9, 1.1, hd * 2 + 1.9]);
    this._addPart(this.app.root, 'OrbitalHullBevel', 'box', this.mats.gunmetal, [0, -0.14, 0], [hw * 2 + 1.1, 0.24, hd * 2 + 1.1]);

    // Procedural baked high-contrast sci-fi deck plane (exact UV mapping across 36x24 arena)
    this._addPart(this.app.root, 'OrbitalDeckSurface', 'plane', this.mats.deckSurface, [0, 0.002, 0], [hw * 2, 1, hd * 2]);

    // Upgraded Beveled Gunmetal Bulkhead Perimeter Walls + glowing cyan trim rails + stanchion ribs
    const wallSpecs: Array<{ x: number; z: number; sx: number; sz: number; isHoriz: boolean }> = [
      { x: 0, z: -hd - 0.48, sx: hw * 2 + 1.5, sz: 0.88, isHoriz: true },
      { x: 0, z: hd + 0.48, sx: hw * 2 + 1.5, sz: 0.88, isHoriz: true },
      { x: -hw - 0.48, z: 0, sx: 0.88, sz: hd * 2 + 1.5, isHoriz: false },
      { x: hw + 0.48, z: 0, sx: 0.88, sz: hd * 2 + 1.5, isHoriz: false },
    ];

    wallSpecs.forEach((w, idx) => {
      // Main armored outer bulkhead
      this._addPart(this.app.root, `BulkheadOuter_${idx}`, 'box', this.mats.armorDark, [w.x, 0.42, w.z], [w.sx, 0.88, w.sz]);
      // Inner stepped gunmetal lip
      const inX = w.isHoriz ? w.x : w.x > 0 ? hw + 0.14 : -hw - 0.14;
      const inZ = w.isHoriz ? (w.z > 0 ? hd + 0.14 : -hd - 0.14) : w.z;
      const inSx = w.isHoriz ? hw * 2 + 0.4 : 0.28;
      const inSz = w.isHoriz ? 0.28 : hd * 2 + 0.4;
      this._addPart(this.app.root, `BulkheadStep_${idx}`, 'box', this.mats.gunmetalLight, [inX, 0.24, inZ], [inSx, 0.44, inSz]);

      // Glowing cyan inner trim rail
      const railSx = w.isHoriz ? hw * 2 + 0.3 : 0.12;
      const railSz = w.isHoriz ? 0.12 : hd * 2 + 0.3;
      this._addPart(this.app.root, `BulkheadTrim_${idx}`, 'box', this.mats.cyanGlow, [inX, 0.54, inZ], [railSx, 0.1, railSz]);

      // Periodic structural bulkhead ribs & amber marker strips
      if (w.isHoriz) {
        for (let rx = -12; rx <= 12; rx += 6) {
          this._addPart(this.app.root, `WallRibH_${idx}_${rx}`, 'box', this.mats.gunmetal, [rx, 0.56, w.z], [0.72, 1.08, 1.06]);
          this._addPart(this.app.root, `WallCapH_${idx}_${rx}`, 'box', this.mats.amberHazard, [rx, 1.12, w.z], [0.44, 0.08, 0.62]);
        }
      } else {
        for (let rz = -6; rz <= 6; rz += 6) {
          this._addPart(this.app.root, `WallRibV_${idx}_${rz}`, 'box', this.mats.gunmetal, [w.x, 0.56, rz], [1.06, 1.08, 0.72]);
          this._addPart(this.app.root, `WallCapV_${idx}_${rz}`, 'box', this.mats.amberHazard, [w.x, 1.12, rz], [0.62, 0.08, 0.44]);
        }
      }
    });

    // 4 Corner Energy-Emitter Spires with pulsing beacons
    const corners: Array<[number, number]> = [
      [-hw - 0.55, -hd - 0.55],
      [hw + 0.55, -hd - 0.55],
      [-hw - 0.55, hd + 0.55],
      [hw + 0.55, hd + 0.55],
    ];
    corners.forEach(([cx, cz], i) => {
      const spire = new pc.Entity(`CornerSpire_${i}`);
      spire.setPosition(cx, 0, cz);
      this._addPart(spire, 'Base', 'box', this.mats.gunmetal, [0, 0.52, 0], [1.55, 1.08, 1.55]);
      this._addPart(spire, 'Mid', 'box', this.mats.armorDark, [0, 1.38, 0], [0.95, 0.85, 0.95], [0, 45, 0]);
      this._addPart(spire, 'CoreRod', 'cylinder', this.mats.cyanGlow, [0, 2.0, 0], [0.32, 0.72, 0.32]);
      const beacon = this._addThinRing(spire, 'BeaconRing', this.mats.cyanGlow, [0, 2.28, 0], 1.12);
      this._addPart(spire, 'BeaconTip', 'box', this.mats.amberGlow, [0, 2.48, 0], [0.34, 0.34, 0.34], [45, 45, 0]);
      this.cornerBeacons.push(beacon);
      this.app.root.addChild(spire);
    });

    // 4 Multi-Part Armored Reactor Pylons (exact collision footprint: halfSize = 1.35 -> 2.70 x 2.70)
    for (const p of ARENA_CONFIG.arena.pillars) {
      const root = new pc.Entity(`ReactorPylon_${p.id}`);
      root.setPosition(p.x, 0, p.z);
      const w = p.halfSize * 2; // 2.70

      // Beveled dark-gunmetal base plinth
      this._addPart(root, 'PlinthBase', 'box', this.mats.gunmetal, [0, 0.16, 0], [w, 0.32, w]);
      this._addPart(root, 'PlinthStep', 'box', this.mats.gunmetalLight, [0, 0.4, 0], [w * 0.86, 0.18, w * 0.86]);

      // Recessed armored core column (textured)
      this._addPart(root, 'CoreColumn', 'box', this.mats.armorDark, [0, 1.12, 0], [w * 0.64, 1.34, w * 0.64]);

      // 4 vertical corner armored buttress ribs
      const bOff = p.halfSize * 0.69;
      const corners4: Array<[number, number]> = [
        [-bOff, -bOff],
        [bOff, -bOff],
        [-bOff, bOff],
        [bOff, bOff],
      ];
      corners4.forEach(([bx, bz], idx) => {
        this._addPart(root, `Buttress_${idx}`, 'box', this.mats.gunmetal, [bx, 1.06, bz], [0.46, 1.54, 0.46], [0, 45, 0]);
        this._addPart(root, `ButtressCap_${idx}`, 'box', this.mats.gunmetalLight, [bx, 1.82, bz], [0.34, 0.12, 0.34], [0, 45, 0]);
      });

      // 4 glowing cyan plasma core strips recessed on cardinal faces
      const sOff = p.halfSize * 0.65;
      this._addPart(root, 'PlasmaStripN', 'box', this.mats.cyanGlow, [0, 1.06, -sOff], [0.58, 1.1, 0.1]);
      this._addPart(root, 'PlasmaStripS', 'box', this.mats.cyanGlow, [0, 1.06, sOff], [0.58, 1.1, 0.1]);
      this._addPart(root, 'PlasmaStripW', 'box', this.mats.cyanGlow, [-sOff, 1.06, 0], [0.1, 1.1, 0.58]);
      this._addPart(root, 'PlasmaStripE', 'box', this.mats.cyanGlow, [sOff, 1.06, 0], [0.1, 1.1, 0.58]);

      // Amber industrial hazard collar
      this._addPart(root, 'HazardCollar', 'box', this.mats.amberHazard, [0, 1.66, 0], [w * 0.78, 0.15, w * 0.78]);

      // Crowned top housing + sensor dome + softly pulsing razor-thin emissive ring
      this._addPart(root, 'CrownCap', 'box', this.mats.gunmetal, [0, 1.84, 0], [w * 0.68, 0.18, w * 0.68]);
      this._addPart(root, 'SensorDome', 'sphere', this.mats.gunmetalLight, [0, 1.96, 0], [1.06, 0.52, 1.06]);
      this._addPart(root, 'SensorLens', 'sphere', this.mats.cyanGlow, [0, 2.22, 0], [0.38, 0.22, 0.38]);
      const ring = this._addThinRing(root, 'EmissiveCrownRing', this.mats.cyanGlow, [0, 1.98, 0], 1.72);
      this.pylonRings.push(ring);

      this.app.root.addChild(root);
    }

    // Subtle ambient orbital starfield & floating dust motes outside the deck
    for (let i = 0; i < 60; i++) {
      const angle = (i * 2.399963) % (Math.PI * 2); // golden angle distribution
      const band = i % 3;
      const rx = hw + 3.6 + ((i * 7.3) % 15);
      const rz = hd + 2.8 + ((i * 5.9) % 11);
      const sx = Math.cos(angle) * rx * (band === 0 ? 1.06 : 1.24);
      const sz = Math.sin(angle) * rz * (band === 1 ? 1.04 : 1.2);
      // Skip any point accidentally inside the deck footprint
      if (Math.abs(sx) < hw + 2.2 && Math.abs(sz) < hd + 2.2) continue;

      const sy = -4.0 - ((i * 1.9) % 7.5);
      const sc = 0.07 + ((i * 0.023) % 0.08);
      const mat = i % 4 === 0 ? this.mats.cyanSoft : this.mats.starDust;
      const mote = this._addPart(this.app.root, `StarMote_${i}`, 'box', mat, [sx, sy, sz], [sc, sc, sc], [45, 45, 0]);
      this.starMotes.push({
        entity: mote,
        baseY: sy,
        phase: i * 0.85,
        speed: 0.9 + (i % 4) * 0.35,
        baseScale: sc,
      });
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

  private _createEnemyEntity(e: SimEnemy): EnemyVisualEntry {
    const root = new pc.Entity(`Enemy_${e.id}`);
    const body = new pc.Entity('EnemyBody');
    root.addChild(body);

    if (e.kind === 'scout') {
      // Delta Interceptor Drone (+X forward)
      this._addContactShadow(root, 1.72, 1.72);
      const fuselage = this._addPart(body, 'ScoutFuselage', 'box', this.mats.scoutDark, [-0.04, 0.62, 0], [1.12, 0.24, 0.4]);
      const nose = this._addPart(body, 'ScoutNose', 'cone', this.mats.scoutCrimson, [0.72, 0.62, 0], [0.36, 0.64, 0.36], [0, 0, -90]);
      const wingL = this._addPart(body, 'ScoutWingL', 'box', this.mats.scoutCrimson, [-0.14, 0.6, -0.52], [0.84, 0.1, 0.62], [12, 26, 0]);
      const wingR = this._addPart(body, 'ScoutWingR', 'box', this.mats.scoutCrimson, [-0.14, 0.6, 0.52], [0.84, 0.1, 0.62], [-12, -26, 0]);
      this._addPart(body, 'ScoutEdgeL', 'box', this.mats.amberGlow, [-0.04, 0.64, -0.78], [0.56, 0.06, 0.08], [12, 26, 0]);
      this._addPart(body, 'ScoutEdgeR', 'box', this.mats.amberGlow, [-0.04, 0.64, 0.78], [0.56, 0.06, 0.08], [-12, -26, 0]);
      const optic = this._addPart(body, 'ScoutOptic', 'sphere', this.mats.amberGlow, [0.22, 0.76, 0], [0.28, 0.2, 0.28]);
      const thrL = this._addPart(body, 'ScoutThrusterL', 'cone', this.mats.scoutThruster, [-0.74, 0.6, -0.15], [0.16, 0.42, 0.16], [0, 0, 90]);
      const thrR = this._addPart(body, 'ScoutThrusterR', 'cone', this.mats.scoutThruster, [-0.74, 0.6, 0.15], [0.16, 0.42, 0.16], [0, 0, 90]);

      this.app.root.addChild(root);
      return {
        root,
        body,
        kind: e.kind,
        core: optic,
        thrusters: [thrL, thrR],
        flashMeshes: [
          { entity: fuselage, baseMat: this.mats.scoutDark },
          { entity: nose, baseMat: this.mats.scoutCrimson },
          { entity: wingL, baseMat: this.mats.scoutCrimson },
          { entity: wingR, baseMat: this.mats.scoutCrimson },
        ],
      };
    }

    if (e.kind === 'turret') {
      // Hovering Prism Striker (octagonal violet/amber chassis + angled energy fins + rotating stabilizer ring)
      this._addContactShadow(root, 2.05, 2.05);
      const chassis = this._addPart(body, 'PrismChassis', 'cylinder', this.mats.turretHull, [0, 0.68, 0], [1.18, 0.48, 1.18]);
      const crown = this._addPart(body, 'PrismCrown', 'box', this.mats.gunmetalLight, [0, 0.96, 0], [0.76, 0.24, 0.76], [0, 45, 0]);
      const finL = this._addPart(body, 'PrismFinL', 'box', this.mats.turretHull, [-0.08, 0.74, -0.78], [0.9, 0.16, 0.36], [24, 14, 0]);
      const finR = this._addPart(body, 'PrismFinR', 'box', this.mats.turretHull, [-0.08, 0.74, 0.78], [0.9, 0.16, 0.36], [-24, -14, 0]);
      this._addPart(body, 'PrismFinGlowL', 'box', this.mats.turretTrim, [-0.04, 0.82, -0.92], [0.72, 0.06, 0.08], [24, 14, 0]);
      this._addPart(body, 'PrismFinGlowR', 'box', this.mats.turretTrim, [-0.04, 0.82, 0.92], [0.72, 0.06, 0.08], [-24, -14, 0]);
      const ring = this._addThinRing(body, 'PrismRing', this.mats.turretTrim, [0, 0.66, 0], 1.78, [16, 0, 0]);
      this._addPart(body, 'PrismEmitterHousing', 'box', this.mats.gunmetal, [0.56, 0.74, 0], [0.62, 0.2, 0.24]);
      const core = this._addPart(body, 'PrismEmitterTip', 'sphere', this.mats.amberGlow, [0.92, 0.74, 0], [0.32, 0.32, 0.32]);

      this.app.root.addChild(root);
      return {
        root,
        body,
        kind: e.kind,
        core,
        ring,
        flashMeshes: [
          { entity: chassis, baseMat: this.mats.turretHull },
          { entity: crown, baseMat: this.mats.gunmetalLight },
          { entity: finL, baseMat: this.mats.turretHull },
          { entity: finR, baseMat: this.mats.turretHull },
        ],
      };
    }

    if (e.kind === 'charger') {
      // Armored Siege Juggernaut (wide beveled hex-armor hull, shoulder pauldrons, dorsal turret, glowing reactor)
      this._addContactShadow(root, 2.65, 2.65);
      const hull = this._addPart(body, 'SiegeHull', 'box', this.mats.chargerHull, [0, 0.56, 0], [1.82, 0.58, 1.62]);
      const prow = this._addPart(body, 'SiegeProw', 'box', this.mats.chargerArmor, [0.88, 0.48, 0], [0.62, 0.38, 1.38], [0, 0, -20]);
      const paulL = this._addPart(body, 'SiegePauldronL', 'box', this.mats.chargerArmor, [0.06, 0.72, -0.98], [1.26, 0.52, 0.44], [12, 0, 0]);
      const paulR = this._addPart(body, 'SiegePauldronR', 'box', this.mats.chargerArmor, [0.06, 0.72, 0.98], [1.26, 0.52, 0.44], [-12, 0, 0]);
      this._addPart(body, 'SiegeVentL', 'box', this.mats.chargerCore, [0.06, 0.84, -1.16], [0.82, 0.12, 0.08]);
      this._addPart(body, 'SiegeVentR', 'box', this.mats.chargerCore, [0.06, 0.84, 1.16], [0.82, 0.12, 0.08]);
      const core = this._addPart(body, 'SiegeReactor', 'sphere', this.mats.chargerCore, [-0.66, 0.86, 0], [0.58, 0.44, 0.58]);

      const turret = new pc.Entity('SiegeDorsalTurret');
      turret.setLocalPosition(0.14, 1.06, 0);
      this._addPart(turret, 'SiegeTurretCap', 'box', this.mats.gunmetalLight, [0, 0, 0], [0.9, 0.36, 0.86]);
      this._addPart(turret, 'SiegeCannonL', 'box', this.mats.gunmetal, [0.64, 0.02, -0.24], [0.96, 0.16, 0.16]);
      this._addPart(turret, 'SiegeCannonR', 'box', this.mats.gunmetal, [0.64, 0.02, 0.24], [0.96, 0.16, 0.16]);
      this._addPart(turret, 'SiegeMuzzleL', 'box', this.mats.chargerCore, [1.08, 0.02, -0.24], [0.16, 0.18, 0.18]);
      this._addPart(turret, 'SiegeMuzzleR', 'box', this.mats.chargerCore, [1.08, 0.02, 0.24], [0.16, 0.18, 0.18]);
      body.addChild(turret);

      this.app.root.addChild(root);
      return {
        root,
        body,
        kind: e.kind,
        core,
        turret,
        flashMeshes: [
          { entity: hull, baseMat: this.mats.chargerHull },
          { entity: prow, baseMat: this.mats.chargerArmor },
          { entity: paulL, baseMat: this.mats.chargerArmor },
          { entity: paulR, baseMat: this.mats.chargerArmor },
        ],
      };
    }

    // Boss: Aegis Dreadnought multi-layered sci-fi mothership (faces +Z toward player)
    this._addContactShadow(root, 7.6, 5.2);

    // Layered central dreadnought hull
    const hullMain = this._addPart(body, 'BossHullMain', 'box', this.mats.bossHull, [0, 0.78, 0], [4.1, 0.84, 2.55]);
    const hullUpper = this._addPart(body, 'BossHullUpper', 'box', this.mats.gunmetal, [0, 1.32, -0.15], [3.05, 0.44, 1.85]);
    const prow = this._addPart(body, 'BossProw', 'box', this.mats.bossWing, [0, 0.86, 1.48], [2.1, 0.48, 0.92], [14, 0, 0]);
    const visor = this._addPart(body, 'BossBridgeVisor', 'box', this.mats.bossCoreP1, [0, 1.16, 1.66], [1.45, 0.14, 0.16]);

    // Forward prow twin siege cannons
    this._addPart(body, 'BossProwGunL', 'box', this.mats.gunmetalLight, [-0.72, 0.78, 2.02], [0.24, 0.22, 0.92]);
    this._addPart(body, 'BossProwGunR', 'box', this.mats.gunmetalLight, [0.72, 0.78, 2.02], [0.24, 0.22, 0.92]);

    // Armored wing nacelles + wingtip blades + glowing energy strips
    this._addPart(body, 'BossWingStrutL', 'box', this.mats.gunmetal, [-1.95, 0.84, 0.1], [1.1, 0.44, 1.65]);
    this._addPart(body, 'BossWingStrutR', 'box', this.mats.gunmetal, [1.95, 0.84, 0.1], [1.1, 0.44, 1.65]);

    const wingL = this._addPart(body, 'BossWingL', 'box', this.mats.bossWing, [-2.85, 0.82, 0.22], [1.55, 0.72, 3.45]);
    const wingR = this._addPart(body, 'BossWingR', 'box', this.mats.bossWing, [2.85, 0.82, 0.22], [1.55, 0.72, 3.45]);
    this._addPart(body, 'BossBladeL', 'box', this.mats.gunmetalLight, [-3.82, 0.76, 0.35], [0.56, 0.28, 2.65], [0, 0, 18]);
    this._addPart(body, 'BossBladeR', 'box', this.mats.gunmetalLight, [3.82, 0.76, 0.35], [0.56, 0.28, 2.65], [0, 0, -18]);

    const wingStripL = this._addPart(body, 'BossStripL', 'box', this.mats.bossCoreP1, [-2.85, 1.2, 0.22], [0.24, 0.1, 2.85]);
    const wingStripR = this._addPart(body, 'BossStripR', 'box', this.mats.bossCoreP1, [2.85, 1.2, 0.22], [0.24, 0.1, 2.85]);

    // Rear heavy thruster vents
    const thrusters: pc.Entity[] = [];
    for (const tx of [-2.85, -1.05, 1.05, 2.85]) {
      this._addPart(body, `BossEng_${tx}`, 'cylinder', this.mats.gunmetal, [tx, 0.74, -1.52], [0.46, 0.52, 0.46], [90, 0, 0]);
      const plume = this._addPart(body, `BossPlume_${tx}`, 'cone', this.mats.cyanGlow, [tx, 0.74, -1.96], [0.34, 0.75, 0.34], [-90, 0, 0]);
      thrusters.push(plume);
    }

    // Twin articulated side turrets on wings (local +X forward so they track player!)
    const makeBossSideTurret = (name: string, x: number) => {
      const t = new pc.Entity(name);
      t.setLocalPosition(x, 1.38, 0.35);
      this._addPart(t, `${name}_Cap`, 'cylinder', this.mats.gunmetalLight, [0, 0, 0], [0.82, 0.36, 0.82]);
      this._addPart(t, `${name}_GunL`, 'box', this.mats.gunmetal, [0.55, 0.04, -0.18], [0.85, 0.14, 0.14]);
      this._addPart(t, `${name}_GunR`, 'box', this.mats.gunmetal, [0.55, 0.04, 0.18], [0.85, 0.14, 0.14]);
      body.addChild(t);
      return t;
    };
    const wingTurretL = makeBossSideTurret('BossTurretL', -2.85);
    const wingTurretR = makeBossSideTurret('BossTurretR', 2.85);

    // Armored central pulsing reactor core + subtle halo
    const core = new pc.Entity('BossReactorCore');
    core.setLocalPosition(0, 1.72, -0.1);
    const coreInner = this._addPart(core, 'BossCoreInner', 'sphere', this.mats.bossCoreP1, [0, 0, 0], [1.08, 1.08, 1.08]);
    const coreHalo = this._addPart(core, 'BossCoreHalo', 'sphere', this.mats.bossHaloP1, [0, 0, 0], [1.52, 1.52, 1.52]);
    body.addChild(core);

    // Rotating razor-thin outer energy ring with 4 orbiting emitter nodes
    const outerRing = new pc.Entity('BossOuterRing');
    outerRing.setLocalPosition(0, 1.68, -0.1);
    const ringTorus = this._addThinRing(outerRing, 'BossRingTorus', this.mats.bossCoreP1, [0, 0, 0], 3.1);
    const nodeCoords: Array<[number, number]> = [
      [1.55, 0],
      [-1.55, 0],
      [0, 1.55],
      [0, -1.55],
    ];
    const ringNodes: pc.Entity[] = [];
    nodeCoords.forEach(([nx, nz], idx) => {
      ringNodes.push(this._addPart(outerRing, `BossRingNode_${idx}`, 'box', this.mats.bossCoreP1, [nx, 0, nz], [0.28, 0.28, 0.28], [45, 45, 0]));
    });
    body.addChild(outerRing);

    this.app.root.addChild(root);
    return {
      root,
      body,
      kind: e.kind,
      core,
      ring: outerRing,
      wingTurretL,
      wingTurretR,
      thrusters,
      phaseMaterials: [coreInner, coreHalo, ringTorus, visor, wingStripL, wingStripR, ...ringNodes],
      flashMeshes: [
        { entity: hullMain, baseMat: this.mats.bossHull },
        { entity: hullUpper, baseMat: this.mats.gunmetal },
        { entity: prow, baseMat: this.mats.bossWing },
        { entity: wingL, baseMat: this.mats.bossWing },
        { entity: wingR, baseMat: this.mats.bossWing },
      ],
    };
  }

  public sync(sim: OrbitSweeperSimulation, aimWorldX: number, aimWorldZ: number): void {
    const dt = sim.elapsed >= this.lastElapsed ? Math.min(0.1, sim.elapsed - this.lastElapsed) : 0;
    if (sim.elapsed < this.lastElapsed) {
      // Simulation was reset — clear visual transient states
      this.muzzleFlashTimer = 0;
      this.recoilOffset = 0;
      this.lastPlayerHeat = 0;
      for (const g of this.dashGhosts) {
        g.life = 0;
        g.root.enabled = false;
      }
    }
    this.lastElapsed = sim.elapsed;

    const p = sim.player;

    // Detect player shot via heat jump for muzzle flash + barrel recoil
    if (p.heat > this.lastPlayerHeat + 2) {
      this.muzzleFlashTimer = 0.085;
      this.recoilOffset = 0.14;
    }
    this.lastPlayerHeat = p.heat;
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    this.recoilOffset = Math.max(0, this.recoilOffset - dt * 1.4);

    // Player root + smooth chassis orientation + subtle hover bob
    const hoverY = Math.sin(sim.elapsed * 5.2) * 0.055;
    this.playerRoot.setPosition(p.x, 0, p.z);

    const speedSq = p.vx * p.vx + p.vz * p.vz;
    if (speedSq > 0.25) {
      this.playerChassisYaw = (-Math.atan2(p.vz, p.vx) * 180) / Math.PI;
    } else {
      this.playerChassisYaw = (-p.aimAngle * 180) / Math.PI;
    }
    this.playerChassis.setLocalPosition(0, hoverY, 0);
    this.playerChassis.setLocalEulerAngles(0, this.playerChassisYaw, 0);

    // Thruster exhaust flare scales with movement/dash
    const thrustLen = p.invulnerable ? 0.92 : speedSq > 1 ? 0.56 + Math.sin(sim.elapsed * 42) * 0.12 : 0.3;
    this.playerThrusterL.setLocalScale(0.18, thrustLen, 0.18);
    this.playerThrusterR.setLocalScale(0.18, thrustLen, 0.18);

    // Player turret & twin railgun tracking + recoil + heat color shift + muzzle flash
    this.playerTurret.setLocalPosition(0, 0.72 + hoverY, 0);
    this.playerTurret.setLocalEulerAngles(0, (-p.aimAngle * 180) / Math.PI, 0);
    this.playerBarrelL.setLocalPosition(0.56 - this.recoilOffset, 0.02, -0.22);
    this.playerBarrelR.setLocalPosition(0.56 - this.recoilOffset, 0.02, 0.22);

    const railMat = p.overheated || p.heat >= 75 ? this.mats.railHot : p.heat >= 42 ? this.mats.railWarm : this.mats.railCool;
    if (this.playerRailL.render) this.playerRailL.render.material = railMat;
    if (this.playerRailR.render) this.playerRailR.render.material = railMat;

    const showFlash = this.muzzleFlashTimer > 0;
    this.playerMuzzleL.enabled = showFlash;
    this.playerMuzzleR.enabled = showFlash;
    if (showFlash) {
      const fSc = 0.28 + (this.muzzleFlashTimer / 0.085) * 0.22;
      this.playerMuzzleL.setLocalScale(fSc * 1.4, fSc, fSc);
      this.playerMuzzleR.setLocalScale(fSc * 1.4, fSc, fSc);
    }

    // Shield dome + spinning halo ring
    const hasShield = p.shields > 0;
    this.playerShieldRing.enabled = hasShield;
    this.playerShieldDome.enabled = hasShield;
    if (hasShield) {
      const sPulse = 1 + Math.sin(sim.elapsed * 4.5) * 0.04;
      this.playerShieldRing.setLocalEulerAngles(0, sim.elapsed * 105, 0);
      this.playerShieldRing.setLocalScale(2.15 * sPulse, 2.15 * sPulse, 2.15 * sPulse);
      this.playerShieldDome.setLocalScale(2.08 * sPulse, 1.15 * sPulse, 2.08 * sPulse);
    }

    // Player hull dash / hit material feedback
    const hullRender = this.playerCoreMesh.render;
    if (hullRender) {
      hullRender.material = p.invulnerable
        ? this.mats.playerDash
        : p.hitFlashTimer > 0
          ? this.mats.playerHit
          : this.mats.playerHull;
    }

    // Dash afterimage ghost trail
    this.dashGhostCooldown = Math.max(0, this.dashGhostCooldown - dt);
    if ((p.invulnerable || p.dashTimer > 0) && this.dashGhostCooldown <= 0) {
      this.dashGhostCooldown = 0.032;
      const slot = this.dashGhosts.find((g) => g.life <= 0) ?? this.dashGhosts[0];
      slot.life = slot.maxLife;
      slot.root.enabled = true;
      slot.root.setPosition(p.x, 0, p.z);
      slot.root.setEulerAngles(0, this.playerChassisYaw, 0);
      slot.root.setLocalScale(1.02, 1.02, 1.02);
    }
    for (const g of this.dashGhosts) {
      if (g.life > 0) {
        g.life = Math.max(0, g.life - dt);
        if (g.life <= 0) {
          g.root.enabled = false;
        } else {
          const frac = g.life / g.maxLife;
          const sc = 0.55 + frac * 0.45;
          g.root.setLocalScale(sc, sc, sc);
        }
      }
    }

    // Animate reactor pylon emissive crown rings, corner beacons & orbital star motes
    for (let i = 0; i < this.pylonRings.length; i++) {
      const ring = this.pylonRings[i];
      const pulse = 1.68 + Math.sin(sim.elapsed * 2.8 + i * 1.4) * 0.08;
      ring.setLocalScale(pulse, pulse, pulse);
      ring.setLocalEulerAngles(0, sim.elapsed * 32 + i * 45, 0);
    }
    for (let i = 0; i < this.cornerBeacons.length; i++) {
      const b = this.cornerBeacons[i];
      const bp = 1.06 + Math.sin(sim.elapsed * 3.4 + i * 1.57) * 0.1;
      b.setLocalScale(bp, bp, bp);
      b.setLocalEulerAngles(0, -sim.elapsed * 48, 0);
    }
    for (const m of this.starMotes) {
      const y = m.baseY + Math.sin(sim.elapsed * m.speed + m.phase) * 0.45;
      const pos = m.entity.getLocalPosition();
      m.entity.setLocalPosition(pos.x, y, pos.z);
      const twinkle = m.baseScale * (0.8 + Math.sin(sim.elapsed * (m.speed * 2.1) + m.phase) * 0.25);
      m.entity.setLocalScale(twinkle, twinkle, twinkle);
    }

    // Aim reticle
    this.aimReticle.setPosition(aimWorldX, 0.07, aimWorldZ);
    this.aimReticle.setEulerAngles(0, sim.elapsed * 115, 0);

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

      const toPlayerAngle = Math.atan2(p.z - e.z, p.x - e.x);
      const toPlayerYaw = (-toPlayerAngle * 180) / Math.PI;

      // Hit flash feedback on armor parts
      if (entry.flashMeshes) {
        const flashing = e.hitFlash > 0;
        for (const fm of entry.flashMeshes) {
          if (fm.entity.render) {
            fm.entity.render.material = flashing ? this.mats.enemyHitFlash : fm.baseMat;
          }
        }
      }

      if (e.kind === 'scout') {
        const moveAng = Math.hypot(e.vx, e.vz) > 0.2 ? Math.atan2(e.vz, e.vx) : toPlayerAngle;
        const yaw = (-moveAng * 180) / Math.PI;
        const bank = Math.sin(sim.elapsed * 7 + e.id) * 14;
        entry.body.setLocalPosition(0, Math.sin(sim.elapsed * 8 + e.id) * 0.07, 0);
        entry.body.setLocalEulerAngles(bank, yaw, 0);
        if (entry.thrusters) {
          const fl = 0.36 + Math.sin(sim.elapsed * 45 + e.id) * 0.1;
          for (const th of entry.thrusters) th.setLocalScale(0.16, fl, 0.16);
        }
      } else if (e.kind === 'turret') {
        entry.body.setLocalPosition(0, Math.sin(sim.elapsed * 4.5 + e.id) * 0.09, 0);
        entry.body.setLocalEulerAngles(0, toPlayerYaw, 0);
        if (entry.ring) {
          entry.ring.setLocalEulerAngles(14, sim.elapsed * 125 + e.id * 40, 0);
        }
        if (entry.core) {
          const cp = 0.3 + Math.sin(sim.elapsed * 10 + e.id) * 0.05;
          entry.core.setLocalScale(cp, cp, cp);
        }
      } else if (e.kind === 'charger') {
        const sway = Math.sin(sim.elapsed * 3.5 + e.id) * 0.05;
        entry.body.setLocalPosition(0, sway, 0);
        const hullAng = Math.hypot(e.vx, e.vz) > 0.15 ? Math.atan2(e.vz, e.vx) : toPlayerAngle;
        const hullYaw = (-hullAng * 180) / Math.PI;
        entry.body.setLocalEulerAngles(0, hullYaw, 0);
        if (entry.turret) {
          entry.turret.setLocalEulerAngles(0, toPlayerYaw - hullYaw, 0);
        }
        if (entry.core) {
          const gp = 0.56 + Math.sin(sim.elapsed * 7 + e.id) * 0.07;
          entry.core.setLocalScale(gp, gp * 0.78, gp);
        }
      } else if (e.kind === 'boss') {
        const isP2 = e.phase === 2;
        const hover = Math.sin(sim.elapsed * (isP2 ? 4.4 : 2.6)) * 0.14;
        const roll = Math.sin(sim.elapsed * (isP2 ? 2.8 : 1.5)) * 3.5;
        entry.body.setLocalPosition(0, hover, 0);
        entry.body.setLocalEulerAngles(0, 0, roll);

        // Wing side turrets track player
        if (entry.wingTurretL) {
          const angL = Math.atan2(p.z - (e.z + 0.35), p.x - (e.x - 2.85));
          entry.wingTurretL.setLocalEulerAngles(0, (-angL * 180) / Math.PI, 0);
        }
        if (entry.wingTurretR) {
          const angR = Math.atan2(p.z - (e.z + 0.35), p.x - (e.x + 2.85));
          entry.wingTurretR.setLocalEulerAngles(0, (-angR * 180) / Math.PI, 0);
        }

        // Rotating outer energy ring
        if (entry.ring) {
          const tilt = isP2 ? 18 : 10;
          entry.ring.setLocalEulerAngles(tilt, sim.elapsed * (isP2 ? 125 : 48), 0);
        }

        // Pulsing reactor core & Phase 1/2 overdrive materials
        if (entry.core) {
          const pulse = 1.0 + Math.sin(sim.elapsed * (isP2 ? 13 : 5)) * (isP2 ? 0.14 : 0.07);
          entry.core.setLocalScale(pulse, pulse, pulse);
        }
        if (entry.phaseMaterials) {
          const coreMat = isP2 ? this.mats.bossCoreP2 : this.mats.bossCoreP1;
          const haloMat = isP2 ? this.mats.bossHaloP2 : this.mats.bossHaloP1;
          for (const pm of entry.phaseMaterials) {
            if (!pm.render) continue;
            const nextMat = pm.name === 'BossCoreHalo' ? haloMat : coreMat;
            pm.render.material = nextMat;
            for (const mi of pm.render.meshInstances) {
              mi.material = nextMat;
            }
          }
        }
        if (entry.thrusters) {
          const pl = (isP2 ? 0.95 : 0.65) + Math.sin(sim.elapsed * 32) * 0.12;
          for (const th of entry.thrusters) th.setLocalScale(0.34, pl, 0.34);
        }
      }
    }
    for (const [id, entry] of this.enemyEntities.entries()) {
      if (!liveEnemyIds.has(id)) {
        entry.root.destroy();
        this.enemyEntities.delete(id);
      }
    }

    // Sync bullets (elongated player plasma bolts & glowing enemy plasma orbs with tails)
    const liveBulletIds = new Set<number>();
    for (const b of sim.bullets) {
      liveBulletIds.add(b.id);
      let entry = this.bulletEntities.get(b.id);
      if (!entry) {
        const root = new pc.Entity(`Bullet_${b.id}`);
        if (b.fromPlayer) {
          this._addPart(root, 'BoltCore', 'box', this.mats.bulletPlayerCore, [0, 0, 0], [0.76, 0.14, 0.14]);
          this._addPart(root, 'BoltTrail', 'box', this.mats.bulletPlayerTrail, [-0.28, 0, 0], [1.24, 0.28, 0.28]);
        } else {
          this._addPart(root, 'OrbCore', 'sphere', this.mats.bulletEnemyCore, [0, 0, 0], [0.42, 0.42, 0.42]);
          this._addPart(root, 'OrbHalo', 'sphere', this.mats.bulletEnemyGlow, [0, 0, 0], [0.72, 0.72, 0.72]);
          this._addPart(root, 'OrbTail', 'cone', this.mats.bulletEnemyGlow, [-0.34, 0, 0], [0.24, 0.56, 0.24], [0, 0, 90]);
        }
        this.app.root.addChild(root);
        entry = { root, fromPlayer: b.fromPlayer };
        this.bulletEntities.set(b.id, entry);
      }
      entry.root.setPosition(b.x, 0.76, b.z);
      const bYaw = (-Math.atan2(b.vz, b.vx) * 180) / Math.PI;
      entry.root.setEulerAngles(0, bYaw, 0);
    }
    for (const [id, entry] of this.bulletEntities.entries()) {
      if (!liveBulletIds.has(id)) {
        entry.root.destroy();
        this.bulletEntities.delete(id);
      }
    }

    // Sync pickups (floating emerald shield crystal + spinning ring + ground glow)
    const livePickupIds = new Set<number>();
    for (const pk of sim.pickups) {
      livePickupIds.add(pk.id);
      let entry = this.pickupEntities.get(pk.id);
      if (!entry) {
        const root = new pc.Entity(`Pickup_${pk.id}`);
        this._addContactShadow(root, 1.5, 1.5);
        this._addThinRing(root, 'PickupGroundRing', this.mats.pickupHalo, [0, 0.06, 0], 1.25);
        const crystal = this._addPart(root, 'PickupCrystal', 'box', this.mats.pickupShield, [0, 0.82, 0], [0.54, 0.54, 0.54], [45, 0, 35]);
        const ring = this._addThinRing(root, 'PickupOrbitRing', this.mats.pickupHalo, [0, 0.82, 0], 1.28, [35, 0, 0]);
        this.app.root.addChild(root);
        entry = { root, crystal, ring };
        this.pickupEntities.set(pk.id, entry);
      }
      entry.root.setPosition(pk.x, 0, pk.z);
      const bob = 0.82 + Math.sin(pk.age * 5) * 0.2;
      entry.crystal.setLocalPosition(0, bob, 0);
      entry.crystal.setLocalEulerAngles(45, pk.age * 130, 35);
      entry.ring.setLocalPosition(0, bob, 0);
      entry.ring.setLocalEulerAngles(35, -pk.age * 165, 20);
    }
    for (const [id, entry] of this.pickupEntities.entries()) {
      if (!livePickupIds.has(id)) {
        entry.root.destroy();
        this.pickupEntities.delete(id);
      }
    }

    // Sync impact spark bursts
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
      const frac = Math.max(0.05, pt.life / pt.maxLife);
      const s = 0.24 * frac;
      const arcY = 0.55 + Math.sin(frac * Math.PI) * 0.55;
      ent.setLocalScale(s * 2.4, s, s);
      ent.setPosition(pt.x, arcY, pt.z);
      const pYaw = (-Math.atan2(pt.vz, pt.vx) * 180) / Math.PI;
      ent.setEulerAngles(0, pYaw, 0);
    }
    for (const [id, ent] of this.particleEntities.entries()) {
      if (!livePtIds.has(id)) {
        ent.destroy();
        this.particleEntities.delete(id);
      }
    }
  }
}
