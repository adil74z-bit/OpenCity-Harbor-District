export const BLOCK = 60;
export const ROAD = 16;
export const N = 14;
export const CITY = N * BLOCK + (N + 1) * ROAD; // 1080m
export const HALF = CITY / 2; // 540m

export const BEACH_X0 = HALF - 2;
export const BEACH_X1 = HALF + 62;
export const WATER_X0 = HALF + 52;
export const WATER_X1 = HALF + 420;
export const WATER_Z = HALF + 140;
export const WATER_Y = 0.45;

export const roadCenter = (i: number): number => -HALF + ROAD / 2 + i * (BLOCK + ROAD);
export const blockStart = (i: number): number => -HALF + ROAD + i * (BLOCK + ROAD);
export const blockCenter = (i: number): number => blockStart(i) + BLOCK / 2;

export const AUTHORED_WORLD_LOTS: ReadonlyArray<readonly [number, number]> = [
  [8, 6],
  [9, 6],
  [8, 7],
  [9, 7],
];

export type LandmarkCategory =
  | 'downtown'
  | 'coastal'
  | 'residential'
  | 'civic'
  | 'commerce'
  | 'nightlife';

export interface CityLandmark {
  id: string;
  name: string;
  shortLabel: string;
  category: LandmarkCategory;
  bi: number;
  bj: number;
  x: number;
  z: number;
  color: string;
}

