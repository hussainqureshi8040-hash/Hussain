import * as THREE from 'three';

export interface ProceduralTextures {
  asphaltNS: THREE.CanvasTexture;
  asphaltEW: THREE.CanvasTexture;
  intersection: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  woodDeck: THREE.CanvasTexture;
  rampHazard: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  glassTowerA: THREE.CanvasTexture;
  glassTowerB: THREE.CanvasTexture;
  glassTowerC: THREE.CanvasTexture;
  artDecoFacadeA: THREE.CanvasTexture;
  artDecoFacadeB: THREE.CanvasTexture;
  artDecoFacadeC: THREE.CanvasTexture;
  palmBark: THREE.CanvasTexture;
  dispose: () => void;
}

function finalize(tex: THREE.CanvasTexture, anisotropy: number, rx = 1, ry = 1): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeAsphalt(orientation: 'ns' | 'ew', aniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Rich dark wet-sheen asphalt base
  ctx.fillStyle = '#252932';
  ctx.fillRect(0, 0, size, size);

  // Subtle aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 28 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Slight tire wear tracks
  if (orientation === 'ns') {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0.18, 'rgba(10,12,18,0)');
    grad.addColorStop(0.28, 'rgba(10,12,18,0.22)');
    grad.addColorStop(0.38, 'rgba(10,12,18,0)');
    grad.addColorStop(0.62, 'rgba(10,12,18,0)');
    grad.addColorStop(0.72, 'rgba(10,12,18,0.22)');
    grad.addColorStop(0.82, 'rgba(10,12,18,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Shoulder white lines
    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.fillRect(22, 0, 10, size);
    ctx.fillRect(size - 32, 0, 10, size);

    // Double yellow center line
    ctx.fillStyle = '#f5b82e';
    ctx.fillRect(size / 2 - 11, 0, 7, size);
    ctx.fillRect(size / 2 + 4, 0, 7, size);

    // Dashed lane dividers
    ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
    for (let y = 16; y < size; y += 96) {
      ctx.fillRect(size * 0.27, y, 6, 48);
      ctx.fillRect(size * 0.72, y, 6, 48);
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0.18, 'rgba(10,12,18,0)');
    grad.addColorStop(0.28, 'rgba(10,12,18,0.22)');
    grad.addColorStop(0.38, 'rgba(10,12,18,0)');
    grad.addColorStop(0.62, 'rgba(10,12,18,0)');
    grad.addColorStop(0.72, 'rgba(10,12,18,0.22)');
    grad.addColorStop(0.82, 'rgba(10,12,18,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.fillRect(0, 22, size, 10);
    ctx.fillRect(0, size - 32, size, 10);

    ctx.fillStyle = '#f5b82e';
    ctx.fillRect(0, size / 2 - 11, size, 7);
    ctx.fillRect(0, size / 2 + 4, size, 7);

    ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
    for (let x = 16; x < size; x += 96) {
      ctx.fillRect(x, size * 0.27, 48, 6);
      ctx.fillRect(x, size * 0.72, 48, 6);
    }
  }

  return finalize(new THREE.CanvasTexture(c), aniso, 1, 1);
}

function makeIntersection(aniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#242832';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4000; i++) {
    const v = 28 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  // Zebra crosswalks on all 4 sides
  ctx.fillStyle = 'rgba(248, 250, 252, 0.82)';
  const stripeW = 24;
  const gap = 22;
  for (let i = 48; i < size - 48; i += stripeW + gap) {
    ctx.fillRect(i, 12, stripeW, 56);
    ctx.fillRect(i, size - 68, stripeW, 56);
    ctx.fillRect(12, i, 56, stripeW);
    ctx.fillRect(size - 68, i, 56, stripeW);
  }

  return finalize(new THREE.CanvasTexture(c), aniso, 1, 1);
}

function makeSidewalk(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 64) {
    for (let x = 0; x < size; x += 64) {
      const shade = 196 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
      ctx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }
  return finalize(new THREE.CanvasTexture(c), aniso, 8, 8);
}

function makeGrass(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3b6b38';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4500; i++) {
    const g = 88 + Math.floor(Math.random() * 52);
    const r = 42 + Math.floor(Math.random() * 34);
    const b = 36 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 4);
  }
  return finalize(new THREE.CanvasTexture(c), aniso, 18, 18);
}

