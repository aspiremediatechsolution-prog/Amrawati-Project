export type LayerKey = 'plots' | 'gh' | 'com' | 'mix' | 'pub' | 'green' | 'road';

export interface LayerMeta {
  key: LayerKey;
  label: string;
  area: string;
  color: string;
}

export interface PlotSizeSpec {
  color: string;
  width: number;
  depth: number;
  sizeLabel: string;
}

export type PlotCategory = 'A' | 'B' | 'C';

export interface RoadDef {
  points: ReadonlyArray<readonly [number, number]>;
  width: number;
  name: string;
  showLabel?: boolean;
}

export interface PlotPocketDef {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  category: PlotCategory;
  name: string;
}

export interface GroupHousingDef {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  floors: number;
  name: string;
  color?: string;
}

export interface BoxBlockDef {
  layer: LayerKey;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  height: number;
  color: string;
  yOffset: number;
  info: string;
}

export interface ParkDef {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  name: string;
}

export interface LabelDef {
  text: string;
  x: number;
  y: number;
  height: number;
}

export type CameraPresetKey = 'aerial' | 'top' | 'street';

export interface CameraPreset {
  key: CameraPresetKey;
  label: string;
  theta: number;
  phi: number;
  radius: number;
  target: readonly [number, number, number];
}

export interface BlockDetails {
  title: string;
  category: string;
  layer: LayerKey;
  area?: string;
  specs?: string;
  location?: string;
  features?: string;
  note?: string;
}

export interface DroneWaypoint {
  id: string;
  label: string;
  description: string;
  cameraPos: readonly [number, number, number];
  lookAt: readonly [number, number, number];
  fov: number;
}

export const LAYER_COLORS: Record<LayerKey, string> = {
  gh: '#9fb4c8',
  com: '#e08a2c',
  mix: '#8e6cb8',
  pub: '#d4506c',
  green: '#4f9a52',
  road: '#4a4f57',
  plots: '#e0bb80',
};

export const LAYERS: ReadonlyArray<LayerMeta> = [
  { key: 'plots', label: 'Plotted residential', area: '32.74 ac', color: LAYER_COLORS.plots },
  { key: 'gh', label: 'Group housing + EWS/LIG', area: '19.11 ac', color: LAYER_COLORS.gh },
  { key: 'com', label: 'Commercial', area: '7.50 ac', color: LAYER_COLORS.com },
  { key: 'mix', label: 'Mixed use', area: '6.73 ac', color: LAYER_COLORS.mix },
  { key: 'pub', label: 'Public / semi-public', area: '11.00 ac', color: LAYER_COLORS.pub },
  { key: 'green', label: 'Parks, green belt', area: '16.53 ac', color: LAYER_COLORS.green },
  { key: 'road', label: 'Roads', area: '16.46 ac', color: LAYER_COLORS.road },
];

export const PLOT_CATEGORIES: Record<PlotCategory, PlotSizeSpec> = {
  A: { color: '#f2e0b8', width: 7.6, depth: 12.2, sizeLabel: '~93 sq.m' },
  B: { color: '#e1bb80', width: 9.1, depth: 15.2, sizeLabel: '~116 to 167 sq.m' },
  C: { color: '#c98f5f', width: 12, depth: 21.3, sizeLabel: '~227 to 295 sq.m' },
};

export const PLOT_SIZE_LEGEND: ReadonlyArray<{ color: string; label: string }> = [
  { color: PLOT_CATEGORIES.A.color, label: `Plot ${PLOT_CATEGORIES.A.sizeLabel}` },
  { color: PLOT_CATEGORIES.B.color, label: `Plot ${PLOT_CATEGORIES.B.sizeLabel}` },
  { color: PLOT_CATEGORIES.C.color, label: `Plot ${PLOT_CATEGORIES.C.sizeLabel}` },
];

