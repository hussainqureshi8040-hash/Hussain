import * as THREE from 'three';
import { ProceduralTextures } from './textures';
import { VEHICLE_SPECS, VehicleKind } from './types';

export interface VehicleModel {
  group: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  brakeMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  nitroFlames: THREE.Mesh[];
  policeLightRed?: THREE.MeshStandardMaterial;
  policeLightBlue?: THREE.MeshStandardMaterial;
  bodyMat: THREE.MeshPhysicalMaterial;
}

export interface CharacterModel {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  body: THREE.Group;
}

export function createVehicleModel(
  kind: VehicleKind,
  textures: ProceduralTextures,
  colorOverride?: number,
): VehicleModel {
  const spec = VEHICLE_SPECS[kind];
  const group = new THREE.Group();

  const bodyColor = colorOverride ?? spec.color;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    metalness: kind === 'supercar' || kind === 'coupe' ? 0.65 : 0.42,
    roughness: kind === 'supercar' ? 0.22 : 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    metalness: 0.35,
    roughness: 0.48,
  });

  const darkCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.25,
    roughness: 0.65,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    metalness: 0.1,
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.86,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.14,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x14161a,
    roughness: 0.92,
    metalness: 0.05,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xffe4b5,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 1.2,
    roughness: 0.18,
  });

  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const wheelR = kind === 'suv' ? 0.44 : 0.36;
  const chassisY = wheelR + 0.14;

  // Contact shadow grounding plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 1.48, L * 1.28),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  group.add(shadowPlane);

  // Lower splitter / skirt
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.18, L * 0.98), darkCarbonMat);
  skirt.position.set(0, chassisY, 0);
  skirt.castShadow = true;
  group.add(skirt);

  // Main sculpted chassis
  const hullH = kind === 'suv' ? 0.68 : kind === 'supercar' ? 0.44 : 0.52;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(W, hullH, L), bodyMat);
  hull.position.set(0, chassisY + 0.09 + hullH / 2, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  group.add(hull);

  // Tapered sculpted front hood
  const hoodLen = kind === 'supercar' ? L * 0.36 : L * 0.3;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, hullH * 0.58, hoodLen), bodyMat);
  hood.position.set(0, chassisY + hullH * 0.85, -L / 2 + hoodLen / 2 + 0.12);
  hood.rotation.x = kind === 'supercar' ? 0.08 : 0.04;
  hood.castShadow = true;
  group.add(hood);

  // Cabin greenhouse
  const cabLen = kind === 'suv' ? L * 0.62 : kind === 'supercar' ? L * 0.44 : L * 0.5;
  const cabH = kind === 'suv' ? 0.62 : kind === 'supercar' ? 0.42 : 0.48;
  const cabZ = kind === 'supercar' ? 0.18 : 0.26;
  const cabinBase = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, cabH, cabLen), glassMat);
  cabinBase.position.set(0, chassisY + hullH + cabH / 2 + 0.04, cabZ);
  cabinBase.castShadow = true;
  group.add(cabinBase);

  // Painted roof cap
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.8, 0.09, cabLen * 0.86),
    kind === 'police' ? trimMat : bodyMat,
  );
  roof.position.set(0, chassisY + hullH + cabH + 0.04, cabZ + 0.04);
  roof.castShadow = true;
  group.add(roof);

  // Side accent stripe / white doors for police
  if (kind === 'police') {
    const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(W + 0.03, hullH * 0.88, L * 0.46), trimMat);
    doorStripe.position.set(0, chassisY + 0.1 + hullH / 2, 0.08);
    group.add(doorStripe);
  } else if (kind === 'taxi') {
    const roofSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.18, 0.28),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 1.4,
      }),
    );
    roofSign.position.set(0, chassisY + hullH + cabH + 0.16, cabZ);
    group.add(roofSign);
  }

  // Front grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.2, 0.08), darkCarbonMat);
  grille.position.set(0, chassisY + 0.24, -L / 2 - 0.01);
  group.add(grille);

  // Headlights (front = -Z)
  const hlGeo = new THREE.BoxGeometry(0.42, 0.12, 0.08);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(-W * 0.34, chassisY + 0.34, -L / 2 - 0.01);
  const hlR = hlL.clone();
  hlR.position.x = W * 0.34;
  group.add(hlL, hlR);

  // Tail / brake light bar (rear = +Z)
  const tlGeo =
    kind === 'supercar'
      ? new THREE.BoxGeometry(W * 0.86, 0.09, 0.08)
      : new THREE.BoxGeometry(0.48, 0.14, 0.08);
  if (kind === 'supercar') {
    const tl = new THREE.Mesh(tlGeo, brakeMat);
    tl.position.set(0, chassisY + hullH * 0.78, L / 2 + 0.01);
    group.add(tl);
  } else {
    const tlL = new THREE.Mesh(tlGeo, brakeMat);
    tlL.position.set(-W * 0.31, chassisY + hullH * 0.72, L / 2 + 0.01);
    const tlR = tlL.clone();
    tlR.position.x = W * 0.31;
    group.add(tlL, tlR);
  }

  // Rear diffuser + dual chrome exhaust pipes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, 0.18, 0.14), darkCarbonMat);
  diffuser.position.set(0, chassisY + 0.12, L / 2 + 0.01);
  group.add(diffuser);

  const exGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10);
  exGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(exGeo, chromeMat);
  exL.position.set(-0.46, chassisY + 0.14, L / 2 + 0.06);
  const exR = exL.clone();
  exR.position.x = 0.46;
  group.add(exL, exR);

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.24, 0.11, 0.14);
  const mL = new THREE.Mesh(mirrorGeo, bodyMat);
  mL.position.set(-W * 0.52, chassisY + hullH + 0.08, -cabLen * 0.2);
  const mR = mL.clone();
  mR.position.x = W * 0.52;
  group.add(mL, mR);

  // Supercar rear GT wing spoiler
  if (kind === 'supercar' || kind === 'coupe') {
    const wingY = chassisY + hullH + (kind === 'supercar' ? 0.32 : 0.16);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.06, 0.32), darkCarbonMat);
    wing.position.set(0, wingY, L / 2 - 0.16);
    wing.castShadow = true;
    const pylonGeo = new THREE.BoxGeometry(0.06, 0.26, 0.22);
    const pL = new THREE.Mesh(pylonGeo, darkCarbonMat);
    pL.position.set(-W * 0.3, wingY - 0.14, L / 2 - 0.18);
    const pR = pL.clone();
    pR.position.x = W * 0.3;
    group.add(wing, pL, pR);
  }

  // Nitro flames (hidden until active)
  const flameGeo = new THREE.ConeGeometry(0.09, 0.85, 8);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  const fL = new THREE.Mesh(flameGeo, flameMat);
  fL.position.set(-0.46, chassisY + 0.14, L / 2 + 0.52);
  fL.visible = false;
  const fR = fL.clone();
  fR.position.x = 0.46;
  group.add(fL, fR);

  // Police flashing lightbar
  let policeLightRed: THREE.MeshStandardMaterial | undefined;
  let policeLightBlue: THREE.MeshStandardMaterial | undefined;
  if (kind === 'police') {
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.28), darkCarbonMat);
    barBase.position.set(0, chassisY + hullH + cabH + 0.12, cabZ);
    group.add(barBase);

    policeLightRed = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 3.0,
    });
    policeLightBlue = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 3.0,
    });
    const lr = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.24), policeLightRed);
    lr.position.set(-0.3, chassisY + hullH + cabH + 0.16, cabZ);
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.24), policeLightBlue);
    lb.position.set(0.3, chassisY + hullH + cabH + 0.16, cabZ);
    group.add(lr, lb);

    // Front bullbar
    const bull = new THREE.Mesh(new THREE.BoxGeometry(W * 0.54, 0.34, 0.12), chromeMat);
    bull.position.set(0, chassisY + 0.3, -L / 2 - 0.1);
    group.add(bull);
  }

  // Wheels + chrome alloy rims
  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelCoords: [number, number, boolean][] = [
    [-W / 2 - 0.02, -L * 0.31, true],
    [W / 2 + 0.02, -L * 0.31, true],
    [-W / 2 - 0.02, L * 0.3, false],
    [W / 2 + 0.02, L * 0.3, false],
  ];

  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.28, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.64, wheelR * 0.64, 0.3, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.32, wheelR * 1.15, 0.06);

  wheelCoords.forEach(([wx, wz, isFront]) => {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelR, wz);

    const wheelSpin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    const spokeA = new THREE.Mesh(spokeGeo, darkCarbonMat);
    const spokeB = new THREE.Mesh(spokeGeo, darkCarbonMat);
    spokeB.rotation.x = Math.PI / 2;
    wheelSpin.add(tire, rim, spokeA, spokeB);

    pivot.add(wheelSpin);
    group.add(pivot);
    wheels.push(wheelSpin);
    if (isFront) frontWheelPivots.push(pivot);
  });

  // Unused H silences warning and gives slight roof antenna on SUV/police
  if (H > 1.48 && kind !== 'taxi') {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.38, 6), chromeMat);
    antenna.position.set(0.32, chassisY + hullH + cabH + 0.22, cabZ + cabLen * 0.3);
    group.add(antenna);
  }

  return {
    group,
    wheels,
    frontWheelPivots,
    brakeMat,
    headlightMat,
    nitroFlames: [fL, fR],
    policeLightRed,
    policeLightBlue,
    bodyMat,
  };
}