export const CITY_LANDMARKS: CityLandmark[] = [
  {
    id: 'seaside',
    name: 'Sea Side Beach & Pier',
    shortLabel: 'SEA SIDE',
    category: 'coastal',
    bi: -1,
    bj: -1,
    x: HALF + 32,
    z: 0,
    color: '#06b6d4',
  },
  {
    id: 'downtown',
    name: 'Downtown City',
    shortLabel: 'DOWNTOWN',
    category: 'downtown',
    bi: 6,
    bj: 6,
    x: blockCenter(6),
    z: blockCenter(6),
    color: '#38bdf8',
  },
  {
    id: 'skyscrapers',
    name: 'Skyscrapers District',
    shortLabel: 'SKYSCRAPERS',
    category: 'downtown',
    bi: 5,
    bj: 7,
    x: blockCenter(5),
    z: blockCenter(7),
    color: '#60a5fa',
  },
  {
    id: 'spire',
    name: 'The Spire Tower (150m)',
    shortLabel: 'THE SPIRE',
    category: 'downtown',
    bi: 4,
    bj: 9,
    x: blockCenter(4),
    z: blockCenter(9),
    color: '#818cf8',
  },
  {
    id: 'residential',
    name: 'Residential Areas',
    shortLabel: 'RESIDENTIAL',
    category: 'residential',
    bi: 2,
    bj: 3,
    x: blockCenter(2),
    z: blockCenter(3),
    color: '#4ade80',
  },
  {
    id: 'luxury-houses',
    name: 'Luxury Houses',
    shortLabel: 'LUXURY VILLAS',
    category: 'residential',
    bi: 12,
    bj: 2,
    x: blockCenter(12),
    z: blockCenter(2),
    color: '#facc15',
  },
  {
    id: 'apartments',
    name: 'Apartments',
    shortLabel: 'APARTMENTS',
    category: 'residential',
    bi: 3,
    bj: 9,
    x: blockCenter(3),
    z: blockCenter(9),
    color: '#34d399',
  },
  {
    id: 'shopping-mall',
    name: 'Shopping Mall',
    shortLabel: 'MALL',
    category: 'commerce',
    bi: 5,
    bj: 4,
    x: blockCenter(5),
    z: blockCenter(4),
    color: '#f472b6',
  },
  {
    id: 'supermarket',
    name: 'Supermarket',
    shortLabel: 'SUPERMARKET',
    category: 'commerce',
    bi: 9,
    bj: 4,
    x: blockCenter(9),
    z: blockCenter(4),
    color: '#fb923c',
  },
  {
    id: 'restaurants',
    name: 'Restaurants',
    shortLabel: 'RESTAURANTS',
    category: 'nightlife',
    bi: 12,
    bj: 7,
    x: blockCenter(12),
    z: blockCenter(7),
    color: '#fb7185',
  },
  {
    id: 'cafes',
    name: 'Cafes',
    shortLabel: 'CAFES',
    category: 'nightlife',
    bi: 11,
    bj: 7,
    x: blockCenter(11),
    z: blockCenter(7),
    color: '#fdba74',
  },
  {
    id: 'hotels',
    name: 'Hotels',
    shortLabel: 'HOTELS',
    category: 'coastal',
    bi: 12,
    bj: 6,
    x: blockCenter(12),
    z: blockCenter(6),
    color: '#2dd4bf',
  },
  {
    id: 'flamingo-hotel',
    name: 'Flamingo Resort Hotel',
    shortLabel: 'FLAMINGO',
    category: 'coastal',
    bi: 8,
    bj: 6,
    x: 114,
    z: -43,
    color: '#2dd4bf',
  },
  {
    id: 'police-station',
    name: 'Police Station',
    shortLabel: 'POLICE',
    category: 'civic',
    bi: 8,
    bj: 8,
    x: blockCenter(8),
    z: blockCenter(8),
    color: '#3b82f6',
  },
  {
    id: 'fire-station',
    name: 'Fire Station',
    shortLabel: 'FIRE DEPT',
    category: 'civic',
    bi: 10,
    bj: 8,
    x: blockCenter(10),
    z: blockCenter(8),
    color: '#ef4444',
  },
  {
    id: 'hospital',
    name: 'Hospital',
    shortLabel: 'HOSPITAL',
    category: 'civic',
    bi: 9,
    bj: 8,
    x: blockCenter(9),
    z: blockCenter(8),
    color: '#10b981',
  },
  {
    id: 'bank',
    name: 'Bank',
    shortLabel: 'BANK',
    category: 'commerce',
    bi: 8,
    bj: 7,
    x: 104,
    z: 26,
    color: '#eab308',
  },
  {
    id: 'university',
    name: 'School & University',
    shortLabel: 'UNIVERSITY',
    category: 'civic',
    bi: 4,
    bj: 4,
    x: blockCenter(4),
    z: blockCenter(4),
    color: '#a78bfa',
  },
  {
    id: 'cinema',
    name: 'Cinema',
    shortLabel: 'CINEMA',
    category: 'nightlife',
    bi: 6,
    bj: 8,
    x: blockCenter(6),
    z: blockCenter(8),
    color: '#f43f5e',
  },
  {
    id: 'night-club',
    name: 'Night Club',
    shortLabel: 'NIGHT CLUB',
    category: 'nightlife',
    bi: 7,
    bj: 8,
    x: blockCenter(7),
    z: blockCenter(8),
    color: '#e879f9',
  },
  {
    id: 'gym',
    name: 'Gym',
    shortLabel: 'GYM',
    category: 'commerce',
    bi: 7,
    bj: 5,
    x: blockCenter(7),
    z: blockCenter(5),
    color: '#f97316',
  },
  {
    id: 'car-showroom',
    name: 'Car Showroom',
    shortLabel: 'SHOWROOM',
    category: 'commerce',
    bi: 7,
    bj: 6,
    x: blockCenter(7),
    z: blockCenter(6),
    color: '#fbbf24',
  },
  {
    id: 'parking-plaza',
    name: 'Parking Plaza',
    shortLabel: 'PARKING',
    category: 'commerce',
    bi: 8,
    bj: 5,
    x: blockCenter(8),
    z: blockCenter(5),
    color: '#94a3b8',
  },
  {
    id: 'central-park',
    name: 'Central Park',
    shortLabel: 'PARK',
    category: 'coastal',
    bi: 6,
    bj: 7,
    x: blockCenter(6),
    z: blockCenter(7),
    color: '#22c55e',
  },
  {
    id: 'stadium',
    name: 'OpenCity Stadium',
    shortLabel: 'STADIUM',
    category: 'downtown',
    bi: 10,
    bj: 3,
    x: blockCenter(10),
    z: blockCenter(3),
    color: '#a855f7',
  },
];


export interface BoxCollisionDef {
  name: string;
  min: [number, number, number];
  max: [number, number, number];
  walkable?: boolean;
  step?: boolean;
}