export const ROADS: ReadonlyArray<RoadDef> = [
  {
    points: [
      [255, 482],
      [800, 508],
      [870, 440],
      [1245, 432],
    ],
    width: 30,
    name: '30.00 m Master Plan Road',
    showLabel: true,
  },
  {
    points: [
      [255, 658],
      [880, 695],
      [1000, 640],
    ],
    width: 45,
    name: '45.00 m Master Plan Road',
    showLabel: true,
  },
  {
    points: [
      [440, 562],
      [800, 570],
      [1210, 582],
    ],
    width: 24,
    name: '24.0 m Proposed Road',
  },
  {
    points: [
      [895, 576],
      [895, 690],
    ],
    width: 30,
    name: '30.0 m Proposed Road',
  },
  {
    points: [
      [895, 380],
      [895, 576],
    ],
    width: 18,
    name: '18.0 m Wide Road',
  },
  {
    points: [
      [1045, 442],
      [1045, 578],
    ],
    width: 18,
    name: '18.0 m Wide Road (Sector-1)',
  },
  {
    points: [
      [800, 330],
      [800, 505],
    ],
    width: 12,
    name: '12.0 m Wide Road',
  },
  {
    points: [
      [500, 95],
      [800, 150],
      [800, 330],
    ],
    width: 12,
    name: '12.0 m Wide Road',
  },
  {
    points: [
      [262, 470],
      [500, 478],
      [800, 505],
    ],
    width: 12,
    name: '12.0 m Wide Road',
  },
];

export const ROUNDABOUT = {
  x: 895,
  y: 576,
  outerRadius: 30,
  innerRadius: 11,
  info: 'Chowk (roundabout)',
} as const;

export const PLOT_POCKETS: ReadonlyArray<PlotPocketDef> = [
  { x0: 560, y0: 110, x1: 790, y1: 255, category: 'A', name: 'Sector-4 plotted pocket' },
  { x0: 520, y0: 260, x1: 770, y1: 395, category: 'B', name: 'Sector-4 plotted pocket' },
  { x0: 590, y0: 405, x1: 790, y1: 500, category: 'B', name: 'Sector-3 plotted pocket' },
  { x0: 270, y0: 490, x1: 430, y1: 545, category: 'C', name: 'Sector-3 plotted pocket' },
  { x0: 360, y0: 595, x1: 440, y1: 640, category: 'A', name: 'Sector-2 plotted pocket' },
  { x0: 445, y0: 590, x1: 545, y1: 645, category: 'A', name: 'Sector-2 plotted pocket' },
];

export const GROUP_HOUSING_BLOCKS: ReadonlyArray<GroupHousingDef> = [
  { x0: 905, y0: 445, x1: 1035, y1: 535, floors: 10, name: 'Group Housing-2: 25,279.15 sq.m' },
  { x0: 1055, y0: 450, x1: 1225, y1: 545, floors: 9, name: 'Group Housing-3: 20,226.53 sq.m' },
  { x0: 785, y0: 495, x1: 885, y1: 570, floors: 12, name: 'Group Housing-1: 12,297.13 sq.m' },
  { x0: 1130, y0: 395, x1: 1188, y1: 432, floors: 6, name: 'Group Housing-4: 4,995.58 sq.m' },
  { x0: 1196, y0: 398, x1: 1236, y1: 428, floors: 5, name: 'Group Housing-5: 1,829.59 sq.m' },
  {
    x0: 260,
    y0: 600,
    x1: 350,
    y1: 635,
    floors: 7,
    name: 'Group Housing (EWS/LIG): 10,955.62 sq.m',
    color: '#c0a9d6',
  },
];

