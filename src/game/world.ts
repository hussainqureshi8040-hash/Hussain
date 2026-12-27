import * as THREE from 'three';
import { createPalmTree, createStreetLamp, createYacht } from './models';
import { ProceduralTextures } from './textures';
import { BoxCollider, RAMP_DEFS, RampDef, VehicleKind, WORLD_CONFIG } from './types';

export interface WorldParkedSpawn {
  kind: VehicleKind;
  x: number;
  z: number;
  heading: number;
  color?: number;
}

export interface WorldData {
  group: THREE.Group;
  colliders: BoxCollider[];
  oceanMesh: THREE.Mesh;
  oceanGeo: THREE.PlaneGeometry;
  oceanBaseY: Float32Array;
  lampMaterials: THREE.MeshStandardMaterial[];
  neonMaterials: THREE.MeshStandardMaterial[];
  yachts: THREE.Group[];
  repairPos: THREE.Vector3;
  repairRing: THREE.Mesh;
  parkedSpawns: WorldParkedSpawn[];
  pedPaths: Array<{ x: number; zMin: number; zMax: number; dir: 1 | -1 }>;
  groundHeightAt: (x: number, z: number) => number;
  getRampAt: (x: number, z: number) => { y: number; ramp: RampDef; onSlope: boolean } | null;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildViceWorld(textures: ProceduralTextures): WorldData {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const lampMaterials: THREE.MeshStandardMaterial[] = [];
  const neonMaterials: THREE.MeshStandardMaterial[] = [];
  const yachts: THREE.Group[] = [];
  const rand = seededRand(8052026);

  const islandW = WORLD_CONFIG.islandMaxX - WORLD_CONFIG.islandMinX; // 545
  const islandD = WORLD_CONFIG.islandMaxZ - WORLD_CONFIG.islandMinZ; // 660
  const islandCX = (WORLD_CONFIG.islandMinX + WORLD_CONFIG.islandMaxX) / 2;

  // --- 1. Base Island Ground (Grass / City Turf) ---
  const landGeo = new THREE.BoxGeometry(islandW - 32, 3.0, islandD);
  const landMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.94,
    metalness: 0.0,
  });
  const landMesh = new THREE.Mesh(landGeo, landMat);
  landMesh.position.set(islandCX - 16, -1.5, 0);
  landMesh.receiveShadow = true;
  group.add(landMesh);

  // Subtle concrete seawall around north/west/south edges
  const seawallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(islandW + 18, 1.8, 3), seawallMat);
  wallN.position.set(islandCX + 2, -0.6, WORLD_CONFIG.islandMinZ);
  group.add(wallN);
  const wallS = wallN.clone();
  wallS.position.z = WORLD_CONFIG.islandMaxZ;
  group.add(wallS);
  const wallW = new THREE.Mesh(new THREE.BoxGeometry(3, 1.8, islandD + 4), seawallMat);
  wallW.position.set(WORLD_CONFIG.islandMinX, -0.6, 0);
  group.add(wallW);

  // --- 2. Golden Sandy Beach (East Coast sloping smoothly into the Atlantic) ---
  const beachW = 86;
  const beachGeo = new THREE.PlaneGeometry(beachW, islandD + 12, 16, 10);
  beachGeo.rotateX(-Math.PI / 2);
  const bp = beachGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const lx = bp.getX(i); // -43..+43
    const t = (lx + beachW / 2) / beachW; // 0 (west edge) -> 1 (water edge)
    // Gentle slope from Y=0.02 down to Y=-1.1 under water
    bp.setY(i, 0.02 - Math.pow(t, 1.55) * 1.45);
  }
  beachGeo.computeVertexNormals();
  const beachMat = new THREE.MeshStandardMaterial({
    map: textures.sand,
    roughness: 0.92,
    metalness: 0.0,
  });
  const beachMesh = new THREE.Mesh(beachGeo, beachMat);
  beachMesh.position.set(148 + beachW / 2, 0, 0);
  beachMesh.receiveShadow = true;
  group.add(beachMesh);

  // --- 3. Animated Turquoise Atlantic Ocean ---
  const oceanGeo = new THREE.PlaneGeometry(2800, 2800, 52, 52);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanBaseY = new Float32Array(oceanGeo.attributes.position.count);
  const op = oceanGeo.attributes.position;
  for (let i = 0; i < op.count; i++) {
    oceanBaseY[i] = op.getY(i);
  }
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5a4,
    roughness: 0.14,
    metalness: 0.25,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.9,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(220, WORLD_CONFIG.waterY, 0);
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);

  // --- 4. Road Grid & Sidewalks (Offset Y cleanly to avoid Z-fighting) ---
  const roadW = WORLD_CONFIG.roadWidth;
  const swW = WORLD_CONFIG.sidewalkWidth;
  const roadMatNS = new THREE.MeshStandardMaterial({
    map: textures.asphaltNS,
    roughness: 0.56,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const roadMatEW = new THREE.MeshStandardMaterial({
    map: textures.asphaltEW,
    roughness: 0.56,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const interMat = new THREE.MeshStandardMaterial({
    map: textures.intersection,
    roughness: 0.56,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.85,
    metalness: 0.02,
  });

  // North-South Roads
  const segLenNS = 120 - roadW;
  for (const rx of WORLD_CONFIG.nsRoads) {
    // Continuous sidewalk apron
    const sw = new THREE.Mesh(new THREE.BoxGeometry(roadW + swW * 2, 0.12, islandD - 36), sidewalkMat);
    sw.position.set(rx, 0.04, 0);
    sw.receiveShadow = true;
    group.add(sw);

    // Asphalt segments between intersections
    const zStarts = [-312, -240 + roadW / 2, -120 + roadW / 2, 0 + roadW / 2, 120 + roadW / 2, 240 + roadW / 2];
    const zEnds = [-240 - roadW / 2, -120 - roadW / 2, 0 - roadW / 2, 120 - roadW / 2, 240 - roadW / 2, 312];
    zStarts.forEach((zs, i) => {
      const len = zEnds[i] - zs;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(roadW, len), roadMatNS);
      m.rotation.x = -Math.PI / 2;
      m.position.set(rx, 0.11, (zs + zEnds[i]) / 2);
      m.receiveShadow = true;
      group.add(m);
    });

    // Street lamps along avenue
    for (let lz = -270; lz <= 270; lz += 60) {
      if (Math.abs((lz + 240) % 120) < 18) continue;
      const lamp = createStreetLamp();
      lamp.group.position.set(rx - roadW / 2 - 1.8, 0.1, lz);
      group.add(lamp.group);
      lampMaterials.push(lamp.bulbMat);
    }
  }

  // East-West Roads
  for (const rz of WORLD_CONFIG.ewRoads) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(472, 0.12, roadW + swW * 2), sidewalkMat);
    sw.position.set(-60, 0.04, rz);
    sw.receiveShadow = true;
    group.add(sw);

    const xStarts = [-305, -240 + roadW / 2, -120 + roadW / 2, 0 + roadW / 2];
    const xEnds = [-240 - roadW / 2, -120 - roadW / 2, 0 - roadW / 2, 120 - roadW / 2];
    xStarts.forEach((xs, i) => {
      const len = xEnds[i] - xs;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, roadW), roadMatEW);
      m.rotation.x = -Math.PI / 2;
      m.position.set((xs + xEnds[i]) / 2, 0.11, rz);
      m.receiveShadow = true;
      group.add(m);
    });

    // Short beachfront apron east of Ocean Drive
    if (rz === 240) {
      const conn = new THREE.Mesh(new THREE.PlaneGeometry(72, roadW), roadMatEW);
      conn.rotation.x = -Math.PI / 2;
      conn.position.set(164, 0.11, 240);
      conn.receiveShadow = true;
      group.add(conn);
    }
  }

  // Intersections
  for (const rx of WORLD_CONFIG.nsRoads) {
    for (const rz of WORLD_CONFIG.ewRoads) {
      const inter = new THREE.Mesh(new THREE.PlaneGeometry(roadW, roadW), interMat);
      inter.rotation.x = -Math.PI / 2;
      inter.position.set(rx, 0.12, rz);
      inter.receiveShadow = true;
      group.add(inter);
    }
  }
  void segLenNS;

  // Ocean Drive scenic boardwalk promenade along east side
  const boardwalk = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.16, 560),
    new THREE.MeshStandardMaterial({ map: textures.woodDeck, roughness: 0.8 }),
  );
  boardwalk.position.set(143, 0.08, 0);
  boardwalk.receiveShadow = true;
  group.add(boardwalk);

  // --- 5. Vice Marina Pier (East into Atlantic Ocean) ---
  const pier = WORLD_CONFIG.pier;
  const pierLen = pier.endX - pier.startX;
  const pierDeck = new THREE.Mesh(
    new THREE.BoxGeometry(pierLen, 0.55, pier.halfWidth * 2),
    new THREE.MeshStandardMaterial({ map: textures.woodDeck, roughness: 0.78 }),
  );
  pierDeck.position.set((pier.startX + pier.endX) / 2, pier.deckY - 0.275, pier.centerZ);
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  group.add(pierDeck);

  // Pier support pilings
  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.92 });
  for (let px = pier.startX + 12; px <= pier.endX - 6; px += 22) {
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 3.6, 8), pilingMat);
      p.position.set(px, -0.8, pier.centerZ + side * (pier.halfWidth - 0.8));
      group.add(p);
    }
  }

  // Pier entry ramp slope so vehicles drive smoothly onto the pier
  const pierRamp = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.4, pier.halfWidth * 1.9),
    new THREE.MeshStandardMaterial({ map: textures.woodDeck, roughness: 0.8 }),
  );
  pierRamp.position.set(pier.startX - 5.5, 0.36, pier.centerZ);
  pierRamp.rotation.z = 0.055;
  group.add(pierRamp);

  // Pier bollards / soft glow lanterns
  for (let px = pier.startX + 20; px <= pier.endX - 10; px += 30) {
    for (const side of [-1, 1]) {
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
      });
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.3, 8), pilingMat);
      lantern.position.set(px, pier.deckY + 0.65, pier.centerZ + side * (pier.halfWidth - 0.7));
      const topGlow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), bulbMat);
      topGlow.position.set(px, pier.deckY + 1.45, pier.centerZ + side * (pier.halfWidth - 0.7));
      group.add(lantern, topGlow);
      lampMaterials.push(bulbMat);
    }
  }

  // Moored luxury yachts off the pier & beach
  const yachtSpecs = [
    { x: 255, z: 205, rot: 0.15, len: 18 },
    { x: 300, z: 278, rot: -0.22, len: 22 },
    { x: 268, z: -20, rot: 0.35, len: 20 },
    { x: 295, z: -135, rot: -0.45, len: 17 },
  ];
  for (const ys of yachtSpecs) {
    const y = createYacht(ys.len);
    y.position.set(ys.x, WORLD_CONFIG.waterY - 0.15, ys.z);
    y.rotation.y = ys.rot;
    group.add(y);
    yachts.push(y);
  }

  // --- 6. City Blocks: Art Deco Hotels, Downtown Glass Skyscrapers & Villas ---
  const glassMats = [
    new THREE.MeshPhysicalMaterial({
      map: textures.glassTowerA,
      roughness: 0.18,
      metalness: 0.65,
      clearcoat: 0.8,
      emissive: 0xfef08a,
      emissiveMap: textures.glassTowerA,
      emissiveIntensity: 0.22,
    }),
    new THREE.MeshPhysicalMaterial({
      map: textures.glassTowerB,
      roughness: 0.2,
      metalness: 0.6,
      clearcoat: 0.75,
      emissive: 0xfde68a,
      emissiveMap: textures.glassTowerB,
      emissiveIntensity: 0.2,
    }),
    new THREE.MeshPhysicalMaterial({
      map: textures.glassTowerC,
      roughness: 0.18,
      metalness: 0.68,
      clearcoat: 0.85,
      emissive: 0xfb923c,
      emissiveMap: textures.glassTowerC,
      emissiveIntensity: 0.24,
    }),
  ];
  const decoMats = [
    new THREE.MeshStandardMaterial({ map: textures.artDecoFacadeA, roughness: 0.55, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ map: textures.artDecoFacadeB, roughness: 0.55, metalness: 0.08 }),
    new THREE.MeshStandardMaterial({ map: textures.artDecoFacadeC, roughness: 0.55, metalness: 0.08 }),
  ];
  const neonPalette = [0xff4d8d, 0x06b6d4, 0xf59e0b, 0xa855f7, 0x22c55e];

  const addBuilding = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    style: 'glass' | 'deco' | 'villa',
  ) => {
    let mat: THREE.Material;
    if (style === 'glass') {
      mat = glassMats[Math.floor(rand() * glassMats.length)];
    } else if (style === 'deco') {
      mat = decoMats[Math.floor(rand() * decoMats.length)];
    } else {
      const villaColors = [0xfef3c7, 0xfde8e8, 0xe0f2fe, 0xf3f4f6];
      mat = new THREE.MeshStandardMaterial({
        color: villaColors[Math.floor(rand() * villaColors.length)],
        roughness: 0.72,
      });
    }

    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    base.position.set(cx, h / 2, cz);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Rooftop crown / stepped skyscraper top for skyline silhouette
    if (style === 'glass' && h > 34) {
      const crownH = 5 + rand() * 8;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, crownH, d * 0.68), mat);
      crown.position.set(cx, h + crownH / 2, cz);
      crown.castShadow = true;
      group.add(crown);

      // Rooftop neon trim halo
      const nColor = neonPalette[Math.floor(rand() * neonPalette.length)];
      const neonMat = new THREE.MeshStandardMaterial({
        color: nColor,
        emissive: nColor,
        emissiveIntensity: 1.9,
      });
      const halo = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.55, d + 0.5), neonMat);
      halo.position.set(cx, h - 0.8, cz);
      group.add(halo);
      neonMaterials.push(neonMat);

      if (rand() > 0.45) {
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.42, 16, 6),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.25 }),
        );
        spire.position.set(cx, h + crownH + 8, cz);
        group.add(spire);
      }
    } else if (style === 'deco') {
      const nColor = neonPalette[Math.floor(rand() * neonPalette.length)];
      const neonMat = new THREE.MeshStandardMaterial({
        color: nColor,
        emissive: nColor,
        emissiveIntensity: 2.2,
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.2, 0.6), neonMat);
      sign.position.set(cx + w / 2 + 0.35, h * 0.66, cz);
      group.add(sign);
      neonMaterials.push(neonMat);

      // Art Deco roof parapet
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.6, 1.1, d + 0.6),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
      );
      cap.position.set(cx, h + 0.55, cz);
      group.add(cap);

      // Ground awning facing Ocean Drive
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.3, d * 0.82),
        new THREE.MeshStandardMaterial({ color: nColor, roughness: 0.6 }),
      );
      awning.position.set(cx + w / 2 + 1.4, 4.2, cz);
      group.add(awning);
    } else if (style === 'villa') {
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.72, 4.2, 4),
        new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.85 }),
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.set(cx, h + 2.1, cz);
      group.add(roof);
    }

    colliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      height: h,
      kind: 'building',
    });
  };

  // Populate each block cell between roads
  const colXs = [-180, -60, 60];
  const rowZs = [-180, -60, 60, 180];

  for (const bx of colXs) {
    for (const bz of rowZs) {
      // Reserve central Downtown Vice Plaza
      if (bx === -60 && bz === 60) {
        // Landscaped plaza + fountain
        const plaza = new THREE.Mesh(
          new THREE.BoxGeometry(72, 0.14, 72),
          new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.8 }),
        );
        plaza.position.set(bx, 0.08, bz);
        plaza.receiveShadow = true;
        group.add(plaza);

        const fountainRim = new THREE.Mesh(
          new THREE.CylinderGeometry(8.5, 9.2, 0.9, 20),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
        );
        fountainRim.position.set(bx, 0.45, bz);
        group.add(fountainRim);

        const fountainWater = new THREE.Mesh(
          new THREE.CylinderGeometry(7.6, 7.6, 0.65, 20),
          new THREE.MeshPhysicalMaterial({ color: 0x06b6d4, roughness: 0.08, clearcoat: 1 }),
        );
        fountainWater.position.set(bx, 0.58, bz);
        group.add(fountainWater);

        colliders.push({
          minX: bx - 8.5,
          maxX: bx + 8.5,
          minZ: bz - 8.5,
          maxZ: bz + 8.5,
          height: 1.5,
          kind: 'prop',
        });
        continue;
      }

      // Reserve Pay'n'Spray repair pad near (-60, 120)
      if (bx === -60 && bz === 180) {
        // Garage canopy
        const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.5 });
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(22, 1.2, 16), canopyMat);
        canopy.position.set(-60, 6.2, 152);
        canopy.castShadow = true;
        group.add(canopy);
        const pillarGeo = new THREE.BoxGeometry(1.1, 6.2, 1.1);
        for (const px of [-69, -51]) {
          const p = new THREE.Mesh(pillarGeo, canopyMat);
          p.position.set(px, 3.1, 158);
          group.add(p);
        }
        continue;
      }

      // Ocean Drive Art Deco block (bx === 60)
      if (bx === 60) {
        addBuilding(bx - 14, bz - 22, 26, 26, 16 + rand() * 14, 'deco');
        addBuilding(bx + 18, bz - 18, 22, 28, 12 + rand() * 12, 'deco');
        addBuilding(bx - 12, bz + 20, 28, 24, 14 + rand() * 18, 'deco');
        addBuilding(bx + 18, bz + 20, 22, 26, 15 + rand() * 11, 'deco');
        continue;
      }

      // Downtown skyscrapers (bx === -60 or bx === -180)
      if (bx === -60 || (bx === -180 && bz >= -120 && bz <= 120)) {
        const tall = 36 + rand() * 44;
        addBuilding(bx - 18, bz - 18, 28, 28, tall, 'glass');
        addBuilding(bx + 18, bz - 18, 26, 26, 28 + rand() * 34, 'glass');
        addBuilding(bx - 16, bz + 18, 28, 26, 24 + rand() * 28, 'glass');
        addBuilding(bx + 18, bz + 18, 26, 28, 42 + rand() * 40, 'glass');
      } else {
        // Villas & mid-rise coastal condos
        addBuilding(bx - 18, bz - 18, 20, 18, 7 + rand() * 5, 'villa');
        addBuilding(bx + 18, bz - 16, 18, 20, 8 + rand() * 5, 'villa');
        addBuilding(bx - 16, bz + 18, 22, 18, 7 + rand() * 4, 'villa');
        addBuilding(bx + 18, bz + 18, 20, 18, 9 + rand() * 6, 'villa');
      }
    }
  }

  // Palms West waterfront villas & showroom lot (X around -290)
  for (const vz of [-200, -135, -70, 50, 120, 190]) {
    addBuilding(-288, vz, 24, 20, 8 + rand() * 5, 'villa');
  }

  // --- 7. Lush Palm Trees lining Ocean Drive, Beach, & Boulevards ---
  for (let pz = -290; pz <= 290; pz += 26) {
    // Ocean Drive beachfront palms
    const palmE = createPalmTree(10 + rand() * 5, textures, pz + 1.3);
    palmE.position.set(137 + rand() * 3, 0.08, pz);
    group.add(palmE);

    if (Math.abs((pz + 240) % 120) > 22) {
      const palmW = createPalmTree(9 + rand() * 4, textures, pz + 7.7);
      palmW.position.set(104, 0.08, pz + 8);
      group.add(palmW);
    }

    // Beach grove
    if (rand() > 0.35 && pz < 210) {
      const bp1 = createPalmTree(8 + rand() * 6, textures, pz + 14.2);
      bp1.position.set(162 + rand() * 14, -0.05, pz + rand() * 8);
      group.add(bp1);
    }
  }

  // Downtown Central Plaza palms
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = createPalmTree(9.5 + (i % 2) * 2.5, textures, i * 3.3);
    p.position.set(-60 + Math.cos(a) * 22, 0.1, 60 + Math.sin(a) * 22);
    group.add(p);
  }

  // --- 8. Beach Props: Lifeguard Towers & Colorful Umbrellas ---
  const towerColors = [0xef4444, 0x06b6d4, 0xfacc15];
  [-155, -25, 95].forEach((tz, idx) => {
    const tower = new THREE.Group();
    const legMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const hutMat = new THREE.MeshStandardMaterial({ color: towerColors[idx % towerColors.length], roughness: 0.55 });
    for (const lx of [-1.2, 1.2]) {
      for (const lz of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.0, 0.24), legMat);
        leg.position.set(lx, 1.5, lz);
        tower.add(leg);
      }
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 3.4), legMat);
    deck.position.y = 3.0;
    const hut = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.6), hutMat);
    hut.position.y = 4.2;
    hut.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.1, 4), legMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 5.85;
    tower.add(deck, hut, roof);
    tower.position.set(188, -0.35, tz);
    group.add(tower);
  });

  // Umbrellas
  const umbColors = [0xff4d8d, 0x0ea5e9, 0xf59e0b, 0x10b981, 0xf8fafc];
  for (let i = 0; i < 18; i++) {
    const ux = 166 + rand() * 24;
    const uz = -240 + i * 26 + rand() * 6;
    if (Math.abs(uz - 240) < 25) continue;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }),
    );
    pole.position.set(ux, 0.9, uz);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(2.1, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: umbColors[i % umbColors.length], roughness: 0.75 }),
    );
    canopy.position.set(ux, 2.2, uz);
    canopy.castShadow = true;
    group.add(pole, canopy);
  }

  // --- 9. Stunt Jump Ramps ---
  const rampMat = new THREE.MeshStandardMaterial({
    map: textures.rampHazard,
    roughness: 0.55,
    metalness: 0.25,
  });
  const rampSideMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });

  for (const r of RAMP_DEFS) {
    // Triangular wedge geometry facing +Z ascent in local coords
    const hw = r.width / 2;
    const hl = r.length / 2;
    const h = r.height;
    const shape = new THREE.Shape();
    shape.moveTo(-hl, 0);
    shape.lineTo(hl, 0);
    shape.lineTo(hl, h);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
    // Align width along X and ascent along +Z
    extrudeGeo.translate(0, 0, -hw);
    extrudeGeo.rotateY(-Math.PI / 2);

    const mesh = new THREE.Mesh(extrudeGeo, [rampSideMat, rampMat]);
    mesh.position.set(r.x, 0.05, r.z);
    mesh.rotation.y = r.angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Bright yellow top edge marker
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
    });
    const edge = new THREE.Mesh(new THREE.BoxGeometry(r.width + 0.2, 0.22, 0.35), edgeMat);
    const localZ = hl - 0.1;
    edge.position.set(
      r.x + Math.sin(r.angle) * localZ,
      h + 0.08,
      r.z + Math.cos(r.angle) * localZ,
    );
    edge.rotation.y = r.angle;
    group.add(edge);
  }

  // --- 10. Pay'n'Spray Repair Beacon ---
  const repairPos = new THREE.Vector3(-60, 0.12, 152);
  const repairRing = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 5.2, 32),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  repairRing.rotation.x = -Math.PI / 2;
  repairRing.position.set(repairPos.x, 0.24, repairPos.z);
  group.add(repairRing);

  // --- 11. Parked Enterable Vehicles across the Open Map ---
  const parkedSpawns: WorldParkedSpawn[] = [
    // Ocean Drive hero lineup
    { kind: 'coupe', x: 132, z: -18, heading: Math.PI, color: 0x06b6d4 },
    { kind: 'suv', x: 108, z: 75, heading: 0, color: 0x1e293b },
    // Downtown Plaza
    { kind: 'supercar', x: -34, z: 22, heading: -Math.PI / 2, color: 0xf43f5e },
    { kind: 'police', x: 18, z: 48, heading: Math.PI, color: 0x0f172a },
    // Marina Pier
    { kind: 'coupe', x: 215, z: 233, heading: Math.PI / 2, color: 0xa855f7 },
    { kind: 'supercar', x: 245, z: 247, heading: Math.PI / 2, color: 0xfacc15 },
    // Palms West Showroom
    { kind: 'supercar', x: -252, z: -42, heading: Math.PI / 2, color: 0x10b981 },
    { kind: 'coupe', x: -252, z: -26, heading: Math.PI / 2, color: 0xfb7185 },
    { kind: 'suv', x: -252, z: -10, heading: Math.PI / 2, color: 0xf8fafc },
  ];

  // Pedestrian boardwalk paths
  const pedPaths = [
    { x: 141, zMin: -210, zMax: 210, dir: 1 as const },
    { x: 145, zMin: -210, zMax: 210, dir: -1 as const },
    { x: 107, zMin: -180, zMax: 180, dir: 1 as const },
    { x: -13, zMin: -180, zMax: 180, dir: -1 as const },
  ];

  const getRampAt = (x: number, z: number): { y: number; ramp: RampDef; onSlope: boolean } | null => {
    for (const r of RAMP_DEFS) {
      const dx = x - r.x;
      const dz = z - r.z;
      const cos = Math.cos(r.angle);
      const sin = Math.sin(r.angle);
      const localX = dx * cos - dz * sin;
      const localZ = dx * sin + dz * cos;
      if (Math.abs(localX) <= r.width / 2 + 0.6 && Math.abs(localZ) <= r.length / 2) {
        const t = (localZ + r.length / 2) / r.length; // 0 bottom -> 1 launch lip
        return {
          y: Math.max(0.1, t * r.height + 0.05),
          ramp: r,
          onSlope: t > 0.15,
        };
      }
    }
    return null;
  };

  const groundHeightAt = (x: number, z: number): number => {
    const rampHit = getRampAt(x, z);
    if (rampHit) return rampHit.y;

    // Pier deck
    if (x >= pier.startX - 10 && x <= pier.endX && Math.abs(z - pier.centerZ) <= pier.halfWidth + 0.8) {
      if (x < pier.startX + 2) {
        const t = THREE.MathUtils.clamp((x - (pier.startX - 10)) / 12, 0, 1);
        return THREE.MathUtils.lerp(0.1, pier.deckY, t);
      }
      return pier.deckY;
    }

    // Beach slope
    if (x > 148 && x <= 235 && Math.abs(z) <= WORLD_CONFIG.islandMaxZ) {
      const t = THREE.MathUtils.clamp((x - 148) / 86, 0, 1);
      return 0.02 - Math.pow(t, 1.55) * 1.45;
    }

    // Deep water outside island
    if (
      x < WORLD_CONFIG.islandMinX ||
      x > 218 ||
      z < WORLD_CONFIG.islandMinZ ||
      z > WORLD_CONFIG.islandMaxZ
    ) {
      return WORLD_CONFIG.waterY - 0.8;
    }

    return 0.11;
  };

  return {
    group,
    colliders,
    oceanMesh,
    oceanGeo,
    oceanBaseY,
    lampMaterials,
    neonMaterials,
    yachts,
    repairPos,
    repairRing,
    parkedSpawns,
    pedPaths,
    groundHeightAt,
    getRampAt,
    dispose() {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    },
  };
}