export interface WorldAssetDef {
  id: string;
  url: string;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  collision: { boxes: BoxCollisionDef[] };
  sockets?: Record<string, [number, number, number]>;
  poses?: Record<string, number>;
}

export interface AuthoredPlacement {
  id: string;
  assetId: string;
  position: [number, number, number];
  rotationY: number;
  scale?: [number, number, number];
  road?: boolean;
}

export const WORLD_ASSETS: Record<string, WorldAssetDef> = {
  oc_apartments_01: {
    id: 'oc_apartments_01',
    url: '/assets/buildings/oc_apartments_01.glb',
    bounds: { min: [-9.651, 0, -7.1], max: [6.8, 16.8, 10.2] },
    collision: {
      boxes: [
        { name: 'COL_Body', min: [-6.5, 0, -7], max: [6.5, 14, 7] },
        { name: 'COL_Fin', min: [-1.55, 3.2, 7], max: [-1.05, 15.2, 7.9] },
        { name: 'COL_StairTower', min: [-5.9, 14, -6.6], max: [-3.1, 16.8, -3.6] },
      ],
    },
    sockets: {
      socket_entrance: [-1.3, 0, 8.4],
      socket_roof: [1.5, 14, 0],
      socket_roof_door: [-2.7, 14, -5],
    },
  },
  oc_bank_harbour_mutual_01: {
    id: 'oc_bank_harbour_mutual_01',
    url: '/assets/buildings/oc_bank_harbour_mutual_01.glb',
    bounds: { min: [-8.15, 0, -6], max: [8.15, 11, 7.6] },
    collision: {
      boxes: [
        { name: 'COL_Body', min: [-7.8, 0, -5.8], max: [7.8, 10.8, 5.8] },
        { name: 'COL_ATM', min: [2.8, 0, 3.35], max: [4, 1.8, 4.05] },
      ],
    },
    poses: { Door_Entrance_L_OpenClose: 1.05, Door_Entrance_R_OpenClose: 1.05 },
    sockets: {
      socket_atm: [3.4, 0, 4.8],
      socket_entrance: [0, 0, 6.8],
    },
  },
  oc_hotel_flamingo_01: {
    id: 'oc_hotel_flamingo_01',
    url: '/assets/buildings/oc_hotel_flamingo_01.glb',
    bounds: { min: [-11, 0, -8], max: [11, 22, 8.5] },
    collision: {
      boxes: [{ name: 'COL_Body', min: [-10.5, 0, -7.5], max: [10.5, 21.5, 7.5] }],
    },
  },
  oc_mendez_garage_01: {
    id: 'oc_mendez_garage_01',
    url: '/assets/buildings/oc_mendez_garage_01.glb',
    bounds: { min: [-9, 0, -7], max: [9, 6.5, 7] },
    collision: {
      boxes: [{ name: 'COL_Body', min: [-8.6, 0, -6.5], max: [8.6, 6.2, 6.5] }],
    },
    poses: { BayDoor_1_OpenClose: 1.05, BayDoor_2_OpenClose: 1.05, OfficeDoor_OpenClose: 1.05 },
  },
  oc_shop_row_01: {
    id: 'oc_shop_row_01',
    url: '/assets/buildings/oc_shop_row_01.glb',
    bounds: { min: [-12, 0, -6], max: [12, 8, 6] },
    collision: {
      boxes: [{ name: 'COL_Body', min: [-11.5, 0, -5.5], max: [11.5, 7.6, 5.5] }],
    },
  },
  oc_petrol_forecourt_01: {
    id: 'oc_petrol_forecourt_01',
    url: '/assets/props/oc_petrol_forecourt_01.glb',
    bounds: { min: [-9, 0, -7], max: [9, 5.5, 7] },
    collision: {
      boxes: [
        { name: 'COL_Kiosk', min: [-8.5, 0, -6.2], max: [-3.5, 4.2, -1.5] },
        { name: 'COL_PumpA', min: [-0.8, 0, -1.2], max: [0.8, 2.2, 1.2] },
        { name: 'COL_PumpB', min: [3.2, 0, -1.2], max: [4.8, 2.2, 1.2] },
      ],
    },
  },
  oc_parking_01: {
    id: 'oc_parking_01',
    url: '/assets/props/oc_parking_01.glb',
    bounds: { min: [-14, 0, -10], max: [14, 0.3, 10] },
    collision: { boxes: [{ name: 'COL_Lot', min: [-14, 0, -10], max: [14, 0.14, 10], step: true }] },
  },
  oc_plaza_01: {
    id: 'oc_plaza_01',
    url: '/assets/props/oc_plaza_01.glb',
    bounds: { min: [-12, 0, -12], max: [12, 0.4, 12] },
    collision: { boxes: [{ name: 'COL_Plaza', min: [-12, 0, -12], max: [12, 0.15, 12], step: true }] },
  },
  oc_road_junction_01: {
    id: 'oc_road_junction_01',
    url: '/assets/props/oc_road_junction_01.glb',
    bounds: { min: [-6.5, 0, -6.5], max: [6.5, 0.2, 6.5] },
    collision: { boxes: [{ name: 'COL_Road', min: [-6.5, 0, -6.5], max: [6.5, 0.12, 6.5], step: true }] },
  },
  oc_road_crossing_01: {
    id: 'oc_road_crossing_01',
    url: '/assets/props/oc_road_crossing_01.glb',
    bounds: { min: [-6.5, 0, -6.5], max: [6.5, 0.2, 6.5] },
    collision: { boxes: [{ name: 'COL_Road', min: [-6.5, 0, -6.5], max: [6.5, 0.12, 6.5], step: true }] },
  },
  oc_road_straight_01: {
    id: 'oc_road_straight_01',
    url: '/assets/props/oc_road_straight_01.glb',
    bounds: { min: [-6.5, 0, -6.5], max: [6.5, 0.2, 6.5] },
    collision: { boxes: [{ name: 'COL_Road', min: [-6.5, 0, -6.5], max: [6.5, 0.12, 6.5], step: true }] },
  },
  oc_lamp_01: {
    id: 'oc_lamp_01',
    url: '/assets/props/oc_lamp_01.glb',
    bounds: { min: [-0.6, 0, -0.6], max: [0.6, 5.8, 0.6] },
    collision: { boxes: [{ name: 'COL_Lamp', min: [-0.25, 0, -0.25], max: [0.25, 5.5, 0.25] }] },
  },
  oc_palm_01: {
    id: 'oc_palm_01',
    url: '/assets/props/oc_palm_01.glb',
    bounds: { min: [-2.2, 0, -2.2], max: [2.2, 8.5, 2.2] },
    collision: { boxes: [{ name: 'COL_Palm', min: [-0.35, 0, -0.35], max: [0.35, 6.5, 0.35] }] },
  },
  oc_bench_01: {
    id: 'oc_bench_01',
    url: '/assets/props/oc_bench_01.glb',
    bounds: { min: [-1.1, 0, -0.5], max: [1.1, 1.0, 0.5] },
    collision: { boxes: [{ name: 'COL_Bench', min: [-1.0, 0, -0.45], max: [1.0, 0.9, 0.45] }] },
  },
  oc_bin_01: {
    id: 'oc_bin_01',
    url: '/assets/props/oc_bin_01.glb',
    bounds: { min: [-0.4, 0, -0.4], max: [0.4, 1.1, 0.4] },
    collision: { boxes: [{ name: 'COL_Bin', min: [-0.35, 0, -0.35], max: [0.35, 1.0, 0.35] }] },
  },
  oc_sign_01: {
    id: 'oc_sign_01',
    url: '/assets/props/oc_sign_01.glb',
    bounds: { min: [-0.5, 0, -0.5], max: [0.5, 2.6, 0.5] },
    collision: { boxes: [{ name: 'COL_Sign', min: [-0.2, 0, -0.2], max: [0.2, 2.5, 0.2] }] },
  },
  oc_bollard_01: {
    id: 'oc_bollard_01',
    url: '/assets/props/oc_bollard_01.glb',
    bounds: { min: [-0.25, 0, -0.25], max: [0.25, 1.0, 0.25] },
    collision: { boxes: [{ name: 'COL_Bollard', min: [-0.2, 0, -0.2], max: [0.2, 0.95, 0.2] }] },
  },
  oc_fountain_01: {
    id: 'oc_fountain_01',
    url: '/assets/props/oc_fountain_01.glb',
    bounds: { min: [-4.2, 0, -4.2], max: [4.2, 3.2, 4.2] },
    collision: { boxes: [{ name: 'COL_Fountain', min: [-3.8, 0, -3.8], max: [3.8, 2.4, 3.8] }] },
  },
};

