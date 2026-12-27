export type TimeOfDay = 'sunset' | 'day' | 'night' | 'dawn';

export type CameraMode = 'chase' | 'far' | 'hood' | 'orbit';

export type VehicleKind =
  | 'supercar'
  | 'coupe'
  | 'suv'
  | 'police'
  | 'sedan'
  | 'taxi';

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  brake: number;
  turnRate: number; // rad/s
  grip: number;
  length: number;
  width: number;
  height: number;
  color: number;
  accentColor: number;
  isPlayerFavorite?: boolean;
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  supercar: {
    kind: 'supercar',
    name: 'Apex GT',
    maxSpeed: 54,
    accel: 24,
    brake: 36,
    turnRate: 2.65,
    grip: 6.2,
    length: 4.8,
    width: 2.15,
    height: 1.24,
    color: 0xff5a28,
    accentColor: 0x18181b,
    isPlayerFavorite: true,
  },
  coupe: {
    kind: 'coupe',
    name: 'Ocean Coupe',
    maxSpeed: 46,
    accel: 19,
    brake: 32,
    turnRate: 2.45,
    grip: 5.5,
    length: 4.6,
    width: 2.02,
    height: 1.32,
    color: 0x14b8a6,
    accentColor: 0xf8fafc,
    isPlayerFavorite: true,
  },
  suv: {
    kind: 'suv',
    name: 'Viper SUV',
    maxSpeed: 39,
    accel: 15,
    brake: 28,
    turnRate: 2.1,
    grip: 5.0,
    length: 5.1,
    width: 2.22,
    height: 1.88,
    color: 0x1e293b,
    accentColor: 0x94a3b8,
    isPlayerFavorite: true,
  },
  police: {
    kind: 'police',
    name: 'Vice Interceptor',
    maxSpeed: 49,
    accel: 21,
    brake: 34,
    turnRate: 2.55,
    grip: 5.8,
    length: 4.9,
    width: 2.08,
    height: 1.5,
    color: 0x0f172a,
    accentColor: 0xf8fafc,
  },
  sedan: {
    kind: 'sedan',
    name: 'Coastal Cruiser',
    maxSpeed: 34,
    accel: 13,
    brake: 24,
    turnRate: 2.15,
    grip: 5.2,
    length: 4.6,
    width: 1.96,
    height: 1.45,
    color: 0xe11d48,
    accentColor: 0xfda4af,
  },
  taxi: {
    kind: 'taxi',
    name: 'Metro Cab',
    maxSpeed: 33,
    accel: 12.5,
    brake: 24,
    turnRate: 2.15,
    grip: 5.2,
    length: 4.7,
    width: 1.98,
    height: 1.5,
    color: 0xfacc15,
    accentColor: 0x111827,
  },
};

export const WORLD_CONFIG = {
  islandMinX: -330,
  islandMaxX: 215,
  islandMinZ: -330,
  islandMaxZ: 330,
  waterY: -0.45,
  roadWidth: 20,
  sidewalkWidth: 4.5,
  nsRoads: [-240, -120, 0, 120] as const,
  ewRoads: [-240, -120, 0, 120, 240] as const,
  pier: {
    startX: 195,
    endX: 340,
    centerZ: 240,
    halfWidth: 11,
    deckY: 0.72,
  },
};

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  kind?: 'building' | 'wall' | 'prop' | 'pier_rail';
}

export interface RampDef {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  angle: number; // Direction of ascent in radians (0 = +Z, PI = -Z, PI/2 = +X)
}

export interface LandmarkDef {
  id: string;
  name: string;
  district: string;
  x: number;
  z: number;
  heading: number;
  kind: 'spawn' | 'stunt' | 'repair' | 'garage' | 'pier' | 'plaza' | 'beach';
  description: string;
}

export interface MinimapEntity {
  x: number;
  z: number;
  heading: number;
  type: 'traffic' | 'police' | 'parked' | 'checkpoint' | 'repair' | 'stunt';
  flashing?: boolean;
}

export interface GameHudSnapshot {
  started: boolean;
  speedKmh: number;
  gear: number;
  inVehicle: boolean;
  vehicleName: string;
  vehicleKind: VehicleKind | null;
  vehicleColor: string;
  health: number; // 0..100
  nitro: number; // 0..100
  cash: number;
  wantedStars: number; // 0..5
  wantedCooldown: number; // 0..1
  district: string;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  checkpointX: number | null;
  checkpointZ: number | null;
  checkpointDistance: number;
  checkpointIndex: number;
  nearbyVehicleName: string | null;
  nearbyRepair: boolean;
  driftScore: number;
  airTime: number;
  toast: { id: number; title: string; subtitle?: string; accent?: string } | null;
  entities: MinimapEntity[];
  muted: boolean;
  radioOn: boolean;
  radioTrack: string;
  stats: SavedStats;
}