function makeSand(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e8cf9b';
  ctx.fillRect(0, 0, size, size);

  // Subtle wind ripples
  for (let y = 0; y < size; y += 16) {
    ctx.fillStyle = 'rgba(196, 160, 102, 0.18)';
    ctx.fillRect(0, y, size, 5);
  }
  for (let i = 0; i < 5000; i++) {
    const v = 195 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgba(${v},${v - 24},${v - 72},0.55)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  return finalize(new THREE.CanvasTexture(c), aniso, 10, 22);
}

function makeWoodDeck(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7c5636';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 32) {
    const tone = 108 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${tone},${Math.floor(tone * 0.72)},${Math.floor(tone * 0.45)})`;
    ctx.fillRect(0, y + 1, size, 29);
    ctx.fillStyle = 'rgba(40,24,10,0.45)';
    ctx.fillRect(0, y, size, 2);
  }
  return finalize(new THREE.CanvasTexture(c), aniso, 14, 2);
}

function makeRampHazard(aniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, size, size);

  // Diagonal chevrons
  ctx.fillStyle = '#f59e0b';
  for (let i = -size; i < size * 2; i += 48) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size / 2, i - 44);
    ctx.lineTo(size, i);
    ctx.lineTo(size, i + 20);
    ctx.lineTo(size / 2, i - 24);
    ctx.lineTo(0, i + 20);
    ctx.closePath();
    ctx.fill();
  }
  return finalize(new THREE.CanvasTexture(c), aniso, 1, 1);
}

function makeContactShadow(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.75)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeGlassTower(baseHex: string, windowLitHex: string, aniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 20;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = Math.random();
      if (lit > 0.72) {
        ctx.fillStyle = windowLitHex;
      } else if (lit > 0.45) {
        ctx.fillStyle = 'rgba(255, 224, 178, 0.32)';
      } else if (lit > 0.18) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      }
      ctx.fillRect(col * cw + 4, r * rh + 4, cw - 8, rh - 8);
    }
    // Floor slab divider
    ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.fillRect(0, r * rh, w, 3);
  }
  return finalize(new THREE.CanvasTexture(c), aniso, 1, 1);
}

function makeArtDecoFacade(baseHex: string, trimHex: string, neonHex: string, aniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Horizontal Art Deco banding
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 12, w, 12);
  ctx.fillRect(0, 32, w, 6);
  ctx.fillRect(0, h - 38, w, 10);

  // Neon accent line
  ctx.fillStyle = neonHex;
  ctx.fillRect(0, 26, w, 4);

  // Symmetrical recessed windows with sunset glow
  for (let r = 0; r < 4; r++) {
    const wy = 52 + r * 44;
    for (let col = 0; col < 5; col++) {
      const wx = 18 + col * 46;
      ctx.fillStyle = Math.random() > 0.35 ? '#fde68a' : '#1e293b';
      ctx.fillRect(wx, wy, 28, 28);
      // Deco eyebrow ledge
      ctx.fillStyle = trimHex;
      ctx.fillRect(wx - 4, wy - 4, 36, 4);
    }
  }
  return finalize(new THREE.CanvasTexture(c), aniso, 1, 1);
}

function makePalmBark(aniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7c6148';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(60, 42, 26, 0.55)' : 'rgba(155, 130, 100, 0.25)';
    ctx.fillRect(0, y, w, 7);
  }
  return finalize(new THREE.CanvasTexture(c), aniso, 1, 2);
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const textures: ProceduralTextures = {
    asphaltNS: makeAsphalt('ns', aniso),
    asphaltEW: makeAsphalt('ew', aniso),
    intersection: makeIntersection(aniso),
    sidewalk: makeSidewalk(aniso),
    grass: makeGrass(aniso),
    sand: makeSand(aniso),
    woodDeck: makeWoodDeck(aniso),
    rampHazard: makeRampHazard(aniso),
    contactShadow: makeContactShadow(),
    glassTowerA: makeGlassTower('#1e3a5f', '#fef08a', aniso),
    glassTowerB: makeGlassTower('#1f2937', '#fde68a', aniso),
    glassTowerC: makeGlassTower('#164e63', '#fb923c', aniso),
    artDecoFacadeA: makeArtDecoFacade('#f8e8dc', '#ffffff', '#ff4d8d', aniso),
    artDecoFacadeB: makeArtDecoFacade('#d6f3ee', '#f8fafc', '#06b6d4', aniso),
    artDecoFacadeC: makeArtDecoFacade('#fde9cc', '#fff7ed', '#f59e0b', aniso),
    palmBark: makePalmBark(aniso),
    dispose() {
      this.asphaltNS.dispose();
      this.asphaltEW.dispose();
      this.intersection.dispose();
      this.sidewalk.dispose();
      this.grass.dispose();
      this.sand.dispose();
      this.woodDeck.dispose();
      this.rampHazard.dispose();
      this.contactShadow.dispose();
      this.glassTowerA.dispose();
      this.glassTowerB.dispose();
      this.glassTowerC.dispose();
      this.artDecoFacadeA.dispose();
      this.artDecoFacadeB.dispose();
      this.artDecoFacadeC.dispose();
      this.palmBark.dispose();
    },
  };
  return textures;
}