export function createCharacterModel(
  shirtColor: number,
  pantsColor: number,
  skinColor = 0xd69e72,
  textures?: ProceduralTextures,
): CharacterModel {
  const group = new THREE.Group();

  if (textures) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    group.add(shadow);
  }

  const body = new THREE.Group();
  group.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1612, roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.8 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), shirtMat);
  torso.position.y = 1.16;
  torso.castShadow = true;
  body.add(torso);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), skinMat);
  head.position.y = 1.63;
  head.castShadow = true;
  body.add(head);

  // Hair cap
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.31), hairMat);
  hair.position.set(0, 1.76, 0.01);
  body.add(hair);

  // Sunglasses facing forward (-Z)
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.06), shadeMat);
  glasses.position.set(0, 1.65, -0.14);
  body.add(glasses);

  // Arms
  const makeArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.38, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.28, 0.16), shirtMat);
    sleeve.position.y = -0.12;
    sleeve.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.13), skinMat);
    arm.position.y = -0.36;
    pivot.add(sleeve, arm);
    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.32);
  const rightArm = makeArm(0.32);

  // Legs
  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.88, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.72, 0.18), pantsMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.28), shoeMat);
    shoe.position.set(0, -0.78, -0.04);
    pivot.add(leg, shoe);
    body.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);

  return { group, leftArm, rightArm, leftLeg, rightLeg, body };
}