export const SPECIAL_BLOCKS: ReadonlyArray<BoxBlockDef> = [
  // Commercial
  {
    layer: 'com',
    x0: 1010,
    y0: 585,
    x1: 1220,
    y1: 665,
    height: 20,
    color: LAYER_COLORS.com,
    yOffset: 0.2,
    info: 'Commercial-1: 27,755 sq.m',
  },
  {
    layer: 'com',
    x0: 1060,
    y0: 600,
    x1: 1180,
    y1: 640,
    height: 18,
    color: '#f0a24a',
    yOffset: 20.2,
    info: 'Commercial-1: 27,755 sq.m',
  },
  // Mixed use
  {
    layer: 'mix',
    x0: 710,
    y0: 590,
    x1: 870,
    y1: 660,
    height: 24,
    color: LAYER_COLORS.mix,
    yOffset: 0.2,
    info: 'Mixed Use-1: 27,238 sq.m',
  },
  {
    layer: 'mix',
    x0: 730,
    y0: 600,
    x1: 800,
    y1: 640,
    height: 22,
    color: '#a98bd0',
    yOffset: 24.2,
    info: 'Mixed Use-1: 27,238 sq.m',
  },
  // Public / semi-public
  {
    layer: 'pub',
    x0: 560,
    y0: 590,
    x1: 630,
    y1: 648,
    height: 14,
    color: LAYER_COLORS.pub,
    yOffset: 0.2,
    info: 'Educational Facility-1',
  },
  {
    layer: 'pub',
    x0: 330,
    y0: 550,
    x1: 420,
    y1: 610,
    height: 14,
    color: LAYER_COLORS.pub,
    yOffset: 0.2,
    info: 'Educational Facility-2: 9,073 sq.m',
  },
  {
    layer: 'pub',
    x0: 560,
    y0: 505,
    x1: 630,
    y1: 545,
    height: 8,
    color: LAYER_COLORS.pub,
    yOffset: 0.2,
    info: 'Facility plot: 6,250 sq.m',
  },
  {
    layer: 'pub',
    x0: 520,
    y0: 418,
    x1: 580,
    y1: 452,
    height: 12,
    color: LAYER_COLORS.pub,
    yOffset: 0.2,
    info: 'Health Centre-1: 4,005 sq.m',
  },
  {
    layer: 'pub',
    x0: 690,
    y0: 335,
    x1: 750,
    y1: 365,
    height: 10,
    color: LAYER_COLORS.pub,
    yOffset: 0.2,
    info: 'Club / Community centre: 5,056 sq.m',
  },
  {
    layer: 'pub',
    x0: 655,
    y0: 575,
    x1: 688,
    y1: 600,
    height: 6,
    color: LAYER_COLORS.pub,
    yOffset: 0.2,
    info: 'STP',
  },
  {
    layer: 'pub',
    x0: 490,
    y0: 420,
    x1: 515,
    y1: 440,
    height: 8,
    color: LAYER_COLORS.pub,
    yOffset: 0.2,
    info: 'Police chowky',
  },
];

export const PARKS: ReadonlyArray<ParkDef> = [
  { x0: 790, y0: 445, x1: 880, y1: 490, name: 'Open Space-24 / 25' },
  { x0: 345, y0: 548, x1: 425, y1: 575, name: 'Open Space-38 (1,599.28 sq.m)' },
  { x0: 640, y0: 508, x1: 740, y1: 548, name: 'Open Space-21 / 22' },
  { x0: 1060, y0: 560, x1: 1240, y1: 572, name: 'Green Belt (Total 5,531.78 sq.m)' },
  { x0: 915, y0: 436, x1: 1230, y1: 446, name: 'Green Belt-1 / 2 / 3 (30 m Road Edge)' },
];

export const LANDMARK_LABELS: ReadonlyArray<LabelDef> = [
  { text: 'Group Housing-2', x: 970, y: 490, height: 48 },
  { text: 'Group Housing-3', x: 1140, y: 497, height: 45 },
  { text: 'Group Housing-1', x: 835, y: 532, height: 50 },
  { text: 'Group Housing-4 & 5', x: 1185, y: 412, height: 32 },
  { text: 'Commercial-1', x: 1115, y: 625, height: 40 },
  { text: 'Commercial-2', x: 775, y: 362, height: 22 },
  { text: 'Mixed Use-1', x: 790, y: 625, height: 50 },
  { text: 'EWS/LIG housing', x: 305, y: 617, height: 30 },
  { text: 'Edu. Facility-2', x: 375, y: 580, height: 26 },
  { text: 'Edu. Facility-1', x: 595, y: 619, height: 24 },
  { text: 'Health Centre-1', x: 550, y: 435, height: 24 },
  { text: 'Sector-4', x: 675, y: 185, height: 22 },
  { text: 'Sector-3', x: 690, y: 450, height: 22 },
  { text: 'Sector-2', x: 495, y: 618, height: 20 },
  { text: 'Sector-1', x: 1050, y: 515, height: 24 },
];

