import * as THREE from 'three';

export interface ProceduralTextureSet {
  concreteFloor: THREE.CanvasTexture;
  concreteFloorBump: THREE.CanvasTexture;
  bunkerWall: THREE.CanvasTexture;
  bunkerWallBump: THREE.CanvasTexture;
  containerOlive: THREE.CanvasTexture;
  containerSlate: THREE.CanvasTexture;
  containerOrange: THREE.CanvasTexture;
  containerBump: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  crateAlbedo: THREE.CanvasTexture;
  outerTerrain: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  muzzleFlash: THREE.CanvasTexture;
  skyEquirect: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!clamp) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildConcreteFloor(aniso: number): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = seededRand(101);

  ctx.fillStyle = '#5a6166';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Aggregate speckles & weathered concrete variation
  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 2.8;
    const tone = 72 + Math.floor(rand() * 38);
    const alpha = 0.08 + rand() * 0.14;
    ctx.fillStyle = `rgba(${tone},${tone + 3},${tone + 5},${alpha})`;
    ctx.fillRect(x, y, r, r);

    const bTone = 100 + Math.floor(rand() * 60);
    bctx.fillStyle = `rgba(${bTone},${bTone},${bTone},0.16)`;
    bctx.fillRect(x, y, r, r);
  }

  // Subtle grime patches
  for (let i = 0; i < 16; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const rad = 28 + rand() * 68;
    const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, rad);
    grad.addColorStop(0, 'rgba(38,42,45,0.22)');
    grad.addColorStop(1, 'rgba(38,42,45,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
  }

  // Expansion joint grid (2x2 slabs per tile)
  const step = size / 2;
  ctx.strokeStyle = 'rgba(28,32,35,0.75)';
  ctx.lineWidth = 4;
  bctx.strokeStyle = '#282828';
  bctx.lineWidth = 5;
  for (let i = 0; i <= 2; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(p, 0);
    bctx.lineTo(p, size);
    bctx.moveTo(0, p);
    bctx.lineTo(size, p);
    bctx.stroke();
  }

  // Subtle bevel highlight alongside joints
  ctx.strokeStyle = 'rgba(135,144,150,0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(4, size);
  ctx.moveTo(step + 4, 0);
  ctx.lineTo(step + 4, size);
  ctx.moveTo(0, 4);
  ctx.lineTo(size, 4);
  ctx.moveTo(0, step + 4);
  ctx.lineTo(size, step + 4);
  ctx.stroke();

  // Corner tactical tie-down crosses
  ctx.strokeStyle = 'rgba(214,220,224,0.16)';
  ctx.lineWidth = 2;
  for (const cx of [step * 0.5, step * 1.5]) {
    for (const cy of [step * 0.5, step * 1.5]) {
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy);
      ctx.lineTo(cx + 10, cy);
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx, cy + 10);
      ctx.stroke();
    }
  }

  return {
    color: finalizeTexture(c, true, aniso, 14, 14),
    bump: finalizeTexture(bc, false, aniso, 14, 14),
  };
}