export function createPalmTree(height: number, textures: ProceduralTextures, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const bend = Math.sin(seed * 3.1) * 1.15;
  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.palmBark,
    roughness: 0.92,
    metalness: 0.0,
  });

  // Curved multi-segment trunk via TubeGeometry
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bend * 0.55, height * 0.5, Math.cos(seed * 2.2) * 0.6),
    new THREE.Vector3(bend, height, Math.cos(seed * 2.2) * 0.95),
  );
  const trunkGeo = new THREE.TubeGeometry(curve, 7, 0.26, 7, false);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const top = curve.getPoint(1);
  const frondColor = seed % 2 > 1 ? 0x2f8545 : 0x3f9b4d;
  const frondMat = new THREE.MeshStandardMaterial({
    color: frondColor,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  // Layered arching palm fronds
  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const yaw = (i / frondCount) * Math.PI * 2 + seed * 0.7;
    const pivot = new THREE.Group();
    pivot.position.copy(top);
    pivot.rotation.y = yaw;

    const len = 3.6 + (i % 3) * 0.65;
    const frondGeo = new THREE.PlaneGeometry(len, 0.95, 5, 1);
    const pos = frondGeo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k) + len * 0.5;
      const t = px / len;
      pos.setX(k, px);
      pos.setY(k, pos.getY(k) * (1 - t * 0.72));
      // Drooping arc
      pos.setZ(k, Math.sin(t * Math.PI * 0.85) * 1.15 - t * t * 1.8);
    }
    frondGeo.computeVertexNormals();
    const blade = new THREE.Mesh(frondGeo, frondMat);
    blade.rotation.x = -Math.PI / 2 + (i % 2 === 0 ? -0.18 : 0.14);
    blade.castShadow = true;
    pivot.add(blade);
    g.add(pivot);
  }

  // Coconuts cluster
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const nutGeo = new THREE.SphereGeometry(0.18, 7, 6);
  for (let c = 0; c < 3; c++) {
    const nut = new THREE.Mesh(nutGeo, nutMat);
    const a = (c / 3) * Math.PI * 2;
    nut.position.set(top.x + Math.cos(a) * 0.34, top.y - 0.25, top.z + Math.sin(a) * 0.34);
    g.add(nut);
  }

  return g;
}

export function createYacht(length = 16): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.15,
    clearcoat: 0.9,
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb07c4f, roughness: 0.75 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.3,
    clearcoat: 1.0,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.8, length * 0.76), hullMat);
  hull.position.set(0, 0.7, 0.8);
  hull.castShadow = true;
  g.add(hull);

  // Tapered bow
  const bow = new THREE.Mesh(new THREE.ConeGeometry(3.1, length * 0.32, 4), hullMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.scale.set(1, 1, 0.42);
  bow.position.set(0, 0.72, -length * 0.46);
  g.add(bow);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, length * 0.7), woodMat);
  deck.position.set(0, 1.62, 0.8);
  g.add(deck);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.28, length * 0.72), stripeMat);
  stripe.position.set(0, 0.95, 0.8);
  g.add(stripe);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, length * 0.38), hullMat);
  cabin.position.set(0, 2.28, 1.1);
  g.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.58, 0.6), glassMat);
  windshield.position.set(0, 2.48, -length * 0.1);
  windshield.rotation.x = -0.35;
  g.add(windshield);

  return g;
}

export function createStreetLamp(): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.38 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 7.2, 8), poleMat);
  pole.position.y = 3.6;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), poleMat);
  arm.position.set(0.75, 7.1, 0);
  group.add(arm);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.6,
    roughness: 0.1,
  });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.28), bulbMat);
  bulb.position.set(1.4, 7.0, 0);
  group.add(bulb);

  return { group, bulbMat };
}