export const CAMERA_PRESETS: Record<CameraPresetKey, CameraPreset> = {
  aerial: {
    key: 'aerial',
    label: 'Aerial',
    theta: 1.45,
    phi: 1.0,
    radius: 1100,
    target: [0, 0, 0],
  },
  top: {
    key: 'top',
    label: 'Top View',
    theta: 1.5708,
    phi: 0.14,
    radius: 1300,
    target: [0, 0, 0],
  },
  street: {
    key: 'street',
    label: 'Street Level',
    theta: 1.9,
    phi: 1.42,
    radius: 260,
    target: [-80, 0, 90],
  },
};

// 10 choreographed cinematic drone shots across the entire 115-acre township
// World coordinates use toWorld(x, y) = [x - 750, y - 390]
export const DRONE_WAYPOINTS: ReadonlyArray<DroneWaypoint> = [
  {
    id: 'entrance-reveal',
    label: 'Grand Boulevard Reveal',
    description: 'Low sweep over the 45.00 m Master Plan Entrance Portal',
    cameraPos: [-630, 36, 305],
    lookAt: [-430, 12, 245],
    fov: 46,
  },
  {
    id: 'ews-campus',
    label: 'EWS/LIG & School Campus',
    description: 'Gliding past Group Housing (EWS/LIG), Open Space-38 & Edu. Facility-2',
    cameraPos: [-475, 58, 315],
    lookAt: [-390, 12, 195],
    fov: 42,
  },
  {
    id: 'mixed-use-rise',
    label: 'Mixed Use-1 Tower Rise',
    description: 'Rising architectural crane pass along Mixed Use-1 retail & tower',
    cameraPos: [-95, 42, 330],
    lookAt: [35, 26, 232],
    fov: 39,
  },
  {
    id: 'chowk-orbit',
    label: 'Central Chowk Fountain',
    description: 'Low banking sweep around the Chowk roundabout & fountain monument',
    cameraPos: [72, 34, 248],
    lookAt: [145, 7, 186],
    fov: 44,
  },
  {
    id: 'commercial-glide',
    label: 'Commercial-1 Skyline',
    description: 'Wide pass across the 27,755 sq.m Commercial-1 podium & glass tower',
    cameraPos: [475, 62, 335],
    lookAt: [365, 22, 232],
    fov: 40,
  },
  {
    id: 'gh-pools',
    label: 'Group Housing & Pools',
    description: 'Weaving past Group Housing-1, 2 & 3 towers and courtyard pools',
    cameraPos: [445, 92, 65],
    lookAt: [235, 22, 112],
    fov: 42,
  },
  {
    id: 'gh-4-5-curve',
    label: '30 m Road Curve & GH-4/5',
    description: 'Sweeping along the 30.00 m Master Plan Road, Green Belt & GH-4/5',
    cameraPos: [520, 68, -75],
    lookAt: [435, 14, 24],
    fov: 43,
  },
  {
    id: 'sector4-club',
    label: 'Sector-4 Villas & Club',
    description: 'Flying over Sector-4 residential plots, Commercial-2 & Community Club',
    cameraPos: [75, 86, -245],
    lookAt: [-65, 10, -110],
    fov: 44,
  },
  {
    id: 'civic-spine',
    label: 'Health & Civic Spine',
    description: 'Gliding across Health Centre-1, Police Chowky & Educational Facility-1',
    cameraPos: [-285, 64, -35],
    lookAt: [-170, 10, 65],
    fov: 41,
  },
  {
    id: 'hero-panorama',
    label: '115-Acre Hero Panorama',
    description: 'High sweeping overview showcasing the entire Amravati Township',
    cameraPos: [-120, 265, 580],
    lookAt: [40, 10, 60],
    fov: 48,
  },
];