export function getAuthoredPlacements(): AuthoredPlacement[] {
  const rows: AuthoredPlacement[] = [];
  const add = (
    id: string,
    assetId: string,
    x: number,
    z: number,
    rotationY = 0,
    extra: Partial<AuthoredPlacement> = {}
  ) => rows.push({ id, assetId, position: [x, 0.24, z], rotationY, ...extra });

  add('flamingo-hotel', 'oc_hotel_flamingo_01', 114, -43, Math.PI);
  add('marina-shops', 'oc_shop_row_01', 190, -48, Math.PI);
  add('harbour-bank', 'oc_bank_harbour_mutual_01', 104, 26, Math.PI);
  add('marina-apartments', 'oc_apartments_01', 130, 47, Math.PI);
  add('mendez-garage', 'oc_mendez_garage_01', 185, 43, Math.PI);
  add('marina-forecourt', 'oc_petrol_forecourt_01', 190, -21, 0);
  add('flamingo-parking', 'oc_parking_01', 113, -19.5, 0, { scale: [0.8, 1, 0.5] });
  add('harbour-plaza', 'oc_plaza_01', 103, 53, Math.PI / 2, { scale: [0.75, 1, 0.8] });

  const widthScale = ROAD / 12;
  add('flamingo-crossroads', 'oc_road_junction_01', 152, 0, 0, {
    position: [152, 0.135, 0],
    scale: [widthScale, 1, widthScale],
    road: true,
  });
  for (const [arm, dx, dz, yaw] of [
    ['north', 0, -1, 0],
    ['south', 0, 1, 0],
    ['east', 1, 0, Math.PI / 2],
    ['west', -1, 0, Math.PI / 2],
  ] as const) {
    for (let i = 0; i < 4; i++) {
      const distance = 12 + 6.5 + i * 13;
      const x = 152 + dx * distance;
      const z = dz * distance;
      add(
        `flamingo-road-${arm}-${i}`,
        i === 0 ? 'oc_road_crossing_01' : 'oc_road_straight_01',
        x,
        z,
        yaw,
        { position: [x, 0.135, z], scale: [widthScale, 1, 13 / 12], road: true }
      );
    }
  }

  for (const [i, x, z] of [
    [0, 138, -25],
    [1, 166, -25],
    [2, 138, 25],
    [3, 166, 25],
    [4, 126, -64],
    [5, 204, -62],
  ] as const) {
    add(`flamingo-lamp-${i}`, 'oc_lamp_01', x, z, x < 152 ? -Math.PI / 2 : Math.PI / 2);
  }
  for (const [i, x, z] of [
    [0, 135, -58],
    [1, 166.8, -58],
    [2, 213, -58],
    [3, 138, 60],
    [4, 211, 59],
  ] as const) {
    add(`flamingo-palm-${i}`, 'oc_palm_01', x, z);
  }
  add('bank-bench', 'oc_bench_01', 94, 37, Math.PI / 2);
  add('bank-bin', 'oc_bin_01', 94, 39, 0);
  add('bank-sign', 'oc_sign_01', 94, 16, 0);
  add('bank-bollard-l', 'oc_bollard_01', 101, 15, 0);
  add('bank-bollard-r', 'oc_bollard_01', 107, 15, 0);
  add('plaza-fountain', 'oc_fountain_01', 119, 61, 0);
  return rows;
}