function buildBunkerWall(aniso: number): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = seededRand(202);

  ctx.fillStyle = '#6c7376';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Horizontal concrete pour strata
  for (let y = 0; y < size; y += 64) {
    const shade = Math.floor((rand() - 0.5) * 14);
    ctx.fillStyle = `rgb(${108 + shade},${115 + shade},${118 + shade})`;
    ctx.fillRect(0, y, size, 64);
  }

  // Grit noise
  for (let i = 0; i < 3600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 70 + Math.floor(rand() * 70);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 3},0.12)`;
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = `rgba(${v},${v},${v},0.18)`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Vertical rain streaks from top
  for (let i = 0; i < 28; i++) {
    const x = rand() * size;
    const w = 3 + rand() * 8;
    const h = 40 + rand() * 140;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(32,36,38,0.28)');
    g.addColorStop(1, 'rgba(32,36,38,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, h);
  }

  // Panel seams and anchor bolts
  ctx.strokeStyle = 'rgba(26,30,33,0.65)';
  ctx.lineWidth = 4;
  bctx.strokeStyle = '#202020';
  bctx.lineWidth = 5;
  for (let x = 0; x <= size; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.lineTo(x, size);
    bctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Anchor holes
  for (let x = 24; x < size; x += 128) {
    for (const y of [40, size / 2 - 40, size / 2 + 40, size - 40]) {
      ctx.fillStyle = '#2e3438';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.arc(x + 80, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle dark lower plinth stain
  const baseGrad = ctx.createLinearGradient(0, size - 110, 0, size);
  baseGrad.addColorStop(0, 'rgba(24,28,30,0)');
  baseGrad.addColorStop(1, 'rgba(24,28,30,0.48)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, size - 110, size, 110);

  return {
    color: finalizeTexture(c, true, aniso, 2, 1),
    bump: finalizeTexture(bc, false, aniso, 2, 1),
  };
}

function buildContainerTexture(baseHex: string, stripeHex: string, code: string, aniso: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(code.charCodeAt(0) * 31 + 7);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Vertical steel corrugation ribs
  const ribW = 24;
  for (let x = 0; x < size; x += ribW) {
    const g = ctx.createLinearGradient(x, 0, x + ribW, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.30)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.12)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.03)');
    g.addColorStop(0.85, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0.32)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 28, ribW, size - 56);
  }

  // Top & bottom welded frame beams
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 0, size, 28);
  ctx.fillRect(0, size - 28, size, 28);

  // Accent stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, size - 88, size, 18);

  // Edge scuffing / rust speckles
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() < 0.5 ? rand() * 48 : size - rand() * 48;
    ctx.fillStyle = rand() < 0.6 ? 'rgba(20,22,24,0.24)' : 'rgba(130,78,38,0.18)';
    ctx.fillRect(x, y, 2 + rand() * 5, 2 + rand() * 3);
  }

  // Tactical stencil marking
  ctx.fillStyle = 'rgba(240,244,246,0.72)';
  ctx.font = 'bold 42px monospace';
  ctx.fillText(code, 34, 92);
  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = 'rgba(240,244,246,0.48)';
  ctx.fillText('SECTOR-04  TACTICAL CARGO', 36, 120);

  // Corner brackets
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  return finalizeTexture(c, true, aniso, 1, 1, true);
}

function buildContainerBump(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const ribW = 12;
  for (let x = 0; x < size; x += ribW) {
    const g = ctx.createLinearGradient(x, 0, x + ribW, 0);
    g.addColorStop(0, '#383838');
    g.addColorStop(0.3, '#dcdcdc');
    g.addColorStop(0.7, '#d0d0d0');
    g.addColorStop(1, '#383838');
    ctx.fillStyle = g;
    ctx.fillRect(x, 14, ribW, size - 28);
  }
  ctx.fillStyle = '#f0f0f0';
  ctx.fillRect(0, 0, size, 14);
  ctx.fillRect(0, size - 14, size, 14);
  return finalizeTexture(c, false, aniso, 1, 1, true);
}

function buildHazardStripe(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#1d2226';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#f97316';
  for (let i = -size; i < size * 2; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i - size + 32, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }
  // Light wear
  const rand = seededRand(505);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = 'rgba(20,24,26,0.22)';
    ctx.fillRect(rand() * size, rand() * size, 3 + rand() * 5, 2 + rand() * 3);
  }
  return finalizeTexture(c, true, aniso, 3, 1);
}

function buildCrateTexture(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(606);

  ctx.fillStyle = '#3f4938';
  ctx.fillRect(0, 0, size, size);

  // Subtle composite grain
  for (let i = 0; i < 1200; i++) {
    const v = 50 + Math.floor(rand() * 30);
    ctx.fillStyle = `rgba(${v},${v + 8},${v - 4},0.18)`;
    ctx.fillRect(rand() * size, rand() * size, 3, 2);
  }

  // Border frame & cross ribs
  ctx.strokeStyle = '#252b22';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, size - 18, size - 18);

  ctx.fillStyle = '#293026';
  ctx.fillRect(0, size * 0.25, size, 12);
  ctx.fillRect(0, size * 0.72, size, 12);

  // Corner metal brackets
  ctx.fillStyle = '#1d2226';
  const corners = [
    [0, 0],
    [size - 34, 0],
    [0, size - 34],
    [size - 34, size - 34],
  ];
  for (const [cx, cy] of corners) {
    ctx.fillRect(cx, cy, 34, 34);
  }

  // Orange supply bar & stencil
  ctx.fillStyle = '#f97316';
  ctx.fillRect(36, 108, 64, 14);
  ctx.fillStyle = 'rgba(235,240,235,0.68)';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('TAC-SUPPLY', 36, 152);

  return finalizeTexture(c, true, aniso, 1, 1, true);
}

function buildOuterTerrain(aniso: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(707);

  ctx.fillStyle = '#4e483e';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.5 + rand() * 4;
    const pick = rand();
    if (pick < 0.45) ctx.fillStyle = 'rgba(104,92,76,0.22)';
    else if (pick < 0.8) ctx.fillStyle = 'rgba(62,56,48,0.26)';
    else ctx.fillStyle = 'rgba(72,78,60,0.22)';
    ctx.fillRect(x, y, r, r);
  }

  return finalizeTexture(c, true, aniso, 24, 24);
}

function buildContactShadow(aniso: number): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return finalizeTexture(c, true, aniso, 1, 1, true);
}

function buildMuzzleFlash(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, 118);
  core.addColorStop(0, 'rgba(255,252,220,1)');
  core.addColorStop(0.22, 'rgba(255,190,85,0.92)');
  core.addColorStop(0.52, 'rgba(249,115,22,0.45)');
  core.addColorStop(1, 'rgba(249,115,22,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Star spikes
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    const spike = ctx.createLinearGradient(0, -12, 0, 12);
    spike.addColorStop(0, 'rgba(255,220,130,0)');
    spike.addColorStop(0.5, 'rgba(255,245,200,0.85)');
    spike.addColorStop(1, 'rgba(255,220,130,0)');
    ctx.fillStyle = spike;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(122, 0);
    ctx.lineTo(0, 11);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  return finalizeTexture(c, true, aniso, 1, 1, true);
}

function buildSkyEquirect(aniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);

  // Golden-dusk tactical atmosphere: deep slate-blue zenith -> steel mist -> warm amber horizon
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0.0, '#101822');
  skyGrad.addColorStop(0.28, '#263544');
  skyGrad.addColorStop(0.46, '#5c666d');
  skyGrad.addColorStop(0.52, '#c98856');
  skyGrad.addColorStop(0.57, '#755f4f');
  skyGrad.addColorStop(0.65, '#3b3936');
  skyGrad.addColorStop(1.0, '#232424');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft low sun glow
  const sunX = w * 0.68;
  const sunY = h * 0.485;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 190);
  sunGlow.addColorStop(0, 'rgba(255,240,205,0.95)');
  sunGlow.addColorStop(0.18, 'rgba(255,180,105,0.55)');
  sunGlow.addColorStop(0.5, 'rgba(249,115,22,0.16)');
  sunGlow.addColorStop(1, 'rgba(249,115,22,0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(sunX - 190, sunY - 190, 380, 380);

  // High wispy cloud bands
  const rand = seededRand(909);
  for (let i = 0; i < 42; i++) {
    const x = rand() * w;
    const y = h * (0.14 + rand() * 0.30);
    const rw = 80 + rand() * 190;
    const rh = 6 + rand() * 16;
    const g = ctx.createRadialGradient(x, y, 4, x, y, rw * 0.5);
    g.addColorStop(0, 'rgba(220,200,185,0.12)');
    g.addColorStop(1, 'rgba(220,200,185,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, rh / rw);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rw * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = finalizeTexture(c, true, aniso, 1, 1, true);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const floor = buildConcreteFloor(maxAnisotropy);
  const wall = buildBunkerWall(maxAnisotropy);
  const containerOlive = buildContainerTexture('#3e4a38', '#f97316', 'TS-01', maxAnisotropy);
  const containerSlate = buildContainerTexture('#2d3740', '#22c55e', 'AR-04', maxAnisotropy);
  const containerOrange = buildContainerTexture('#a95220', '#181c20', 'HZ-09', maxAnisotropy);
  const containerBump = buildContainerBump(maxAnisotropy);
  const hazardStripe = buildHazardStripe(maxAnisotropy);
  const crateAlbedo = buildCrateTexture(maxAnisotropy);
  const outerTerrain = buildOuterTerrain(maxAnisotropy);
  const contactShadow = buildContactShadow(maxAnisotropy);
  const muzzleFlash = buildMuzzleFlash(maxAnisotropy);
  const skyEquirect = buildSkyEquirect(maxAnisotropy);

  const list = [
    floor.color,
    floor.bump,
    wall.color,
    wall.bump,
    containerOlive,
    containerSlate,
    containerOrange,
    containerBump,
    hazardStripe,
    crateAlbedo,
    outerTerrain,
    contactShadow,
    muzzleFlash,
    skyEquirect,
  ];

  return {
    concreteFloor: floor.color,
    concreteFloorBump: floor.bump,
    bunkerWall: wall.color,
    bunkerWallBump: wall.bump,
    containerOlive,
    containerSlate,
    containerOrange,
    containerBump,
    hazardStripe,
    crateAlbedo,
    outerTerrain,
    contactShadow,
    muzzleFlash,
    skyEquirect,
    dispose: () => {
      list.forEach((t) => t.dispose());
    },
  };
}