export interface SavedStats {
  bestCash: number;
  totalJumps: number;
  bestJumpMeters: number;
  bestDrift: number;
  checkpointsCleared: number;
}

export interface TouchInputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
  nitro: boolean;
}

export const RADIO_TRACKS = [
  'Sunset Boulevard',
  'Ocean Drive Pulse',
  'Neon Palms 1986',
] as const;

export const LANDMARKS: LandmarkDef[] = [
  {
    id: 'ocean-drive',
    name: 'Ocean Drive',
    district: 'Ocean Drive',
    x: 120,
    z: 36,
    heading: 0,
    kind: 'spawn',
    description: 'Art Deco strip overlooking the Atlantic coast',
  },
  {
    id: 'downtown-plaza',
    name: 'Vice Central Plaza',
    district: 'Downtown Vice',
    x: 0,
    z: 32,
    heading: 0,
    kind: 'plaza',
    description: 'Central palm circle ringed by glass skyscrapers',
  },
  {
    id: 'marina-pier',
    name: 'Vice Marina Pier',
    district: 'Vice Marina',
    x: 205,
    z: 240,
    heading: -Math.PI / 2,
    kind: 'pier',
    description: 'Boardwalk pier extending into turquoise water',
  },
  {
    id: 'beach-ramp',
    name: 'North Beach Jump',
    district: 'Ocean Beach',
    x: 185,
    z: -110,
    heading: 0,
    kind: 'stunt',
    description: 'High-speed golden sand launch ramp',
  },
  {
    id: 'pay-n-spray',
    name: 'Bayside Repair & Spray',
    district: 'Downtown Vice',
    x: -60,
    z: 120,
    heading: Math.PI / 2,
    kind: 'repair',
    description: 'Instantly repairs your ride and clears wanted heat',
  },
  {
    id: 'palm-garage',
    name: 'Palms West Showroom',
    district: 'Palms West',
    x: -240,
    z: -30,
    heading: 0,
    kind: 'garage',
    description: 'Parked supercars, muscle coupe, and luxury SUV',
  },
  {
    id: 'north-causeway',
    name: 'North Causeway',
    district: 'North Causeway',
    x: 0,
    z: -240,
    heading: Math.PI / 2,
    kind: 'plaza',
    description: 'Fast four-lane coastal highway straightaway',
  },
  {
    id: 'south-beach',
    name: 'Coral Sand Overlook',
    district: 'Ocean Beach',
    x: 180,
    z: 110,
    heading: Math.PI,
    kind: 'beach',
    description: 'Lifeguard tower row and shoreline palms',
  },
];

export const RAMP_DEFS: RampDef[] = [
  {
    id: 'ramp-beach-n',
    name: 'Ocean Beach Leap',
    x: 184,
    z: -60,
    width: 9,
    length: 16,
    height: 3.4,
    angle: Math.PI,
  },
  {
    id: 'ramp-ocean-drive',
    name: 'Art Deco Launch',
    x: 120,
    z: -62,
    width: 8,
    length: 14,
    height: 2.8,
    angle: Math.PI,
  },
  {
    id: 'ramp-causeway',
    name: 'Causeway Mega Ramp',
    x: -60,
    z: -240,
    width: 9,
    length: 16,
    height: 3.8,
    angle: Math.PI / 2,
  },
  {
    id: 'ramp-pier',
    name: 'Marina Pier Jump',
    x: 285,
    z: 240,
    width: 8.5,
    length: 15,
    height: 3.1,
    angle: Math.PI / 2,
  },
  {
    id: 'ramp-downtown',
    name: 'Skyline Kick',
    x: 0,
    z: -60,
    width: 8.5,
    length: 14,
    height: 2.9,
    angle: Math.PI,
  },
  {
    id: 'ramp-west',
    name: 'Palms West Drop',
    x: -240,
    z: 65,
    width: 8.5,
    length: 15,
    height: 3.2,
    angle: 0,
  },
];

export function getDistrictAt(x: number, z: number): string {
  if (x >= 200 && z >= 210 && z <= 270) return 'Vice Marina Pier';
  if (x > 210) return 'Atlantic Ocean';
  if (x >= 145 && z < 185) return 'Ocean Beach';
  if (x >= 60 && x < 145 && z >= -185 && z < 185) return 'Ocean Drive';
  if (z >= 185 && x >= 45) return 'Vice Marina';
  if (z >= 185 && x < 45) return 'South Harbor';
  if (z < -185) return 'North Causeway';
  if (x < -185) return 'Palms West';
  return 'Downtown Vice';
}