export interface VehiclePanelDef {
  node: string;
  axis: 'x' | 'y' | 'z';
  angle: number;
}

export interface VehicleDef {
  id: string;
  name: string;
  url: string;
  bike?: boolean;
  heli?: boolean;
  police?: boolean;
  wheels: string[];
  wheelRadius: number;
  steering?: string;
  lean?: string;
  panels: Record<string, VehiclePanelDef>;
  paintMaterial: string;
  headlightMaterial: string;
  tailMaterial: string;
  emergencyLights?: string[];
  maxSpeed: number;
  accel: number;
  turnRate: number;
  mass: number;
  defaultColor: string;
}

export const VEHICLE_DEFS: Record<string, VehicleDef> = {
  exotic: {
    id: 'exotic',
    name: 'Apex GT',
    url: '/assets/vehicles/oc_exotic_01.glb',
    wheels: ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'],
    wheelRadius: 0.35,
    panels: {
      Door_FL: { node: 'Door_FL', axis: 'y', angle: 1.08 },
      Door_FR: { node: 'Door_FR', axis: 'y', angle: -1.08 },
      Hood: { node: 'Hood', axis: 'x', angle: -1.12 },
      Trunk: { node: 'Trunk', axis: 'x', angle: 1.2 },
    },
    paintMaterial: 'OC_Paint_Body',
    headlightMaterial: 'OC_Headlight_Emission',
    tailMaterial: 'OC_Lamp_Red',
    maxSpeed: 56,
    accel: 32,
    turnRate: 2.45,
    mass: 1.25,
    defaultColor: '#e03e2f',
  },
  sedan: {
    id: 'sedan',
    name: 'Harbour Sedan',
    url: '/assets/vehicles/oc_sedan_01.glb',
    wheels: ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'],
    wheelRadius: 0.355,
    panels: {
      Door_FL: { node: 'Door_FL', axis: 'y', angle: 1.08 },
      Door_FR: { node: 'Door_FR', axis: 'y', angle: -1.08 },
      Door_RL: { node: 'Door_RL', axis: 'y', angle: 1.08 },
      Door_RR: { node: 'Door_RR', axis: 'y', angle: -1.08 },
      Hood: { node: 'Hood', axis: 'x', angle: -1.12 },
      Trunk: { node: 'Trunk', axis: 'x', angle: 1.2 },
    },
    paintMaterial: 'OC_Paint_Petrol',
    headlightMaterial: 'OC_Headlight_Emission',
    tailMaterial: 'OC_Lamp_Red',
    maxSpeed: 42,
    accel: 22,
    turnRate: 2.2,
    mass: 1.4,
    defaultColor: '#296c82',
  },
  hatch: {
    id: 'hatch',
    name: 'Vireo Compact',
    url: '/assets/vehicles/oc_hatch_01.glb',
    wheels: ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'],
    wheelRadius: 0.315,
    panels: {
      Door_FL: { node: 'Door_FL', axis: 'y', angle: 1.12 },
      Door_FR: { node: 'Door_FR', axis: 'y', angle: -1.12 },
      Hood: { node: 'Hood', axis: 'x', angle: -1.12 },
      Trunk: { node: 'Trunk', axis: 'x', angle: 1.18 },
    },
    paintMaterial: 'OC_Vireo_Paint',
    headlightMaterial: 'OC_Vireo_Headlight',
    tailMaterial: 'OC_Vireo_Tail',
    maxSpeed: 38,
    accel: 24,
    turnRate: 2.55,
    mass: 1.0,
    defaultColor: '#f5b041',
  },
  scooter: {
    id: 'scooter',
    name: 'Coast Scooter',
    url: '/assets/vehicles/oc_scooter_01.glb',
    bike: true,
    wheels: ['Wheel_F', 'Wheel_R'],
    wheelRadius: 0.27,
    steering: 'Steering',
    lean: 'Lean',
    panels: {
      Seat: { node: 'Seat', axis: 'x', angle: 1.15 },
      Stand: { node: 'Stand', axis: 'z', angle: -1.2 },
    },
    paintMaterial: 'OC_Paint_Body',
    headlightMaterial: 'OC_Headlight_Emission',
    tailMaterial: 'OC_Coast_Tail',
    maxSpeed: 32,
    accel: 20,
    turnRate: 3.1,
    mass: 0.45,
    defaultColor: '#48c9b0',
  },
  police: {
    id: 'police',
    name: 'OCPD Interceptor',
    url: '/assets/vehicles/oc_police_sedan_01.glb',
    police: true,
    wheels: ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'],
    wheelRadius: 0.355,
    panels: {
      Door_FL: { node: 'Door_FL', axis: 'y', angle: 1.08 },
      Door_FR: { node: 'Door_FR', axis: 'y', angle: -1.08 },
      Door_RL: { node: 'Door_RL', axis: 'y', angle: 1.08 },
      Door_RR: { node: 'Door_RR', axis: 'y', angle: -1.08 },
      Hood: { node: 'Hood', axis: 'x', angle: -1.12 },
      Trunk: { node: 'Trunk', axis: 'x', angle: 1.2 },
    },
    paintMaterial: 'OC_Paint_Police',
    headlightMaterial: 'OC_Headlight_Emission',
    tailMaterial: 'OC_Lamp_Red',
    emergencyLights: ['OC_Lightbar_Emission', 'OC_Lightbar_Emission_B'],
    maxSpeed: 48,
    accel: 27,
    turnRate: 2.35,
    mass: 1.5,
    defaultColor: '#1b263b',
  },
  heli: {
    id: 'heli',
    name: 'OCPD Air-1',
    url: '/assets/vehicles/oc_police_heli_01.glb',
    heli: true,
    police: true,
    wheels: [],
    wheelRadius: 0,
    panels: {},
    paintMaterial: 'OC_Paint_Police',
    headlightMaterial: 'OC_Searchlight_Emission',
    tailMaterial: 'OC_Lamp_Red',
    maxSpeed: 48,
    accel: 22,
    turnRate: 2.0,
    mass: 3.0,
    defaultColor: '#1d2d44',
  },
};

