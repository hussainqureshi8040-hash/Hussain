import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import {
  CharacterModel,
  VehicleModel,
  createCharacterModel,
  createVehicleModel,
} from './models';
import { ProceduralTextures, createProceduralTextures } from './textures';
import {
  CameraMode,
  GameHudSnapshot,
  LANDMARKS,
  MinimapEntity,
  RADIO_TRACKS,
  RAMP_DEFS,
  SavedStats,
  TimeOfDay,
  TouchInputState,
  VEHICLE_SPECS,
  VehicleKind,
  WORLD_CONFIG,
  getDistrictAt,
} from './types';
import { WorldData, buildViceWorld } from './world';

const STORAGE_KEY = 'vice_horizon_stats_v1';

interface VehicleEntity {
  id: number;
  kind: VehicleKind;
  name: string;
  model: VehicleModel;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number; // 0 = -Z (North)
  steerAngle: number;
  wheelSpin: number;
  health: number;
  role: 'player' | 'parked' | 'traffic' | 'police';
  colorHex: string;
  // AI lane navigation
  laneAxis?: 'ns' | 'ew';
  laneCoord?: number;
  laneDir?: 1 | -1;
  aiSpeed?: number;
  // Vertical pitch/roll polish
  pitch: number;
  roll: number;
}

interface PedestrianEntity {
  model: CharacterModel;
  x: number;
  z: number;
  zMin: number;
  zMax: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
}

interface SmokeParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

// Reusable scratch math (zero GC in loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();

const CHECKPOINT_ROUTE: Array<{ x: number; z: number; name: string }> = [
  { x: 120, z: -85, name: 'Ocean Drive North' },
  { x: 120, z: -240, name: 'North Causeway Entry' },
  { x: 0, z: -240, name: 'Causeway Sprint' },
  { x: -120, z: -120, name: 'Skyline District' },
  { x: -120, z: 0, name: 'Sunset & Downtown' },
  { x: 0, z: 120, name: 'Art Deco Crossing' },
  { x: 120, z: 165, name: 'South Ocean Blvd' },
  { x: 260, z: 240, name: 'Marina Pier Finish' },
  { x: 185, z: 40, name: 'Coral Beach Dash' },
  { x: 0, z: 0, name: 'Vice Central Hub' },
];

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function loadStats(): SavedStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedStats>;
      return {
        bestCash: parsed.bestCash ?? 0,
        totalJumps: parsed.totalJumps ?? 0,
        bestJumpMeters: parsed.bestJumpMeters ?? 0,
        bestDrift: parsed.bestDrift ?? 0,
        checkpointsCleared: parsed.checkpointsCleared ?? 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { bestCash: 0, totalJumps: 0, bestJumpMeters: 0, bestDrift: 0, checkpointsCleared: 0 };
}