export interface CharacterPreset {
  key: 'weaver' | 'bolt' | 'brick';
  name: string;
  role: string;
  tagline: string;
  colors: { shirt: string; pants: string; skin: string; hair: string };
  speedMul: number;
  maxHealth: number;
  jumpMul: number;
  webReelMul: number;
  damageMul: number;
}

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    key: 'weaver',
    name: 'Kai · Weaver',
    role: 'All-Rounder',
    tagline: 'Balanced agility, precision web-swinging, and tactical marksmanship.',
    colors: { shirt: '#d62828', pants: '#1d3557', skin: '#c98e63', hair: '#1d1815' },
    speedMul: 1.0,
    maxHealth: 100,
    jumpMul: 1.0,
    webReelMul: 1.0,
    damageMul: 1.0,
  },
  {
    key: 'bolt',
    name: 'Kai · Bolt',
    role: 'Kinetic Runner',
    tagline: 'High-velocity sprint and extended grapple reach with lighter armor.',
    colors: { shirt: '#f59e0b', pants: '#1f2937', skin: '#8d5a3a', hair: '#111827' },
    speedMul: 1.24,
    maxHealth: 85,
    jumpMul: 1.16,
    webReelMul: 1.22,
    damageMul: 0.95,
  },
  {
    key: 'brick',
    name: 'Kai · Brick',
    role: 'Heavy Enforcer',
    tagline: 'Reinforced durability and heavy impact strikes built for street chases.',
    colors: { shirt: '#0f766e', pants: '#181f28', skin: '#6b4226', hair: '#27272a' },
    speedMul: 0.88,
    maxHealth: 150,
    jumpMul: 0.92,
    webReelMul: 0.88,
    damageMul: 1.45,
  },
];

export interface ContactDef {
  key: string;
  name: string;
  title: string;
  url: string;
  x: number;
  z: number;
  contractTitle: string;
  contractDesc: string;
  contractKind: 'race' | 'beacon' | 'delivery' | 'bounty';
  reward: number;
}

export const CONTACTS: ContactDef[] = [
  {
    key: 'rosa',
    name: 'Rosa Mendez',
    title: 'Mendez Garage Chief',
    url: '/assets/characters/oc_contact_rosa_01.glb',
    x: 175,
    z: 36,
    contractTitle: 'Harbour Circuit Run',
    contractDesc: 'Hit 5 street checkpoints around Flamingo District before time expires.',
    contractKind: 'race',
    reward: 1200,
  },
  {
    key: 'mercer',
    name: 'Mercer',
    title: 'Harbour Mutual Broker',
    url: '/assets/characters/oc_contact_mercer_01.glb',
    x: 104,
    z: 18,
    contractTitle: 'Vault Courier Drop',
    contractDesc: 'Deliver encrypted ledger packs across three downtown drop zones.',
    contractKind: 'delivery',
    reward: 1500,
  },
  {
    key: 'tessa',
    name: 'Tessa',
    title: 'Skyline Netrunner',
    url: '/assets/characters/oc_contact_tessa_01.glb',
    x: 123,
    z: -33,
    contractTitle: 'Spire Relay Hack',
    contractDesc: 'Web-swing or climb to 3 rooftop relay beacons high above the city.',
    contractKind: 'beacon',
    reward: 1800,
  },
  {
    key: 'rook',
    name: 'Rook',
    title: 'Street Tactician',
    url: '/assets/characters/oc_contact_rook_01.glb',
    x: 184,
    z: -41,
    contractTitle: 'Rogue Patrol Intercept',
    contractDesc: 'Neutralize 4 hostile syndicate enforcers patrolling the east piers.',
    contractKind: 'bounty',
    reward: 2000,
  },
  {
    key: 'celia',
    name: 'Celia',
    title: 'Flamingo Concierge',
    url: '/assets/characters/oc_contact_celia_01.glb',
    x: 114,
    z: -32,
    contractTitle: 'VIP Coastal Shuttle',
    contractDesc: 'Race from Flamingo Hotel to the East Marina Pier in record time.',
    contractKind: 'race',
    reward: 1100,
  },
  {
    key: 'dev',
    name: 'Dev',
    title: 'Nitro Technician',
    url: '/assets/characters/oc_contact_dev_01.glb',
    x: 183,
    z: -16,
    contractTitle: 'Forecourt Boost Sprint',
    contractDesc: 'Chain 4 high-speed checkpoints across the boulevard.',
    contractKind: 'race',
    reward: 1350,
  },
  {
    key: 'imani',
    name: 'Imani',
    title: 'Park Steward',
    url: '/assets/characters/oc_contact_imani_01.glb',
    x: 119,
    z: 54,
    contractTitle: 'Central Plaza Sweep',
    contractDesc: 'Clear 3 elevated security drones over Harbour Plaza.',
    contractKind: 'bounty',
    reward: 1600,
  },
  {
    key: 'leela',
    name: 'Leela',
    title: 'Transit Dispatch',
    url: '/assets/characters/oc_contact_leela_01.glb',
    x: 42,
    z: 18,
    contractTitle: 'Cross-Town Express',
    contractDesc: 'Deliver priority cargo from Downtown to the Stadium Concourse.',
    contractKind: 'delivery',
    reward: 1450,
  },
  {
    key: 'nora',
    name: 'Nora',
    title: 'Showroom Curator',
    url: '/assets/characters/oc_contact_nora_01.glb',
    x: blockCenter(7),
    z: blockCenter(6) + 15,
    contractTitle: 'Apex Test Drive',
    contractDesc: 'Push an exotic car through 5 city avenues at peak speed.',
    contractKind: 'race',
    reward: 1700,
  },
  {
    key: 'sal',
    name: 'Sal',
    title: 'Marina Dockhand',
    url: '/assets/characters/oc_contact_sal_01.glb',
    x: HALF + 16,
    z: 4,
    contractTitle: 'Seawall Recon',
    contractDesc: 'Reach 3 coastal watchtowers along the eastern waterfront.',
    contractKind: 'beacon',
    reward: 1400,
  },
  {
    key: 'dara',
    name: 'Dara',
    title: 'Stadium Promoter',
    url: '/assets/characters/oc_contact_dara_01.glb',
    x: blockCenter(10),
    z: blockCenter(3) - 22,
    contractTitle: 'Arena Showdown',
    contractDesc: 'Defeat 5 challenger enforcers inside the Stadium ring.',
    contractKind: 'bounty',
    reward: 2200,
  },
];

export const CHARACTER_GLBS: Record<string, string> = {
  kai: '/assets/characters/oc_kai_dena_01.glb',
  officer: '/assets/characters/oc_police_officer_01.glb',
  humanoid: '/assets/characters/oc_humanoid_base_01.glb',
  weapon: '/assets/props/oc_weapon_compact_01.glb',
  showroom: '/assets/buildings/oc_showroom_01.glb',
  nitroStation: '/assets/props/oc_nitro_station_01.glb',
};