function saveStats(stats: SavedStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

export class ViceHorizonEngine {
  private container: HTMLElement;
  private onHud: (snapshot: GameHudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private world: WorldData;
  private audio = new GameAudio();

  // Sky & lighting
  private skyMesh: THREE.Mesh;
  private skyUniforms: {
    uTop: { value: THREE.Color };
    uMid: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
  };
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  // Entities
  private vehicles: VehicleEntity[] = [];
  private nextVehicleId = 1;
  private activeVehicle: VehicleEntity | null = null;
  private playerChar: CharacterModel;
  private peds: PedestrianEntity[] = [];

  // On-foot player state
  private footX = 120;
  private footY = 0.12;
  private footZ = 36;
  private footVy = 0;
  private footHeading = 0;
  private footWalkPhase = 0;
  private inVehicle = true;

  // Mission checkpoint beacon
  private checkpointIndex = 0;
  private checkpointMesh: THREE.Group;
  private customWaypoint: { x: number; z: number; name: string } | null = null;

  // Particles (tire smoke + sparks)
  private particles: SmokeParticle[] = [];
  private smokeGeo = new THREE.SphereGeometry(0.48, 6, 6);
  private smokeMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  private sparkMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  private splashMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });

  // Game progression & feedback
  private started = false;
  private cash = 2500;
  private nitro = 100;
  private wantedStars = 0;
  private wantedHeat = 0; // seconds until cool down
  private wantedGraceTimer = 0;
  private driftScore = 0;
  private driftTimer = 0;
  private airTime = 0;
  private airStartX = 0;
  private airStartZ = 0;
  private stats: SavedStats = loadStats();
  private toast: { id: number; title: string; subtitle?: string; accent?: string } | null = null;
  private toastSeq = 1;
  private toastUntil = 0;

  // Camera state
  private timeOfDay: TimeOfDay = 'sunset';
  private cameraMode: CameraMode = 'chase';
  private camYawOffset = 0;
  private camPitchOffset = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private currentCamPos = new THREE.Vector3(120, 9, 58);
  private currentLookAt = new THREE.Vector3(120, 1.5, 25);

  // Inputs
  private keys = new Set<string>();
  private touch: TouchInputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
    nitro: false,
  };

  // Loop
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;
  private hudAccum = 0;
  private waveAccum = 0;

  constructor(container: HTMLElement, onHud: (snapshot: GameHudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xe89a78, 0.00145);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.25,
      1900,
    );

    // Studio Environment Reflection for crisp clearcoat cars & glass skyscrapers
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Procedural Sky Gradient Dome with glowing Sun Disk
    this.skyUniforms = {
      uTop: { value: new THREE.Color(0x1f3668) },
      uMid: { value: new THREE.Color(0xc25478) },
      uHorizon: { value: new THREE.Color(0xffb070) },
      uSunDir: { value: new THREE.Vector3(-0.72, 0.2, -0.66).normalize() },
      uSunColor: { value: new THREE.Color(0xffdd94) },
    };
    const skyGeo = new THREE.SphereGeometry(1400, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uTop, smoothstep(0.24, 0.85, h));
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 14.0) * 0.48;
          col += vec3(1.0, 0.96, 0.88) * smoothstep(0.9965, 0.9992, sunAmt) * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyMesh);

    // Lighting rig (warm directional sun + cool hemisphere sky/ground fill)
    this.hemiLight = new THREE.HemisphereLight(0xffcfad, 0x2e415e, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffc98a, 2.2);
    this.sunLight.position.set(-140, 82, -110);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const sd = 110;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Textures & World
    this.textures = createProceduralTextures(this.renderer);
    this.world = buildViceWorld(this.textures);
    this.scene.add(this.world.group);

    // Player Character (hidden while driving)
    this.playerChar = createCharacterModel(0xff4d8d, 0x1e293b, 0xd69e72, this.textures);
    this.playerChar.group.visible = false;
    this.scene.add(this.playerChar.group);

    // Mission Checkpoint Ring + Light Beam
    this.checkpointMesh = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.28, 12, 32),
      new THREE.MeshBasicMaterial({ color: 0x06b6d4 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.85;
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.2, 26, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    pillar.position.y = 13;
    this.checkpointMesh.add(ring, pillar);
    this.updateCheckpointVisual();
    this.scene.add(this.checkpointMesh);

    // Spawn Hero Supercar + Parked Cars + Traffic + Police + Pedestrians
    this.spawnVehiclesAndPeds();

    // Apply initial sunset atmosphere
    this.setTimeOfDay('sunset');

    // Bind listeners
    this.bindEvents();

    // Pre-compile shaders on hardware GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Kick off render loop
    this.pushHudSnapshot();
    this.scheduleNext();
  }

  private spawnVehiclesAndPeds(): void {
    // Player hero Apex GT on Ocean Drive facing North toward Art Deco strip & sunset skyline
    const hero = this.spawnVehicle('supercar', 120, 36, 0, 'player');
    this.activeVehicle = hero;
    this.inVehicle = true;

    // World parked cars
    for (const p of this.world.parkedSpawns) {
      this.spawnVehicle(p.kind, p.x, p.z, p.heading, 'parked', p.color);
    }

    // Civilian AI Traffic along NS & EW boulevards
    const trafficKinds: VehicleKind[] = ['sedan', 'taxi', 'coupe', 'suv', 'sedan', 'taxi'];
    const trafficColors = [0xe11d48, 0xfacc15, 0x0ea5e9, 0x10b981, 0xf8fafc, 0xf97316, 0x8b5cf6];
    let tIdx = 0;

    for (const rx of WORLD_CONFIG.nsRoads) {
      for (const dir of [1, -1] as const) {
        const kind = trafficKinds[tIdx % trafficKinds.length];
        const laneX = rx + (dir === -1 ? 4.8 : -4.8);
        const startZ = -180 + ((tIdx * 97) % 360);
        const heading = dir === -1 ? 0 : Math.PI;
        const v = this.spawnVehicle(
          kind,
          laneX,
          startZ,
          heading,
          'traffic',
          kind === 'taxi' ? 0xfacc15 : trafficColors[tIdx % trafficColors.length],
        );
        v.laneAxis = 'ns';
        v.laneCoord = laneX;
        v.laneDir = dir;
        v.aiSpeed = 14 + (tIdx % 4) * 2.5;
        tIdx++;
      }
    }

    for (const rz of [-120, 0, 120, -240, 240]) {
      const dir: 1 | -1 = rz % 240 === 0 ? 1 : -1;
      const laneZ = rz + (dir === 1 ? 4.8 : -4.8);
      const startX = -180 + ((tIdx * 83) % 280);
      const heading = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      const kind = trafficKinds[tIdx % trafficKinds.length];
      const v = this.spawnVehicle(
        kind,
        startX,
        laneZ,
        heading,
        'traffic',
        kind === 'taxi' ? 0xfacc15 : trafficColors[tIdx % trafficColors.length],
      );
      v.laneAxis = 'ew';
      v.laneCoord = laneZ;
      v.laneDir = dir;
      v.aiSpeed = 15 + (tIdx % 3) * 2.2;
      tIdx++;
    }

    // 2 roaming Police Interceptors
    const p1 = this.spawnVehicle('police', 0, -140, Math.PI, 'police');
    p1.laneAxis = 'ns';
    p1.laneCoord = -4.8;
    p1.laneDir = 1;
    p1.aiSpeed = 18;

    const p2 = this.spawnVehicle('police', -120, 150, 0, 'police');
    p2.laneAxis = 'ns';
    p2.laneCoord = -115.2;
    p2.laneDir = -1;
    p2.aiSpeed = 18;

    // Pedestrians strolling along Ocean Drive boardwalk & sidewalks
    const shirtPalette = [0xff4d8d, 0x06b6d4, 0xfacc15, 0xf8fafc, 0x22c55e, 0xfb923c];
    const pantsPalette = [0x1e293b, 0x334155, 0xd6d3d1, 0x0369a1];
    this.world.pedPaths.forEach((path, pIdx) => {
      for (let i = 0; i < 4; i++) {
        const model = createCharacterModel(
          shirtPalette[(pIdx + i) % shirtPalette.length],
          pantsPalette[(pIdx * 2 + i) % pantsPalette.length],
          i % 2 === 0 ? 0xe0b08a : 0xb57c56,
        );
        const z = path.zMin + i * 95;
        model.group.position.set(path.x, 0.14, z);
        this.scene.add(model.group);
        this.peds.push({
          model,
          x: path.x,
          z,
          zMin: path.zMin,
          zMax: path.zMax,
          dir: i % 2 === 0 ? path.dir : (path.dir === 1 ? -1 : 1),
          speed: 1.8 + (i % 3) * 0.45,
          phase: i * 1.4,
        });
      }
    });
  }

  private spawnVehicle(
    kind: VehicleKind,
    x: number,
    z: number,
    heading: number,
    role: VehicleEntity['role'],
    colorOverride?: number,
  ): VehicleEntity {
    const spec = VEHICLE_SPECS[kind];
    const model = createVehicleModel(kind, this.textures, colorOverride);
    const y = this.world.groundHeightAt(x, z);
    model.group.position.set(x, y, z);
    model.group.rotation.y = heading;
    this.scene.add(model.group);

    const colorHex = '#' + new THREE.Color(colorOverride ?? spec.color).getHexString();
    const entity: VehicleEntity = {
      id: this.nextVehicleId++,
      kind,
      name: spec.name,
      model,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      heading,
      steerAngle: 0,
      wheelSpin: 0,
      health: 100,
      role,
      colorHex,
      pitch: 0,
      roll: 0,
    };
    this.vehicles.push(entity);
    return entity;
  }

  // --- Public Controls called by React UI ---

  public startGame(): void {
    this.audio.unlock();
    this.started = true;
    this.showToast('Welcome to Vice Horizon', 'Drive checkpoints, launch ramps & explore the open map', '#ff5a28');
    this.pushHudSnapshot();
  }

  public setTimeOfDay(preset: TimeOfDay): void {
    this.timeOfDay = preset;
    const isNight = preset === 'night';
    const isDay = preset === 'day';
    const isDawn = preset === 'dawn';

    if (preset === 'sunset') {
      this.skyUniforms.uTop.value.set(0x1f3668);
      this.skyUniforms.uMid.value.set(0xc95a7e);
      this.skyUniforms.uHorizon.value.set(0xffb574);
      this.skyUniforms.uSunDir.value.set(-0.68, 0.19, -0.7).normalize();
      this.skyUniforms.uSunColor.value.set(0xffdc9a);
      this.sunLight.color.set(0xffc98f);
      this.sunLight.intensity = 2.3;
      this.sunLight.position.set(-140, 72, -135);
      this.hemiLight.color.set(0xffd2b8);
      this.hemiLight.groundColor.set(0x31405d);
      this.hemiLight.intensity = 0.85;
      this.fog.color.set(0xea9d7f);
      this.fog.density = 0.0014;
      this.renderer.toneMappingExposure = 1.08;
    } else if (isDay) {
      this.skyUniforms.uTop.value.set(0x0284c7);
      this.skyUniforms.uMid.value.set(0x38bdf8);
      this.skyUniforms.uHorizon.value.set(0xbae6fd);
      this.skyUniforms.uSunDir.value.set(0.42, 0.72, -0.55).normalize();
      this.skyUniforms.uSunColor.value.set(0xffffff);
      this.sunLight.color.set(0xfffbeb);
      this.sunLight.intensity = 2.4;
      this.sunLight.position.set(110, 180, -100);
      this.hemiLight.color.set(0xe0f2fe);
      this.hemiLight.groundColor.set(0x475569);
      this.hemiLight.intensity = 0.95;
      this.fog.color.set(0xbae6fd);
      this.fog.density = 0.001;
      this.renderer.toneMappingExposure = 1.0;
    } else if (isDawn) {
      this.skyUniforms.uTop.value.set(0x312e81);
      this.skyUniforms.uMid.value.set(0x9d7bd8);
      this.skyUniforms.uHorizon.value.set(0xfde6c4);
      this.skyUniforms.uSunDir.value.set(0.75, 0.16, 0.25).normalize();
      this.skyUniforms.uSunColor.value.set(0xfef08a);
      this.sunLight.color.set(0xffe4c4);
      this.sunLight.intensity = 1.9;
      this.sunLight.position.set(160, 58, 55);
      this.hemiLight.color.set(0xe9d5ff);
      this.hemiLight.groundColor.set(0x1e293b);
      this.hemiLight.intensity = 0.85;
      this.fog.color.set(0xdcc2d8);
      this.fog.density = 0.00145;
      this.renderer.toneMappingExposure = 1.06;
    } else {
      // Night
      this.skyUniforms.uTop.value.set(0x030712);
      this.skyUniforms.uMid.value.set(0x0f172a);
      this.skyUniforms.uHorizon.value.set(0x1e293b);
      this.skyUniforms.uSunDir.value.set(-0.5, 0.45, -0.7).normalize();
      this.skyUniforms.uSunColor.value.set(0x93c5fd);
      this.sunLight.color.set(0x93c5fd);
      this.sunLight.intensity = 0.85;
      this.sunLight.position.set(-90, 120, -100);
      this.hemiLight.color.set(0x38bdf8);
      this.hemiLight.groundColor.set(0x0f172a);
      this.hemiLight.intensity = 0.55;
      this.fog.color.set(0x0f172a);
      this.fog.density = 0.00175;
      this.renderer.toneMappingExposure = 1.2;
    }

    // Brighten street lamps, neon signs, and car headlights at night/sunset
    const lampGlow = isNight ? 3.2 : isDay ? 0.15 : 1.5;
    const neonGlow = isNight ? 3.4 : isDay ? 0.9 : 2.3;
    const hlGlow = isNight ? 4.2 : isDay ? 0.8 : 2.2;
    this.world.lampMaterials.forEach((m) => (m.emissiveIntensity = lampGlow));
    this.world.neonMaterials.forEach((m) => (m.emissiveIntensity = neonGlow));
    this.vehicles.forEach((v) => (v.model.headlightMat.emissiveIntensity = hlGlow));

    this.pushHudSnapshot();
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'far', 'hood', 'orbit'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.cameraMode = next;
    this.camYawOffset = 0;
    this.camPitchOffset = 0;
    this.pushHudSnapshot();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.pushHudSnapshot();
  }

  public toggleRadio(): void {
    this.audio.unlock();
    this.audio.toggleRadio();
    this.pushHudSnapshot();
  }

  public nextRadioTrack(): void {
    this.audio.unlock();
    const idx = this.audio.cycleTrack();
    this.showToast('Vice FM', RADIO_TRACKS[idx], '#06b6d4');
    this.pushHudSnapshot();
  }

  public switchPlayerVehicle(kind: VehicleKind): void {
    this.audio.unlock();
    const target = this.getPlayerPos();
    const heading = this.inVehicle && this.activeVehicle ? this.activeVehicle.heading : this.footHeading;

    if (this.activeVehicle) {
      this.scene.remove(this.activeVehicle.model.group);
      this.vehicles = this.vehicles.filter((v) => v.id !== this.activeVehicle!.id);
    }
    const newV = this.spawnVehicle(kind, target.x, target.z, heading, 'player');
    this.activeVehicle = newV;
    this.inVehicle = true;
    this.playerChar.group.visible = false;
    this.nitro = 100;
    this.audio.playChime('door');
    this.showToast(`Delivered ${newV.name}`, 'Ready on the street', newV.colorHex);
    this.pushHudSnapshot();
  }

  public fastTravel(x: number, z: number, heading = 0, name?: string): void {
    this.audio.unlock();
    if (this.inVehicle && this.activeVehicle) {
      this.activeVehicle.x = x;
      this.activeVehicle.z = z;
      this.activeVehicle.y = this.world.groundHeightAt(x, z);
      this.activeVehicle.vx = 0;
      this.activeVehicle.vz = 0;
      this.activeVehicle.vy = 0;
      this.activeVehicle.heading = heading;
    } else {
      this.footX = x;
      this.footZ = z;
      this.footY = this.world.groundHeightAt(x, z);
      this.footVy = 0;
      this.footHeading = heading;
    }
    this.camYawOffset = 0;
    if (name) {
      this.showToast(`Arrived at ${name}`, getDistrictAt(x, z), '#06b6d4');
    }
    this.pushHudSnapshot();
  }

  public setCustomWaypoint(x: number, z: number, name: string): void {
    this.customWaypoint = { x, z, name };
    this.updateCheckpointVisual();
    this.showToast('GPS Waypoint Set', name, '#facc15');
    this.pushHudSnapshot();
  }

  public repairPlayerVehicle(): void {
    if (this.activeVehicle) {
      this.activeVehicle.health = 100;
    }
    this.nitro = 100;
    this.wantedStars = 0;
    this.wantedHeat = 0;
    this.audio.playChime('repair');
    this.showToast('Repaired & Cleared', 'Health 100% · Wanted heat cleared', '#22c55e');
    this.pushHudSnapshot();
  }

  public setTouchInput(partial: Partial<TouchInputState>): void {
    this.touch = { ...this.touch, ...partial };
  }

  public triggerEnterExit(): void {
    if (!this.started) return;
    this.audio.unlock();
    if (this.inVehicle && this.activeVehicle) {
      // Exit vehicle to its left side
      const v = this.activeVehicle;
      const sideX = v.x - Math.cos(v.heading) * (VEHICLE_SPECS[v.kind].width * 0.95);
      const sideZ = v.z + Math.sin(v.heading) * (VEHICLE_SPECS[v.kind].width * 0.95);
      this.inVehicle = false;
      this.footX = sideX;
      this.footZ = sideZ;
      this.footY = this.world.groundHeightAt(sideX, sideZ);
      this.footVy = 0;
      this.footHeading = v.heading;
      v.role = 'parked';
      this.playerChar.group.visible = true;
      this.audio.playChime('door');
      this.showToast('On Foot', 'Press E near any car to drive');
    } else {
      const nearest = this.findNearestVehicle(6.5);
      if (nearest) {
        if (nearest.role === 'police') {
          this.raiseWanted(1);
        }
        nearest.role = 'player';
        this.activeVehicle = nearest;
        this.inVehicle = true;
        this.playerChar.group.visible = false;
        this.audio.playChime('door');
        this.showToast(nearest.name, 'Shift for Nitro · Space to Drift', nearest.colorHex);
      }
    }
    this.pushHudSnapshot();
  }

  private getPlayerPos(): { x: number; y: number; z: number } {
    if (this.inVehicle && this.activeVehicle) {
      return { x: this.activeVehicle.x, y: this.activeVehicle.y, z: this.activeVehicle.z };
    }
    return { x: this.footX, y: this.footY, z: this.footZ };
  }

  private findNearestVehicle(maxDist: number): VehicleEntity | null {
    let best: VehicleEntity | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - this.footX, v.z - this.footZ);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private showToast(title: string, subtitle?: string, accent = '#ff5a28'): void {
    this.toast = { id: this.toastSeq++, title, subtitle, accent };
    this.toastUntil = this.elapsed + 3.2;
  }

  private raiseWanted(amount: number): void {
    const prev = this.wantedStars;
    this.wantedStars = Math.min(5, this.wantedStars + amount);
    this.wantedHeat = 14 + this.wantedStars * 4;
    this.wantedGraceTimer = 2.0;
    if (this.wantedStars > prev) {
      this.showToast(`Wanted ${'★'.repeat(this.wantedStars)}`, 'Evade police or visit Bayside Repair', '#ef4444');
    }
  }

  private updateCheckpointVisual(): void {
    const target = this.customWaypoint ?? CHECKPOINT_ROUTE[this.checkpointIndex % CHECKPOINT_ROUTE.length];
    const y = this.world.groundHeightAt(target.x, target.z);
    this.checkpointMesh.position.set(target.x, y, target.z);
  }

  private emitSmoke(x: number, y: number, z: number, count = 1, tint = 0xe2e8f0): void {
    const mat =
      tint === 0xfbbf24 ? this.sparkMat : tint === 0xbae6fd ? this.splashMat : this.smokeMat;
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 55) break;
      const m = new THREE.Mesh(this.smokeGeo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.5, y + 0.25, z + (Math.random() - 0.5) * 0.5);
      const s = 0.55 + Math.random() * 0.5;
      m.scale.setScalar(s);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 1.2 + Math.random() * 1.4,
        vz: (Math.random() - 0.5) * 1.4,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  // --- Event Listeners ---

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (!this.started && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }
    if (code === 'KeyE' || code === 'KeyF') {
      this.triggerEnterExit();
    } else if (code === 'KeyC') {
      this.cycleCamera();
    } else if (code === 'KeyR' && this.started && this.inVehicle && this.activeVehicle) {
      // Unstuck/reset to nearest road
      const v = this.activeVehicle;
      v.vx = 0;
      v.vz = 0;
      v.vy = 0;
      v.y = Math.max(0.5, this.world.groundHeightAt(v.x, v.z));
      if (v.x > 210 && Math.abs(v.z - 240) > 14) {
        this.fastTravel(120, v.z, 0, 'Ocean Drive');
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.target !== this.renderer.domElement) return;
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.camYawOffset -= dx * 0.0055;
    this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset + dy * 0.004, -0.3, 0.55);
  };

  private onPointerUp = () => {
    this.isDragging = false;
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  // --- Core Simulation Loop ---

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // 1. Update Ocean Waves & Moored Yachts
    this.waveAccum += dt;
    if (this.waveAccum > (this.isSoftwareGl ? 0.14 : 0.04)) {
      this.waveAccum = 0;
      const pos = this.world.oceanGeo.attributes.position;
      const base = this.world.oceanBaseY;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const pz = pos.getZ(i);
        pos.setY(
          i,
          base[i] +
            Math.sin(px * 0.032 + this.elapsed * 1.35) * 0.28 +
            Math.cos(pz * 0.028 + this.elapsed * 1.1) * 0.22,
        );
      }
      pos.needsUpdate = true;
    }
    this.world.yachts.forEach((y, i) => {
      y.rotation.z = Math.sin(this.elapsed * 1.1 + i) * 0.035;
      y.rotation.x = Math.cos(this.elapsed * 0.85 + i * 2) * 0.02;
    });

    // Spin checkpoint ring & pulse repair ring
    this.checkpointMesh.rotation.y += dt * 1.1;
    this.checkpointMesh.position.y =
      this.world.groundHeightAt(this.checkpointMesh.position.x, this.checkpointMesh.position.z) +
      Math.sin(this.elapsed * 2.5) * 0.35;
    const rs = 1 + Math.sin(this.elapsed * 3) * 0.06;
    this.world.repairRing.scale.set(rs, rs, 1);

    // 2. Player Controls (Driving or On-Foot)
    let isDrifting = false;
    let isThrottle = false;
    let isNitro = false;
    let speedRatio = 0;

    if (this.started) {
      if (this.inVehicle && this.activeVehicle) {
        const res = this.updatePlayerVehicle(this.activeVehicle, dt);
        isDrifting = res.drifting;
        isThrottle = res.throttle;
        isNitro = res.nitro;
        speedRatio = res.speedRatio;
      } else {
        this.updatePlayerOnFoot(dt);
      }

      // Checkpoints & Repair Beacon
      this.checkWorldInteractions(dt);

      // Wanted cooldown
      if (this.wantedStars > 0) {
        this.wantedGraceTimer = Math.max(0, this.wantedGraceTimer - dt);
        this.wantedHeat -= dt;
        if (this.wantedHeat <= 0) {
          this.wantedStars = 0;
          this.wantedHeat = 0;
          this.showToast('Heat Cleared', 'Police lost your trail', '#22c55e');
        }
      }
    }

    // 3. AI Traffic, Police Chasers & Pedestrians
    const sirenIntensity = this.updateTrafficAndPolice(dt);
    this.updatePedestrians(dt);

    // 4. Particles
    this.updateParticles(dt);

    // 5. Camera
    this.updateCamera(dt, speedRatio, isNitro);

    // Keep shadow frustum centered on player for crisp Full HD shadows everywhere on the map
    const pp = this.getPlayerPos();
    this.sunLight.target.position.set(pp.x, 0, pp.z);
    if (this.timeOfDay === 'sunset') {
      this.sunLight.position.set(pp.x - 120, 72, pp.z - 115);
    } else if (this.timeOfDay === 'day') {
      this.sunLight.position.set(pp.x + 90, 165, pp.z - 90);
    } else if (this.timeOfDay === 'dawn') {
      this.sunLight.position.set(pp.x + 140, 56, pp.z + 45);
    } else {
      this.sunLight.position.set(pp.x - 80, 110, pp.z - 80);
    }
    this.skyMesh.position.set(pp.x, 0, pp.z);

    // 6. Audio
    this.audio.update({
      active: this.started,
      inVehicle: this.inVehicle,
      speedRatio,
      throttle: isThrottle,
      drifting: isDrifting,
      nitro: isNitro,
      sirenIntensity,
      elapsed: this.elapsed,
    });

    // Clear expired toast
    if (this.toast && this.elapsed > this.toastUntil) {
      this.toast = null;
    }

    // 7. Render
    this.renderer.render(this.scene, this.camera);

    // 8. Push throttled HUD snapshot (~16 Hz)
    this.hudAccum += dt;
    if (this.hudAccum >= 0.06) {
      this.hudAccum = 0;
      this.pushHudSnapshot();
    }

    this.scheduleNext();
  }

  private updatePlayerVehicle(
    v: VehicleEntity,
    dt: number,
  ): { drifting: boolean; throttle: boolean; nitro: boolean; speedRatio: number } {
    const spec = VEHICLE_SPECS[v.kind];
    const throttle = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.throttle;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    const driftKey = this.keys.has('Space') || this.touch.drift;
    const nitroKey = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.nitro;

    // Forward & right vectors (heading 0 -> -Z)
    const fx = -Math.sin(v.heading);
    const fz = -Math.cos(v.heading);
    const rx = Math.cos(v.heading);
    const rz = -Math.sin(v.heading);

    let forwardSpeed = v.vx * fx + v.vz * fz;
    let lateralSpeed = v.vx * rx + v.vz * rz;

    const groundY = this.world.groundHeightAt(v.x, v.z);
    const grounded = v.y <= groundY + 0.18;

    // Nitro boost
    const useNitro = nitroKey && throttle && this.nitro > 2 && grounded;
    if (useNitro) {
      this.nitro = Math.max(0, this.nitro - 28 * dt);
    } else {
      this.nitro = Math.min(100, this.nitro + 8 * dt);
    }
    v.model.nitroFlames.forEach((f) => {
      f.visible = useNitro;
      if (useNitro) {
        f.scale.setScalar(0.8 + Math.random() * 0.55);
      }
    });

    // Engine accel / braking
    const topSpeed = spec.maxSpeed * (useNitro ? 1.38 : 1);
    if (grounded) {
      if (throttle) {
        forwardSpeed += spec.accel * (useNitro ? 1.65 : 1) * dt;
      } else if (brake) {
        if (forwardSpeed > 1) {
          forwardSpeed -= spec.brake * dt;
        } else {
          forwardSpeed -= spec.accel * 0.65 * dt;
        }
      } else {
        // Gentle rolling drag
        forwardSpeed *= Math.exp(-1.15 * dt);
      }

      forwardSpeed = THREE.MathUtils.clamp(forwardSpeed, -16, topSpeed);

      // Steering
      const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
      v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steerInput * 0.48, 12, dt);
      const speedFactor = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / 7, 0, 1);
      const turnDir = forwardSpeed >= -0.2 ? 1 : -1;
      const driftTurnBonus = driftKey ? 1.48 : 1.0;
      v.heading += steerInput * spec.turnRate * driftTurnBonus * speedFactor * turnDir * dt;

      // Lateral grip (drift reduces grip dramatically!)
      const grip = driftKey ? 1.45 : spec.grip;
      lateralSpeed *= Math.exp(-grip * dt);
    }

    // Recompose world velocity
    const nfx = -Math.sin(v.heading);
    const nfz = -Math.cos(v.heading);
    const nrx = Math.cos(v.heading);
    const nrz = -Math.sin(v.heading);
    v.vx = nfx * forwardSpeed + nrx * lateralSpeed;
    v.vz = nfz * forwardSpeed + nrz * lateralSpeed;

    // Move horizontally & resolve building collisions
    const nextX = v.x + v.vx * dt;
    const nextZ = v.z + v.vz * dt;
    const col = this.resolveBuildingCollision(nextX, nextZ, spec.width * 0.62);
    v.x = col.x;
    v.z = col.z;
    if (col.hit) {
      const impactSpeed = Math.hypot(v.vx, v.vz);
      v.vx *= col.nx !== 0 ? -0.32 : 0.72;
      v.vz *= col.nz !== 0 ? -0.32 : 0.72;
      if (impactSpeed > 8) {
        this.audio.playImpact(Math.min(1, impactSpeed / 36));
        v.health = Math.max(15, v.health - impactSpeed * 0.25);
        this.emitSmoke(v.x, v.y + 0.5, v.z, 3, 0xfbbf24);
      }
    }

    // Vertical physics & stunt ramp launches
    const newGround = this.world.groundHeightAt(v.x, v.z);
    const rampHit = this.world.getRampAt(v.x, v.z);

    if (rampHit && rampHit.onSlope && v.y <= newGround + 0.4 && Math.abs(forwardSpeed) > 12) {
      // Launch up along ramp angle!
      v.y = newGround;
      v.vy = Math.max(v.vy, Math.abs(forwardSpeed) * 0.38);
      if (this.airTime <= 0) {
        this.airStartX = v.x;
        this.airStartZ = v.z;
      }
    } else if (v.y <= newGround + 0.16 && v.vy <= 0) {
      // Landed!
      if (this.airTime > 0.65) {
        const dist = Math.round(Math.hypot(v.x - this.airStartX, v.z - this.airStartZ));
        const bonus = Math.max(150, dist * 18);
        this.addCash(bonus);
        this.stats.totalJumps += 1;
        if (dist > this.stats.bestJumpMeters) this.stats.bestJumpMeters = dist;
        saveStats(this.stats);
        this.audio.playChime('stunt');
        this.showToast(`Stunt Jump ${dist}m`, `+$${bonus.toLocaleString()} Airtime Bonus`, '#facc15');
      }
      this.airTime = 0;
      v.y = newGround;
      v.vy = 0;
    } else {
      v.vy -= 21 * dt;
      v.y += v.vy * dt;
      if (v.y > newGround + 0.35) {
        this.airTime += dt;
      } else {
        v.y = newGround;
        v.vy = 0;
      }
    }

    // Water rescue (if driving deep into the ocean beyond beach shallows)
    if (v.y < WORLD_CONFIG.waterY - 0.55) {
      this.audio.playImpact(0.5);
      this.emitSmoke(v.x, WORLD_CONFIG.waterY + 0.4, v.z, 5, 0xbae6fd);
      this.fastTravel(120, Math.min(240, Math.max(-240, v.z)), 0, 'Ocean Drive');
      return { drifting: false, throttle: false, nitro: false, speedRatio: 0 };
    }

    // Drift combo scoring & tire smoke
    const drifting = grounded && Math.abs(lateralSpeed) > 3.2 && Math.abs(forwardSpeed) > 7;
    if (drifting) {
      this.driftScore += Math.round(Math.abs(lateralSpeed) * 18 * dt);
      this.driftTimer = 1.1;
      if (Math.random() < 0.55) {
        const rearX = v.x - nfx * (spec.length * 0.36);
        const rearZ = v.z - nfz * (spec.length * 0.36);
        this.emitSmoke(rearX + nrx * 0.85, v.y, rearZ + nrz * 0.85, 1);
        this.emitSmoke(rearX - nrx * 0.85, v.y, rearZ - nrz * 0.85, 1);
      }
    } else if (this.driftTimer > 0) {
      this.driftTimer -= dt;
      if (this.driftTimer <= 0 && this.driftScore >= 50) {
        const payout = Math.round(this.driftScore * 1.2);
        this.addCash(payout);
        if (this.driftScore > this.stats.bestDrift) {
          this.stats.bestDrift = this.driftScore;
          saveStats(this.stats);
        }
        this.showToast(`Drift Combo +$${payout}`, `${this.driftScore} pts`, '#06b6d4');
        this.audio.playChime('cash');
        this.driftScore = 0;
      }
    }

    // Dynamic chassis pitch/roll
    const targetPitch = throttle && grounded ? -0.032 : brake && grounded ? 0.042 : v.vy * 0.015;
    const targetRoll = THREE.MathUtils.clamp(-lateralSpeed * 0.014, -0.09, 0.09);
    v.pitch = THREE.MathUtils.damp(v.pitch, targetPitch, 9, dt);
    v.roll = THREE.MathUtils.damp(v.roll, targetRoll, 9, dt);

    // Sync visuals
    v.wheelSpin += (forwardSpeed / 0.38) * dt;
    this.applyVehicleVisuals(v, brake || driftKey);

    // Keep vehicle-to-vehicle collisions lively
    for (const other of this.vehicles) {
      if (other.id === v.id) continue;
      const dx = other.x - v.x;
      const dz = other.z - v.z;
      const d = Math.hypot(dx, dz);
      const minD = 3.2;
      if (d < minD && d > 0.01) {
        const nx = dx / d;
        const nz = dz / d;
        const push = (minD - d) * 0.5;
        v.x -= nx * push;
        v.z -= nz * push;
        other.x += nx * push;
        other.z += nz * push;
        const speed = Math.hypot(v.vx, v.vz);
        if (speed > 7) {
          other.vx += nx * speed * 0.55;
          other.vz += nz * speed * 0.55;
          v.vx *= 0.72;
          v.vz *= 0.72;
          this.audio.playImpact(Math.min(1, speed / 32));
          this.emitSmoke((v.x + other.x) * 0.5, v.y + 0.6, (v.z + other.z) * 0.5, 2, 0xfbbf24);
          if (other.role === 'police' || speed > 18) {
            this.raiseWanted(1);
          }
        }
      }
    }

    return {
      drifting,
      throttle,
      nitro: useNitro,
      speedRatio: Math.abs(forwardSpeed) / spec.maxSpeed,
    };
  }

  private updatePlayerOnFoot(dt: number): void {
    const fwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.throttle ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake ? 1 : 0);
    const side = (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.nitro;

    // Move relative to camera yaw
    _v1.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    _v1.y = 0;
    _v1.normalize();
    _v2.set(_v1.z * -1, 0, _v1.x).normalize(); // right

    const moveX = _v1.x * fwd + _v2.x * side;
    const moveZ = _v1.z * fwd + _v2.z * side;
    const len = Math.hypot(moveX, moveZ);
    const speed = sprint ? 9.5 : 5.4;

    if (len > 0.05) {
      const mx = moveX / len;
      const mz = moveZ / len;
      const col = this.resolveBuildingCollision(this.footX + mx * speed * dt, this.footZ + mz * speed * dt, 0.5);
      this.footX = col.x;
      this.footZ = col.z;
      const targetYaw = Math.atan2(-mx, -mz);
      // Shortest angle lerp
      let diff = targetYaw - this.footHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.footHeading += diff * Math.min(1, 10 * dt);
      this.footWalkPhase += dt * (sprint ? 14 : 9);
    }

    const gY = Math.max(WORLD_CONFIG.waterY + 0.1, this.world.groundHeightAt(this.footX, this.footZ));
    if (this.footY <= gY + 0.05 && this.keys.has('Space')) {
      this.footVy = 7.2;
    }
    this.footVy -= 19.5 * dt;
    this.footY += this.footVy * dt;
    if (this.footY < gY) {
      this.footY = gY;
      this.footVy = 0;
    }

    const swing = len > 0.05 ? Math.sin(this.footWalkPhase) * (sprint ? 0.85 : 0.55) : 0;
    this.playerChar.group.position.set(this.footX, this.footY, this.footZ);
    this.playerChar.group.rotation.y = this.footHeading;
    this.playerChar.leftLeg.rotation.x = swing;
    this.playerChar.rightLeg.rotation.x = -swing;
    this.playerChar.leftArm.rotation.x = -swing * 0.85;
    this.playerChar.rightArm.rotation.x = swing * 0.85;
  }

  private updateTrafficAndPolice(dt: number): number {
    const pp = this.getPlayerPos();
    let closestPoliceDist = 999;

    for (const v of this.vehicles) {
      if (v.role === 'player' || v.role === 'parked') {
        if (v.role === 'parked') {
          v.vx *= Math.exp(-4 * dt);
          v.vz *= Math.exp(-4 * dt);
          v.x += v.vx * dt;
          v.z += v.vz * dt;
          v.y = this.world.groundHeightAt(v.x, v.z);
          this.applyVehicleVisuals(v, false);
        }
        continue;
      }

      if (v.role === 'police' && this.wantedStars > 0 && this.started) {
        // Active pursuit toward player!
        const dx = pp.x - v.x;
        const dz = pp.z - v.z;
        const d = Math.hypot(dx, dz);
        if (d < closestPoliceDist) closestPoliceDist = d;

        const targetYaw = Math.atan2(-dx, -dz);
        let diff = targetYaw - v.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.heading += THREE.MathUtils.clamp(diff, -2.1 * dt, 2.1 * dt);
        const chaseSpeed = Math.min(34, 18 + this.wantedStars * 3.5);
        const fx = -Math.sin(v.heading);
        const fz = -Math.cos(v.heading);
        v.vx = THREE.MathUtils.damp(v.vx, fx * chaseSpeed, 4, dt);
        v.vz = THREE.MathUtils.damp(v.vz, fz * chaseSpeed, 4, dt);

        const col = this.resolveBuildingCollision(v.x + v.vx * dt, v.z + v.vz * dt, 1.5);
        v.x = col.x;
        v.z = col.z;
        v.y = this.world.groundHeightAt(v.x, v.z);
        v.wheelSpin += (chaseSpeed / 0.38) * dt;

        // Flash lightbar!
        const flash = Math.floor(this.elapsed * 9) % 2 === 0;
        if (v.model.policeLightRed) v.model.policeLightRed.emissiveIntensity = flash ? 5.5 : 0.2;
        if (v.model.policeLightBlue) v.model.policeLightBlue.emissiveIntensity = flash ? 0.2 : 5.5;
        this.applyVehicleVisuals(v, false);
        continue;
      } else if (v.role === 'police') {
        if (v.model.policeLightRed) v.model.policeLightRed.emissiveIntensity = 0.7;
        if (v.model.policeLightBlue) v.model.policeLightBlue.emissiveIntensity = 0.7;
      }

      // Smooth lane cruising for civilian traffic & idle police
      const spd = v.aiSpeed ?? 15;
      const distToPlayer = Math.hypot(pp.x - v.x, pp.z - v.z);
      const yieldFactor = distToPlayer < 11 ? 0.22 : 1;

      if (v.laneAxis === 'ns') {
        v.vz = THREE.MathUtils.damp(v.vz, (v.laneDir ?? 1) * spd * yieldFactor, 4, dt);
        v.vx = THREE.MathUtils.damp(v.vx, 0, 6, dt);
        v.x = THREE.MathUtils.damp(v.x, v.laneCoord ?? v.x, 2, dt);
        v.z += v.vz * dt;
        v.heading = (v.laneDir ?? 1) === -1 ? 0 : Math.PI;
        if (v.z > 295) v.z = -295;
        if (v.z < -295) v.z = 295;
      } else if (v.laneAxis === 'ew') {
        v.vx = THREE.MathUtils.damp(v.vx, (v.laneDir ?? 1) * spd * yieldFactor, 4, dt);
        v.vz = THREE.MathUtils.damp(v.vz, 0, 6, dt);
        v.z = THREE.MathUtils.damp(v.z, v.laneCoord ?? v.z, 2, dt);
        v.x += v.vx * dt;
        v.heading = (v.laneDir ?? 1) === 1 ? -Math.PI / 2 : Math.PI / 2;
        if (v.x > 128) v.x = -295;
        if (v.x < -295) v.x = 128;
      }
      v.y = this.world.groundHeightAt(v.x, v.z);
      v.wheelSpin += (Math.hypot(v.vx, v.vz) / 0.38) * dt;
      this.applyVehicleVisuals(v, yieldFactor < 0.5);
    }

    if (this.wantedStars > 0 && closestPoliceDist < 120) {
      return THREE.MathUtils.clamp(1 - closestPoliceDist / 120, 0.2, 1);
    }
    return 0;
  }

  private updatePedestrians(dt: number): void {
    for (const ped of this.peds) {
      ped.z += ped.dir * ped.speed * dt;
      if (ped.z > ped.zMax) ped.dir = -1;
      if (ped.z < ped.zMin) ped.dir = 1;
      ped.phase += dt * 7;
      const swing = Math.sin(ped.phase) * 0.48;
      ped.model.group.position.set(ped.x, 0.14, ped.z);
      ped.model.group.rotation.y = ped.dir === -1 ? 0 : Math.PI;
      ped.model.leftLeg.rotation.x = swing;
      ped.model.rightLeg.rotation.x = -swing;
      ped.model.leftArm.rotation.x = -swing * 0.8;
      ped.model.rightArm.rotation.x = swing * 0.8;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const t = p.life / p.maxLife;
      p.mesh.scale.setScalar(0.6 + t * 1.4);
    }
  }

  private checkWorldInteractions(_dt: number): void {
    const pp = this.getPlayerPos();
    const target = this.customWaypoint ?? CHECKPOINT_ROUTE[this.checkpointIndex % CHECKPOINT_ROUTE.length];
    const distCp = Math.hypot(pp.x - target.x, pp.z - target.z);

    if (distCp < 7.2) {
      if (this.customWaypoint) {
        this.customWaypoint = null;
        this.showToast('Arrived at Waypoint', target.name, '#facc15');
        this.audio.playChime('cash');
      } else {
        const reward = 1000 + this.checkpointIndex * 250;
        this.addCash(reward);
        this.stats.checkpointsCleared += 1;
        saveStats(this.stats);
        this.checkpointIndex = (this.checkpointIndex + 1) % CHECKPOINT_ROUTE.length;
        this.audio.playChime('cash');
        this.showToast(
          `Checkpoint Cleared +$${reward.toLocaleString()}`,
          `Next: ${CHECKPOINT_ROUTE[this.checkpointIndex].name}`,
          '#06b6d4',
        );
      }
      this.updateCheckpointVisual();
    }

    // Pay'n'Spray repair pad
    const distRepair = Math.hypot(pp.x - this.world.repairPos.x, pp.z - this.world.repairPos.z);
    if (distRepair < 6.0 && ((this.activeVehicle && this.activeVehicle.health < 99) || this.wantedStars > 0)) {
      this.repairPlayerVehicle();
    }
  }

  private addCash(amount: number): void {
    this.cash += amount;
    if (this.cash > this.stats.bestCash) {
      this.stats.bestCash = this.cash;
      saveStats(this.stats);
    }
  }

  private resolveBuildingCollision(
    x: number,
    z: number,
    radius: number,
  ): { x: number; z: number; hit: boolean; nx: number; nz: number } {
    let rx = x;
    let rz = z;
    let hit = false;
    let nx = 0;
    let nz = 0;

    // Island west/north/south boundaries
    if (rx < WORLD_CONFIG.islandMinX + radius + 3) {
      rx = WORLD_CONFIG.islandMinX + radius + 3;
      hit = true;
      nx = 1;
    }
    if (rz < WORLD_CONFIG.islandMinZ + radius + 3) {
      rz = WORLD_CONFIG.islandMinZ + radius + 3;
      hit = true;
      nz = 1;
    }
    if (rz > WORLD_CONFIG.islandMaxZ - radius - 3) {
      rz = WORLD_CONFIG.islandMaxZ - radius - 3;
      hit = true;
      nz = -1;
    }

    for (const box of this.world.colliders) {
      const cx = THREE.MathUtils.clamp(rx, box.minX, box.maxX);
      const cz = THREE.MathUtils.clamp(rz, box.minZ, box.maxZ);
      const dx = rx - cx;
      const dz = rz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius) {
        hit = true;
        if (dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const overlap = radius - d;
          nx = dx / d;
          nz = dz / d;
          rx += nx * overlap;
          rz += nz * overlap;
        } else {
          rx = box.maxX + radius;
          nx = 1;
        }
      }
    }
    return { x: rx, z: rz, hit, nx, nz };
  }

  private applyVehicleVisuals(v: VehicleEntity, braking: boolean): void {
    v.model.group.position.set(v.x, v.y, v.z);
    v.model.group.rotation.order = 'YXZ';
    v.model.group.rotation.y = v.heading;
    v.model.group.rotation.x = v.pitch;
    v.model.group.rotation.z = v.roll;

    v.model.frontWheelPivots.forEach((p) => {
      p.rotation.y = v.steerAngle;
    });
    v.model.wheels.forEach((w) => {
      w.rotation.x = -v.wheelSpin;
    });
    v.model.brakeMat.emissiveIntensity = braking ? 4.2 : 1.0;
  }

  private updateCamera(dt: number, speedRatio: number, isNitro: boolean): void {
    // Title screen dramatic sunset coastal flyover along Ocean Drive & Art Deco skyline!
    if (!this.started) {
      const angle = this.elapsed * 0.14;
      const focusX = 100 + Math.sin(angle * 0.6) * 18;
      const focusZ = 20 + Math.cos(angle * 0.4) * 35;
      _camDesired.set(
        focusX + Math.sin(angle) * 38 + 26,
        14 + Math.sin(angle * 0.9) * 3.5,
        focusZ + Math.cos(angle) * 42 + 12,
      );
      _camTarget.set(112, 5.5, 10);
      this.currentCamPos.lerp(_camDesired, 1 - Math.exp(-2.5 * dt));
      this.currentLookAt.lerp(_camTarget, 1 - Math.exp(-3.0 * dt));
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const pp = this.getPlayerPos();
    const heading = this.inVehicle && this.activeVehicle ? this.activeVehicle.heading : this.footHeading;

    if (!this.isDragging && this.cameraMode !== 'orbit') {
      this.camYawOffset = THREE.MathUtils.damp(this.camYawOffset, 0, 1.8, dt);
      this.camPitchOffset = THREE.MathUtils.damp(this.camPitchOffset, 0, 2.2, dt);
    }

    const effYaw = heading + this.camYawOffset + (this.cameraMode === 'orbit' ? this.elapsed * 0.3 : 0);

    if (this.inVehicle && this.cameraMode === 'hood' && this.activeVehicle) {
      const fx = -Math.sin(heading);
      const fz = -Math.cos(heading);
      this.camera.position.set(pp.x + fx * 0.65, pp.y + 1.48, pp.z + fz * 0.65);
      _camTarget.set(pp.x + fx * 24, pp.y + 1.35, pp.z + fz * 24);
      this.camera.lookAt(_camTarget);
    } else {
      const dist = !this.inVehicle ? 6.8 : this.cameraMode === 'far' ? 14.2 : this.cameraMode === 'orbit' ? 13 : 9.4;
      const height = !this.inVehicle ? 3.2 : this.cameraMode === 'far' ? 5.6 : 3.85;
      const pitchLift = this.camPitchOffset * 7;

      _camDesired.set(
        pp.x + Math.sin(effYaw) * dist,
        pp.y + height + Math.max(-1.2, pitchLift),
        pp.z + Math.cos(effYaw) * dist,
      );
      _camTarget.set(
        pp.x - Math.sin(heading) * 4.2,
        pp.y + (this.inVehicle ? 1.45 : 1.35),
        pp.z - Math.cos(heading) * 4.2,
      );

      this.currentCamPos.lerp(_camDesired, 1 - Math.exp(-8.5 * dt));
      this.currentLookAt.lerp(_camTarget, 1 - Math.exp(-12 * dt));
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);
    }

    // Dynamic speed FOV widening
    const targetFov = this.inVehicle ? 60 + speedRatio * 14 + (isNitro ? 7 : 0) : 58;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();
  }

  private pushHudSnapshot(): void {
    const pp = this.getPlayerPos();
    const speedMs = this.inVehicle && this.activeVehicle ? Math.hypot(this.activeVehicle.vx, this.activeVehicle.vz) : 0;
    const speedKmh = Math.round(speedMs * 3.6);
    const gear = speedKmh < 3 ? 1 : Math.min(6, Math.floor(speedKmh / 36) + 1);
    const target = this.customWaypoint ?? CHECKPOINT_ROUTE[this.checkpointIndex % CHECKPOINT_ROUTE.length];
    const cpDist = Math.round(Math.hypot(pp.x - target.x, pp.z - target.z));

    const nearbyVeh = !this.inVehicle ? this.findNearestVehicle(6.5) : null;
    const nearbyRepair = Math.hypot(pp.x - this.world.repairPos.x, pp.z - this.world.repairPos.z) < 9;

    const entities: MinimapEntity[] = [];
    for (const v of this.vehicles) {
      if (v.role === 'player') continue;
      if (v.role === 'police') {
        entities.push({
          x: v.x,
          z: v.z,
          heading: v.heading,
          type: 'police',
          flashing: this.wantedStars > 0,
        });
      } else if (v.role === 'parked') {
        entities.push({ x: v.x, z: v.z, heading: v.heading, type: 'parked' });
      } else if (Math.hypot(v.x - pp.x, v.z - pp.z) < 220) {
        entities.push({ x: v.x, z: v.z, heading: v.heading, type: 'traffic' });
      }
    }
    entities.push({ x: this.world.repairPos.x, z: this.world.repairPos.z, heading: 0, type: 'repair' });
    entities.push({ x: target.x, z: target.z, heading: 0, type: 'checkpoint' });
    for (const r of RAMP_DEFS) {
      entities.push({ x: r.x, z: r.z, heading: r.angle, type: 'stunt' });
    }

    this.onHud({
      started: this.started,
      speedKmh,
      gear,
      inVehicle: this.inVehicle,
      vehicleName: this.activeVehicle ? this.activeVehicle.name : 'On Foot',
      vehicleKind: this.activeVehicle ? this.activeVehicle.kind : null,
      vehicleColor: this.activeVehicle ? this.activeVehicle.colorHex : '#ff5a28',
      health: this.activeVehicle ? Math.round(this.activeVehicle.health) : 100,
      nitro: Math.round(this.nitro),
      cash: this.cash,
      wantedStars: this.wantedStars,
      wantedCooldown: this.wantedStars > 0 ? THREE.MathUtils.clamp(this.wantedHeat / 24, 0, 1) : 0,
      district: getDistrictAt(pp.x, pp.z),
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      playerX: pp.x,
      playerZ: pp.z,
      playerHeading: this.inVehicle && this.activeVehicle ? this.activeVehicle.heading : this.footHeading,
      checkpointX: target.x,
      checkpointZ: target.z,
      checkpointDistance: cpDist,
      checkpointIndex: this.checkpointIndex,
      nearbyVehicleName: nearbyVeh ? nearbyVeh.name : null,
      nearbyRepair,
      driftScore: this.driftScore,
      airTime: Number(this.airTime.toFixed(1)),
      toast: this.toast,
      entities,
      muted: this.audio.muted,
      radioOn: this.audio.radioOn,
      radioTrack: RADIO_TRACKS[this.audio.trackIndex],
      stats: { ...this.stats },
    });
  }

  public getLandmarks() {
    return LANDMARKS;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.audio.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
