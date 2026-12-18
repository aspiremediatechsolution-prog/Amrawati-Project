import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  GROUP_HOUSING_BLOCKS,
  LANDMARK_LABELS,
  LAYERS,
  PARKS,
  PLOT_CATEGORIES,
  PLOT_POCKETS,
  ROADS,
  ROUNDABOUT,
  type BlockDetails,
  type LayerKey,
} from '../data/townshipData';
import {
  createProceduralTextureRegistry,
  type FacadeTextureSet,
} from './proceduralTextures';

export interface ProjectedLabelAnchor {
  id: string;
  text: string;
  position: THREE.Vector3;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  layer: LayerKey;
}

export interface BuiltTownshipScene {
  scene: THREE.Scene;
  layers: Record<LayerKey, THREE.Group>;
  labels: ProjectedLabelAnchor[];
  colliders: ColliderBox[];
  setTimeOfDay: (hour: number) => void;
  updateEnvironment: (elapsedSec: number, reduceMotion: boolean) => void;
  dispose: () => void;
}

interface AnimatedCar {
  ax: number;
  az: number;
  dx: number;
  dz: number;
  len: number;
  yaw: number;
  speed: number;
  phase: number;
}

interface AnimatedPedestrian {
  ax: number;
  az: number;
  dx: number;
  dz: number;
  len: number;
  yBase: number;
  speed: number;
  phase: number;
  pingPong: boolean;
}

interface FlyingBird {
  cx: number;
  cz: number;
  cy: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  flapSpeed: number;
  scale: number;
}

const toWorld = (x: number, y: number): [number, number] => [x - 750, y - 390];

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scaleBoxSideUVs(
  geo: THREE.BoxGeometry,
  uRepeatX: number,
  uRepeatZ: number,
  vRepeatY: number,
): THREE.BoxGeometry {
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const nz = Math.abs(norm.getZ(i));
    if (nx > 0.5) {
      uv.setXY(i, uv.getX(i) * uRepeatZ, uv.getY(i) * vRepeatY);
    } else if (nz > 0.5) {
      uv.setXY(i, uv.getX(i) * uRepeatX, uv.getY(i) * vRepeatY);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function createRadialGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255, 224, 158, 0.95)');
    grad.addColorStop(0.35, 'rgba(255, 200, 110, 0.45)');
    grad.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createHeadlightBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Forward cone along +X (u: 0 -> 1)
    const grad = ctx.createLinearGradient(0, 64, 256, 64);
    grad.addColorStop(0, 'rgba(255, 246, 205, 0.92)');
    grad.addColorStop(0.28, 'rgba(255, 238, 180, 0.5)');
    grad.addColorStop(1, 'rgba(255, 225, 150, 0)');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, 42);
    ctx.lineTo(256, 4);
    ctx.lineTo(256, 124);
    ctx.lineTo(0, 86);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTailGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0, 'rgba(255, 55, 40, 0.85)');
    grad.addColorStop(0.45, 'rgba(255, 35, 25, 0.35)');
    grad.addColorStop(1, 'rgba(255, 20, 15, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSkyShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color('#3b73b8') },
      uHorizon: { value: new THREE.Color('#d7e8f2') },
      uGround: { value: new THREE.Color('#7f9471') },
      uSunDir: { value: new THREE.Vector3(-0.38, 0.72, 0.58).normalize() },
      uSunColor: { value: new THREE.Color('#fff5dc') },
      uSunStrength: { value: 1.0 },
      uMoonDir: { value: new THREE.Vector3(0.42, 0.52, -0.58).normalize() },
      uMoonStrength: { value: 0.0 },
      uStarStrength: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      uniform vec3 uMoonDir;
      uniform float uMoonStrength;
      uniform float uStarStrength;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55))
          : mix(uHorizon, uGround, clamp(-h * 3.5, 0.0, 1.0));

        // Night starfield
        if (uStarStrength > 0.01 && h > 0.02) {
          vec2 starGrid = floor(dir.xz / (h + 0.35) * 140.0);
          float s = hash21(starGrid);
          if (s > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + s * 100.0);
            col += vec3(0.92, 0.95, 1.0) * twinkle * uStarStrength * smoothstep(0.02, 0.25, h);
          }
        }

        // Sun disc + atmospheric Mie halo
        vec3 sunDir = normalize(uSunDir);
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += uSunColor * (pow(sunAmt, 10.0) * 0.24 + pow(sunAmt, 260.0) * 1.15) * uSunStrength;

        // Moon disc + subtle halo
        if (uMoonStrength > 0.01) {
          vec3 moonDir = normalize(uMoonDir);
          float moonAmt = max(dot(dir, moonDir), 0.0);
          float moonDisc = smoothstep(0.9992, 0.9995, moonAmt);
          float moonHalo = pow(moonAmt, 36.0) * 0.16;
          col += vec3(0.84, 0.9, 1.0) * (moonDisc * 1.1 + moonHalo) * uMoonStrength;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function generateOutdoorEnvMap(
  renderer: THREE.WebGLRenderer,
  configure: (mat: THREE.ShaderMaterial) => void,
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(100, 24, 16);
  const mat = createSkyShaderMaterial();
  configure(mat);
  envScene.add(new THREE.Mesh(geo, mat));
  const rt = pmrem.fromScene(envScene, 0.03);
  geo.dispose();
  mat.dispose();
  pmrem.dispose();
  return rt;
}

function createTreeCrownGeometry(): THREE.BufferGeometry {
  const s1 = new THREE.IcosahedronGeometry(3.4, 1);
  s1.translate(0, 5.4, 0);
  const s2 = new THREE.IcosahedronGeometry(2.6, 1);
  s2.translate(-1.5, 4.4, 1.1);
  const s3 = new THREE.IcosahedronGeometry(2.5, 1);
  s3.translate(1.5, 4.5, -0.9);
  const s4 = new THREE.IcosahedronGeometry(2.2, 1);
  s4.translate(0.3, 6.7, 0.4);
  const merged = mergeGeometries([s1, s2, s3, s4]);
  s1.dispose();
  s2.dispose();
  s3.dispose();
  s4.dispose();
  return merged;
}

function createTallTreeCrownGeometry(): THREE.BufferGeometry {
  const s1 = new THREE.IcosahedronGeometry(1.9, 1);
  s1.scale(1, 2.3, 1);
  s1.translate(0, 6.2, 0);
  const s2 = new THREE.IcosahedronGeometry(1.4, 1);
  s2.scale(1, 1.8, 1);
  s2.translate(0.5, 8.2, -0.4);
  const merged = mergeGeometries([s1, s2]);
  s1.dispose();
  s2.dispose();
  return merged;
}

function sqmToAcresNote(sqm: number): string {
  return `~${(sqm / 4046.856).toFixed(2)} ac`;
}

export function buildTownshipScene(renderer: THREE.WebGLRenderer): BuiltTownshipScene {
  const scene = new THREE.Scene();
  const textures = createProceduralTextureRegistry();
  const lampGlowTex = createRadialGlowTexture();
  const headlightBeamTex = createHeadlightBeamTexture();
  const tailGlowTex = createTailGlowTexture();

  // Pre-baked environment reflections for Day, Golden Hour, and Night
  const dayEnvRT = generateOutdoorEnvMap(renderer, (mat) => {
    mat.uniforms.uZenith.value.set('#3b73b8');
    mat.uniforms.uHorizon.value.set('#d7e8f2');
    mat.uniforms.uGround.value.set('#7f9471');
  });
  const goldenEnvRT = generateOutdoorEnvMap(renderer, (mat) => {
    mat.uniforms.uZenith.value.set('#273e69');
    mat.uniforms.uHorizon.value.set('#f3a871');
    mat.uniforms.uGround.value.set('#555342');
    mat.uniforms.uSunDir.value.set(-0.76, 0.22, 0.61).normalize();
    mat.uniforms.uSunColor.value.set('#ffaa58');
  });
  const nightEnvRT = generateOutdoorEnvMap(renderer, (mat) => {
    mat.uniforms.uZenith.value.set('#081020');
    mat.uniforms.uHorizon.value.set('#18243b');
    mat.uniforms.uGround.value.set('#141c18');
    mat.uniforms.uSunStrength.value = 0;
    mat.uniforms.uMoonStrength.value = 1;
    mat.uniforms.uStarStrength.value = 1;
  });

  scene.environment = dayEnvRT.texture;
  scene.environmentIntensity = 0.72;

  const fog = new THREE.FogExp2('#d7e8f2', 0.00024);
  scene.fog = fog;

  const skyGeo = new THREE.SphereGeometry(3800, 36, 24);
  const skyMat = createSkyShaderMaterial();
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  const hemiLight = new THREE.HemisphereLight('#d4ecff', '#5d734f', 1.1);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff2d6', 2.45);
  sunLight.position.set(-340, 520, 440);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.025;
  sunLight.shadow.camera.left = -720;
  sunLight.shadow.camera.right = 720;
  sunLight.shadow.camera.top = 560;
  sunLight.shadow.camera.bottom = -560;
  sunLight.shadow.camera.near = 60;
  sunLight.shadow.camera.far = 1900;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight('#b7d5ff', 0.48);
  fillLight.position.set(420, 260, -340);
  scene.add(fillLight);

  const layers = {} as Record<LayerKey, THREE.Group>;
  for (const { key } of LAYERS) {
    const group = new THREE.Group();
    group.name = key;
    layers[key] = group;
    scene.add(group);
  }
  const surroundingsGroup = new THREE.Group();
  surroundingsGroup.name = 'surroundings';
  scene.add(surroundingsGroup);

  const geometries: THREE.BufferGeometry[] = [skyGeo];
  const materials: THREE.Material[] = [skyMat];
  const extraTextures: THREE.Texture[] = [lampGlowTex, headlightBeamTex, tailGlowTex];
  const stdMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const facadeMaterials: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geometries.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    materials.push(mat);
    return mat;
  };

  const getStdMat = (
    key: string,
    params: THREE.MeshStandardMaterialParameters,
  ): THREE.MeshStandardMaterial => {
    let mat = stdMatCache.get(key);
    if (!mat) {
      mat = trackMat(new THREE.MeshStandardMaterial(params));
      stdMatCache.set(key, mat);
    }
    return mat;
  };

  const createFacadeMat = (
    facade: FacadeTextureSet,
    opts?: { metalness?: number; bumpScale?: number; tint?: string },
  ): THREE.MeshStandardMaterial => {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: opts?.tint ?? '#ffffff',
        map: facade.map,
        roughnessMap: facade.roughnessMap,
        roughness: 1.0,
        metalness: opts?.metalness ?? 0.18,
        bumpMap: facade.bumpMap,
        bumpScale: opts?.bumpScale ?? 0.35,
        emissive: new THREE.Color('#ffcf84'),
        emissiveMap: facade.emissiveMap,
        emissiveIntensity: 0.14,
      }),
    );
    facadeMaterials.push(mat);
    return mat;
  };

  const concreteMat = getStdMat('concrete', {
    color: '#d8d3c9',
    roughness: 0.88,
    metalness: 0.04,
  });
  const darkConcreteMat = getStdMat('darkConcrete', {
    color: '#8c8a84',
    roughness: 0.9,
    metalness: 0.05,
  });
  const curbMat = getStdMat('curb', {
    color: '#c2bcb0',
    roughness: 0.88,
    metalness: 0.04,
  });
  const boundaryWallMat = getStdMat('boundaryWall', {
    color: '#dcd4c4',
    roughness: 0.9,
    metalness: 0.02,
  });
  const pavingMat = getStdMat('paving', {
    map: textures.pavingMap,
    roughness: 0.9,
    metalness: 0.02,
  });
  const roofMat = getStdMat('roof', {
    map: textures.roofMap,
    roughness: 0.9,
    metalness: 0.05,
  });
  const asphaltMat = getStdMat('asphalt', {
    map: textures.asphaltMap,
    bumpMap: textures.asphaltBumpMap,
    bumpScale: 0.18,
    roughness: 0.84,
    metalness: 0.04,
  });
  const roadStripeMat = getStdMat('roadStripe', {
    color: '#ece8d8',
    roughness: 0.72,
    metalness: 0.02,
  });
  const medianGrassMat = getStdMat('medianGrass', {
    color: '#5a944d',
    roughness: 0.92,
    metalness: 0.0,
  });
  const balconyGlassMat = getStdMat('balconyGlass', {
    color: '#486e82',
    roughness: 0.1,
    metalness: 0.5,
    transparent: true,
    opacity: 0.78,
  });
  const solarPanelMat = getStdMat('solar', {
    color: '#1f3652',
    roughness: 0.22,
    metalness: 0.65,
  });
  const canopyMetalMat = getStdMat('canopyMetal', {
    color: '#475058',
    roughness: 0.35,
    metalness: 0.6,
  });
  const woodMat = getStdMat('wood', {
    color: '#7d563c',
    roughness: 0.82,
    metalness: 0.04,
  });
  const waterTankMat = getStdMat('waterTank', {
    color: '#1f2833',
    roughness: 0.45,
    metalness: 0.08,
  });
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2e8fa3',
      normalMap: textures.waterNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      emissive: new THREE.Color('#196b7d'),
      emissiveIntensity: 0,
      roughness: 0.07,
      metalness: 0.35,
    }),
  );
  const fountainJetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#dcf5ff',
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const terracottaMat = getStdMat('terracotta', {
    color: '#b86a52',
    roughness: 0.82,
    metalness: 0.05,
  });
  const lampHeadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fff5da',
      emissive: new THREE.Color('#ffda96'),
      emissiveIntensity: 0.4,
      roughness: 0.3,
    }),
  );
  const lampPoolMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: lampGlowTex,
      color: '#ffcf7d',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fffbe8',
      emissive: new THREE.Color('#fff4cc'),
      emissiveIntensity: 0,
      roughness: 0.15,
    }),
  );
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ff4238',
      emissive: new THREE.Color('#ff261b'),
      emissiveIntensity: 0,
      roughness: 0.2,
    }),
  );
  const carBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: headlightBeamTex,
      color: '#fff2c8',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const carTailGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tailGlowTex,
      color: '#ff4033',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const lobbyGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffe5ba',
      emissive: new THREE.Color('#ffca78'),
      emissiveIntensity: 0,
      roughness: 0.3,
    }),
  );
  const commercialCrownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#526270',
      emissive: new THREE.Color('#ffd38c'),
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.55,
    }),
  );
  const horizonGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffcf86',
      emissive: new THREE.Color('#ffc46b'),
      emissiveIntensity: 0,
      roughness: 0.5,
    }),
  );

  const towerFacadeMat = createFacadeMat(textures.towerFacade, { metalness: 0.22, bumpScale: 0.4 });
  const ewsFacadeMat = createFacadeMat(textures.ewsFacade, { metalness: 0.15, bumpScale: 0.35 });
  const commercialFacadeMat = createFacadeMat(textures.commercialFacade, {
    metalness: 0.52,
    bumpScale: 0.45,
  });
  const mixedFacadeMat = createFacadeMat(textures.mixedFacade, { metalness: 0.38, bumpScale: 0.4 });
  const publicFacadeMat = createFacadeMat(textures.publicFacade, {
    metalness: 0.15,
    bumpScale: 0.35,
  });
  const villaFacadeMat = createFacadeMat(textures.villaFacade, { metalness: 0.12, bumpScale: 0.3 });

  const addMesh = (
    layer: LayerKey | 'surroundings' | null,
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number,
    details?: BlockDetails,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    if (details) mesh.userData.details = details;
    if (layer === 'surroundings') surroundingsGroup.add(mesh);
    else if (layer) layers[layer].add(mesh);
    else scene.add(mesh);
    return mesh;
  };

  const addBox = (
    layer: LayerKey,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    height: number,
    mat: THREE.Material | THREE.Material[],
    yOffset = 0,
    details?: BlockDetails,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const a = toWorld(x0, y0);
    const b = toWorld(x1, y1);
    const w = Math.abs(b[0] - a[0]);
    const d = Math.abs(b[1] - a[1]);
    const geo = trackGeo(new THREE.BoxGeometry(w, height, d));
    return addMesh(
      layer,
      geo,
      mat,
      (a[0] + b[0]) / 2,
      yOffset + height / 2,
      (a[1] + b[1]) / 2,
      details,
      castShadow,
      receiveShadow,
    );
  };

  // Ground terrain
  const groundMat = getStdMat('ground', {
    map: textures.terrainMap,
    bumpMap: textures.terrainBumpMap,
    bumpScale: 0.35,
    roughness: 0.94,
    metalness: 0.0,
  });
  const groundGeo = trackGeo(new THREE.PlaneGeometry(5800, 4400));
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.2;
  ground.receiveShadow = true;
  scene.add(ground);

  const labels: ProjectedLabelAnchor[] = [];
  const colliders: ColliderBox[] = [];
  const addCollider = (layer: LayerKey, cx: number, cz: number, width: number, depth: number) => {
    colliders.push({
      layer,
      minX: cx - width / 2,
      maxX: cx + width / 2,
      minZ: cz - depth / 2,
      maxZ: cz + depth / 2,
    });
  };
  const addColliderBounds = (
    layer: LayerKey,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ) => {
    const a = toWorld(x0, y0);
    const b = toWorld(x1, y1);
    colliders.push({
      layer,
      minX: Math.min(a[0], b[0]),
      maxX: Math.max(a[0], b[0]),
      minZ: Math.min(a[1], b[1]),
      maxZ: Math.max(a[1], b[1]),
    });
  };

  const addLabel = (text: string, x: number, y: number, height = 30) => {
    const [wx, wz] = toWorld(x, y);
    labels.push({
      id: `${text}-${x}-${y}`,
      text,
      position: new THREE.Vector3(wx, height, wz),
    });
  };

  // =========================================================================
  // 0. SURROUNDING LUCKNOW OUTSKIRTS: FIELDS, EXTENDED ROADS, HORIZON & GROVES
  // =========================================================================
  const envRand = createSeededRandom(4404);
  const fieldRects: Array<{ x: number; z: number; w: number; d: number; color: string }> = [];
  const fieldColors = ['#7c9764', '#8ba36b', '#98a66e', '#6f8b5b', '#a89f72', '#738e5f'];

  for (let gx = -1650; gx <= 1650; gx += 190) {
    for (let gz = -1350; gz <= 1350; gz += 170) {
      if (gx > -570 && gx < 580 && gz > -360 && gz < 370) continue;
      fieldRects.push({
        x: gx + (envRand() - 0.5) * 16,
        z: gz + (envRand() - 0.5) * 16,
        w: 150 + envRand() * 34,
        d: 130 + envRand() * 32,
        color: fieldColors[Math.floor(envRand() * fieldColors.length)],
      });
    }
  }

  if (fieldRects.length > 0) {
    const fieldGeo = trackGeo(new THREE.BoxGeometry(1, 0.28, 1));
    const fieldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, metalness: 0.0 }),
    );
    const fields = new THREE.InstancedMesh(fieldGeo, fieldMat, fieldRects.length);
    const dm = new THREE.Object3D();
    const cc = new THREE.Color();
    fieldRects.forEach((f, idx) => {
      dm.position.set(f.x, -0.08, f.z);
      dm.rotation.set(0, 0, 0);
      dm.scale.set(f.w, 1, f.d);
      dm.updateMatrix();
      fields.setMatrixAt(idx, dm.matrix);
      fields.setColorAt(idx, cc.set(f.color));
    });
    fields.receiveShadow = true;
    fields.instanceMatrix.needsUpdate = true;
    if (fields.instanceColor) fields.instanceColor.needsUpdate = true;
    surroundingsGroup.add(fields);
  }

  // Distant horizon skyline + night city lights
  const horizonBuildings: Array<{ x: number; z: number; w: number; h: number; d: number; rot: number }> = [];
  for (let i = 0; i < 110; i++) {
    const angle = envRand() * Math.PI * 2;
    const dist = 1050 + envRand() * 650;
    horizonBuildings.push({
      x: Math.cos(angle) * dist,
      z: Math.sin(angle) * dist,
      w: 18 + envRand() * 34,
      h: 8 + envRand() * 26,
      d: 18 + envRand() * 34,
      rot: envRand() * Math.PI,
    });
  }
  const hbGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const hbMat = getStdMat('horizonSilhouette', {
    color: '#9aa7ad',
    roughness: 0.92,
    metalness: 0.05,
  });
  const hbMesh = new THREE.InstancedMesh(hbGeo, hbMat, horizonBuildings.length);
  const hlGeo = trackGeo(new THREE.BoxGeometry(2.2, 1.4, 2.2));
  const hlMesh = new THREE.InstancedMesh(hlGeo, horizonGlowMat, horizonBuildings.length);
  {
    const dm = new THREE.Object3D();
    horizonBuildings.forEach((b, idx) => {
      dm.position.set(b.x, b.h / 2 - 0.2, b.z);
      dm.rotation.set(0, b.rot, 0);
      dm.scale.set(b.w, b.h, b.d);
      dm.updateMatrix();
      hbMesh.setMatrixAt(idx, dm.matrix);

      dm.position.set(b.x, b.h * 0.65, b.z);
      dm.scale.set(1, 1, 1);
      dm.updateMatrix();
      hlMesh.setMatrixAt(idx, dm.matrix);
    });
    hbMesh.instanceMatrix.needsUpdate = true;
    hlMesh.instanceMatrix.needsUpdate = true;
    surroundingsGroup.add(hbMesh, hlMesh);
  }

  // Extend 30m & 45m master plan roads outside the township boundary
  const roadExtensions: Array<{
    from: readonly [number, number];
    dir: readonly [number, number];
    length: number;
    width: number;
  }> = [
    { from: [255, 482], dir: [-1, -0.05], length: 900, width: 30 },
    { from: [1245, 432], dir: [1, -0.02], length: 900, width: 30 },
    { from: [255, 658], dir: [-1, -0.05], length: 900, width: 45 },
    { from: [1000, 640], dir: [0.92, -0.4], length: 900, width: 45 },
  ];
  for (const ext of roadExtensions) {
    const start = toWorld(ext.from[0], ext.from[1]);
    const mag = Math.hypot(ext.dir[0], ext.dir[1]);
    const ux = ext.dir[0] / mag;
    const uz = ext.dir[1] / mag;
    const cx = start[0] + ux * (ext.length / 2);
    const cz = start[1] + uz * (ext.length / 2);
    const yaw = -Math.atan2(uz, ux);

    const extAsphalt = addMesh(
      'surroundings',
      trackGeo(new THREE.BoxGeometry(ext.length, 0.5, ext.width)),
      asphaltMat,
      cx,
      0.35,
      cz,
      undefined,
      false,
      true,
    );
    extAsphalt.rotation.y = yaw;
  }

  // Township Entrance Portals
  const buildEntranceGate = (mx: number, my: number, span: number, yaw: number, roadName: string) => {
    const [gx, gz] = toWorld(mx, my);
    const gate = new THREE.Group();
    gate.position.set(gx, 0.5, gz);
    gate.rotation.y = yaw;
    const details: BlockDetails = {
      title: 'Amravati Township Entrance Portal',
      category: 'Township Gateway',
      layer: 'road',
      location: roadName,
      specs: `${span} m clear boulevard span`,
      note: 'Bakkas & Mastemau, Lucknow (115 acre integrated township)',
    };

    const pillarGeo = trackGeo(new THREE.BoxGeometry(2.6, 11, 2.6));
    const p1 = new THREE.Mesh(pillarGeo, concreteMat);
    p1.position.set(0, 5.5, -span / 2);
    p1.castShadow = true;
    p1.userData.details = details;
    const p2 = new THREE.Mesh(pillarGeo, concreteMat);
    p2.position.set(0, 5.5, span / 2);
    p2.castShadow = true;
    p2.userData.details = details;
    const beam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.2, 2.2, span + 6)),
      terracottaMat,
    );
    beam.position.set(0, 11.4, 0);
    beam.castShadow = true;
    beam.userData.details = details;
    gate.add(p1, p2, beam);
    surroundingsGroup.add(gate);
  };
  buildEntranceGate(256, 658, 46, -0.05, '45 m Master Plan Road Entry');
  buildEntranceGate(256, 482, 31, -0.05, '30 m Master Plan Road Entry');

  // =========================================================================
  // 1. ROADS, CURBS, MEDIANS, STREETLIGHTS, ANIMATED CARS & CHOWK FOUNTAIN
  // =========================================================================
  const streetLampPositions: Array<[number, number, number]> = [];
  const animatedCars: AnimatedCar[] = [];
  const shrubPlacements: Array<{ x: number; z: number; scale: number; isFlower: boolean }> = [];
  const roadRand = createSeededRandom(777);

  for (const road of ROADS) {
    const roadDetails: BlockDetails = {
      title: road.name,
      category: 'Roads & Circulation',
      layer: 'road',
      area: '16.46 ac (total township roads)',
      specs: `${road.width} m right-of-way${road.width >= 24 ? ' • Divided median carriageway' : ' • Internal sector road'}`,
      features:
        road.width >= 24
          ? 'Asphalt carriageway, raised sidewalks, landscaped central median, LED street lighting'
          : 'Sector access road with concrete curbs',
      note: 'Positions read from approved master plan (approximate).',
    };

    for (let i = 0; i < road.points.length - 1; i++) {
      const a = toWorld(road.points[i][0], road.points[i][1]);
      const b = toWorld(road.points[i + 1][0], road.points[i + 1][1]);
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const cx = (a[0] + b[0]) / 2;
      const cz = (a[1] + b[1]) / 2;
      const yaw = -Math.atan2(dz, dx);

      const curbMesh = addMesh(
        'road',
        trackGeo(new THREE.BoxGeometry(len, 0.45, road.width + 4.5)),
        curbMat,
        cx,
        0.225,
        cz,
        roadDetails,
        false,
        true,
      );
      curbMesh.rotation.y = yaw;

      const roadGeo = trackGeo(new THREE.BoxGeometry(len, 0.55, road.width));
      const asphaltMesh = addMesh('road', roadGeo, asphaltMat, cx, 0.45, cz, roadDetails, false, true);
      asphaltMesh.rotation.y = yaw;

      if (road.width >= 24) {
        const median = addMesh(
          'road',
          trackGeo(new THREE.BoxGeometry(len, 0.9, 2.2)),
          curbMat,
          cx,
          0.6,
          cz,
          roadDetails,
          true,
          true,
        );
        median.rotation.y = yaw;

        const medianTop = addMesh(
          'road',
          trackGeo(new THREE.BoxGeometry(len, 0.25, 1.4)),
          medianGrassMat,
          cx,
          1.05,
          cz,
          roadDetails,
          false,
          true,
        );
        medianTop.rotation.y = yaw;

        const shrubCount = Math.floor(len / 14);
        for (let s = 0; s < shrubCount; s++) {
          const t = (s + 0.5) / shrubCount;
          shrubPlacements.push({
            x: a[0] + dx * t,
            z: a[1] + dz * t,
            scale: 0.7 + roadRand() * 0.45,
            isFlower: s % 3 === 0,
          });
        }

        const dashCount = Math.floor(len / 18);
        for (let d = 0; d < dashCount; d++) {
          const t = (d + 0.5) / dashCount - 0.5;
          const offset = road.width * 0.26;
          for (const side of [-1, 1]) {
            const lx = cx + Math.cos(-yaw) * (t * len) - Math.sin(-yaw) * (side * offset);
            const lz = cz + Math.sin(-yaw) * (t * len) + Math.cos(-yaw) * (side * offset);
            const dash = addMesh(
              'road',
              trackGeo(new THREE.BoxGeometry(6.5, 0.08, 0.35)),
              roadStripeMat,
              lx,
              0.74,
              lz,
              roadDetails,
              false,
              false,
            );
            dash.rotation.y = yaw;
          }
        }

        const lampCount = Math.max(2, Math.floor(len / 52));
        for (let l = 0; l < lampCount; l++) {
          const t = (l + 0.5) / lampCount - 0.5;
          streetLampPositions.push([cx + dx * t, cz + dz * t, yaw]);
        }

        const carCount = Math.max(2, Math.floor(len / 52));
        const ux = dx / len;
        const uz = dz / len;
        for (let c = 0; c < carCount; c++) {
          const side = c % 2 === 0 ? 1 : -1;
          const laneOffset = side * (road.width * 0.25);
          const offX = -uz * laneOffset;
          const offZ = ux * laneOffset;
          const startX = (side > 0 ? a[0] : b[0]) + offX;
          const startZ = (side > 0 ? a[1] : b[1]) + offZ;
          animatedCars.push({
            ax: startX,
            az: startZ,
            dx: side > 0 ? dx : -dx,
            dz: side > 0 ? dz : -dz,
            len,
            yaw: side > 0 ? yaw : yaw + Math.PI,
            speed: 14 + roadRand() * 11,
            phase: (c + roadRand() * 0.7) / carCount,
          });
        }
      } else if (road.width >= 18) {
        const carCount = Math.max(2, Math.floor(len / 65));
        const ux = dx / len;
        const uz = dz / len;
        for (let c = 0; c < carCount; c++) {
          const side = c % 2 === 0 ? 1 : -1;
          const laneOffset = side * (road.width * 0.24);
          const offX = -uz * laneOffset;
          const offZ = ux * laneOffset;
          const startX = (side > 0 ? a[0] : b[0]) + offX;
          const startZ = (side > 0 ? a[1] : b[1]) + offZ;
          animatedCars.push({
            ax: startX,
            az: startZ,
            dx: side > 0 ? dx : -dx,
            dz: side > 0 ? dz : -dz,
            len,
            yaw: side > 0 ? yaw : yaw + Math.PI,
            speed: 11 + roadRand() * 8,
            phase: (c + roadRand() * 0.7) / carCount,
          });
        }
      }
    }

    for (let i = 1; i < road.points.length - 1; i++) {
      const [wx, wz] = toWorld(road.points[i][0], road.points[i][1]);
      addMesh(
        'road',
        trackGeo(new THREE.CylinderGeometry(road.width / 2, road.width / 2, 0.65, 24)),
        asphaltMat,
        wx,
        0.4,
        wz,
        roadDetails,
        false,
        true,
      );
    }

    if (road.showLabel && road.points.length >= 2) {
      addLabel(
        road.name,
        (road.points[0][0] + road.points[1][0]) / 2,
        (road.points[0][1] + road.points[1][1]) / 2,
        9,
      );
    }
  }

  // Instanced street lamps + night ground glow pools
  if (streetLampPositions.length > 0) {
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 7.2, 6));
    const armGeo = trackGeo(new THREE.BoxGeometry(0.25, 0.2, 2.8));
    const headGeo = trackGeo(new THREE.BoxGeometry(0.6, 0.22, 1.0));
    const poolGeo = trackGeo(new THREE.PlaneGeometry(18, 18));
    poolGeo.rotateX(-Math.PI / 2);

    const poles = new THREE.InstancedMesh(poleGeo, canopyMetalMat, streetLampPositions.length);
    const arms = new THREE.InstancedMesh(armGeo, canopyMetalMat, streetLampPositions.length);
    const heads = new THREE.InstancedMesh(headGeo, lampHeadMat, streetLampPositions.length * 2);
    const pools = new THREE.InstancedMesh(poolGeo, lampPoolMat, streetLampPositions.length);

    const dm = new THREE.Object3D();
    streetLampPositions.forEach(([lx, lz, yaw], idx) => {
      dm.position.set(lx, 4.4, lz);
      dm.rotation.set(0, yaw, 0);
      dm.scale.set(1, 1, 1);
      dm.updateMatrix();
      poles.setMatrixAt(idx, dm.matrix);

      dm.position.set(lx, 7.9, lz);
      dm.updateMatrix();
      arms.setMatrixAt(idx, dm.matrix);

      dm.position.set(lx, 0.78, lz);
      dm.rotation.set(0, 0, 0);
      dm.updateMatrix();
      pools.setMatrixAt(idx, dm.matrix);

      dm.rotation.set(0, yaw, 0);
      for (let s = 0; s < 2; s++) {
        const sign = s === 0 ? 1 : -1;
        const hx = lx - Math.sin(-yaw) * (sign * 1.3);
        const hz = lz + Math.cos(-yaw) * (sign * 1.3);
        dm.position.set(hx, 7.82, hz);
        dm.updateMatrix();
        heads.setMatrixAt(idx * 2 + s, dm.matrix);
      }
    });
    poles.castShadow = true;
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    pools.instanceMatrix.needsUpdate = true;
    layers.road.add(poles, arms, heads, pools);
  }

  // Animated instanced cars + dual headlights/taillights + road light beams
  const carPalette = ['#d8dce2', '#f2f3f5', '#424954', '#2a415e', '#8f3a36', '#b89f7d'];
  let carBodies: THREE.InstancedMesh | null = null;
  let carCabins: THREE.InstancedMesh | null = null;
  let carHeadlights: THREE.InstancedMesh | null = null;
  let carTaillights: THREE.InstancedMesh | null = null;
  let carBeams: THREE.InstancedMesh | null = null;
  let carTailGlows: THREE.InstancedMesh | null = null;
  if (animatedCars.length > 0) {
    const bodyGeo = trackGeo(new THREE.BoxGeometry(3.8, 0.85, 1.75));
    const cabinGeo = trackGeo(new THREE.BoxGeometry(2.0, 0.65, 1.48));
    const lampLensGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.24, 0.36));
    const beamGeo = trackGeo(new THREE.PlaneGeometry(18, 5.8));
    beamGeo.rotateX(-Math.PI / 2);
    const tailGlowGeo = trackGeo(new THREE.PlaneGeometry(4.4, 3.0));
    tailGlowGeo.rotateX(-Math.PI / 2);

    const carBodyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0.6 }),
    );
    const carCabinMat = getStdMat('carCabin', {
      color: '#1b2631',
      roughness: 0.08,
      metalness: 0.7,
    });
    carBodies = new THREE.InstancedMesh(bodyGeo, carBodyMat, animatedCars.length);
    carCabins = new THREE.InstancedMesh(cabinGeo, carCabinMat, animatedCars.length);
    carHeadlights = new THREE.InstancedMesh(lampLensGeo, headlightMat, animatedCars.length * 2);
    carTaillights = new THREE.InstancedMesh(lampLensGeo, taillightMat, animatedCars.length * 2);
    carBeams = new THREE.InstancedMesh(beamGeo, carBeamMat, animatedCars.length);
    carTailGlows = new THREE.InstancedMesh(tailGlowGeo, carTailGlowMat, animatedCars.length);

    const cc = new THREE.Color();
    animatedCars.forEach((_, idx) => {
      carBodies?.setColorAt(idx, cc.set(carPalette[idx % carPalette.length]));
    });
    carBodies.castShadow = true;
    carCabins.castShadow = true;
    if (carBodies.instanceColor) carBodies.instanceColor.needsUpdate = true;
    layers.road.add(carBodies, carCabins, carHeadlights, carTaillights, carBeams, carTailGlows);
  }

  // Landscaped Roundabout (Chowk) + Zebra Crossings + Traffic Bollards + Fountain
  const chowkDetails: BlockDetails = {
    title: ROUNDABOUT.info,
    category: 'Roads & Circulation',
    layer: 'road',
    location: '24 m Proposed Road Junction',
    specs: '60 m diameter roundabout • 22 m central landscaped fountain island',
    features: 'Stone curb ring, pedestrian zebra crossings, illuminated central monument fountain',
  };
  const [roX, roZ] = toWorld(ROUNDABOUT.x, ROUNDABOUT.y);
  addMesh(
    'road',
    trackGeo(new THREE.CylinderGeometry(ROUNDABOUT.outerRadius + 2, ROUNDABOUT.outerRadius + 2, 0.55, 36)),
    curbMat,
    roX,
    0.275,
    roZ,
    chowkDetails,
    false,
    true,
  );
  addMesh(
    'road',
    trackGeo(new THREE.CylinderGeometry(ROUNDABOUT.outerRadius, ROUNDABOUT.outerRadius, 0.72, 36)),
    asphaltMat,
    roX,
    0.45,
    roZ,
    chowkDetails,
    false,
    true,
  );

  for (let dir = 0; dir < 4; dir++) {
    const angle = (dir * Math.PI) / 2;
    const bx = roX + Math.cos(angle) * 34;
    const bz = roZ + Math.sin(angle) * 34;
    for (let s = -3; s <= 3; s++) {
      const sx = bx - Math.sin(angle) * (s * 2.2);
      const sz = bz + Math.cos(angle) * (s * 2.2);
      const stripe = addMesh(
        'road',
        trackGeo(new THREE.BoxGeometry(3.6, 0.08, 1.0)),
        roadStripeMat,
        sx,
        0.74,
        sz,
        chowkDetails,
        false,
        false,
      );
      stripe.rotation.y = -angle;
    }
  }

  addMesh(
    'green',
    trackGeo(new THREE.CylinderGeometry(ROUNDABOUT.innerRadius + 1.5, ROUNDABOUT.innerRadius + 1.8, 1.0, 28)),
    curbMat,
    roX,
    0.75,
    roZ,
    chowkDetails,
    true,
    true,
  );
  addMesh(
    'green',
    trackGeo(new THREE.CylinderGeometry(ROUNDABOUT.innerRadius, ROUNDABOUT.innerRadius, 1.15, 28)),
    medianGrassMat,
    roX,
    0.85,
    roZ,
    chowkDetails,
    false,
    true,
  );
  addMesh(
    'green',
    trackGeo(new THREE.CylinderGeometry(6.2, 6.2, 0.45, 24)),
    waterMat,
    roX,
    1.45,
    roZ,
    chowkDetails,
    false,
    true,
  );
  addMesh(
    'green',
    trackGeo(new THREE.CylinderGeometry(1.1, 1.9, 6.2, 12)),
    concreteMat,
    roX,
    4.6,
    roZ,
    chowkDetails,
    true,
    true,
  );
  const fountainPlume = addMesh(
    'green',
    trackGeo(new THREE.ConeGeometry(2.8, 3.6, 16, 1, true)),
    fountainJetMat,
    roX,
    7.8,
    roZ,
    chowkDetails,
    false,
    false,
  );
  fountainPlume.rotation.x = Math.PI;

  // =========================================================================
  // 2. PLOTTED RESIDENTIAL (BOUNDARY WALLS, HOUSES & ROOFTOP WATER TANKS)
  // =========================================================================
  const plotPositions: Array<{ x: number; z: number; category: 'A' | 'B' | 'C'; pocketName: string }> =
    [];

  for (const pocket of PLOT_POCKETS) {
    const a = toWorld(pocket.x0, pocket.y0);
    const b = toWorld(pocket.x1, pocket.y1);
    const spec = PLOT_CATEGORIES[pocket.category];
    const pocketDetails: BlockDetails = {
      title: pocket.name,
      category: 'Plotted Residential',
      layer: 'plots',
      area: '32.74 ac (total plotted residential)',
      specs: `Plot category ${pocket.category}: ${spec.sizeLabel} (${spec.width}m × ${spec.depth}m approx.)`,
      features: 'Paved sector roads, compound plinths, 2–3 storey villas with overhead water tanks',
      note: 'Individual plot numbers and exact dimensions can be added from the layout map image.',
    };

    addBox(
      'plots',
      pocket.x0,
      pocket.y0,
      pocket.x1,
      pocket.y1,
      0.6,
      pavingMat,
      0.2,
      pocketDetails,
      false,
      true,
    );

    // Low compound boundary walls along North/South/East/West edges of plotted pocket
    const pw = Math.abs(b[0] - a[0]);
    const pd = Math.abs(b[1] - a[1]);
    const pcx = (a[0] + b[0]) / 2;
    const pcz = (a[1] + b[1]) / 2;
    addMesh('plots', trackGeo(new THREE.BoxGeometry(pw, 1.3, 0.5)), boundaryWallMat, pcx, 1.2, a[1], pocketDetails);
    addMesh('plots', trackGeo(new THREE.BoxGeometry(pw, 1.3, 0.5)), boundaryWallMat, pcx, 1.2, b[1], pocketDetails);
    addMesh('plots', trackGeo(new THREE.BoxGeometry(0.5, 1.3, pd)), boundaryWallMat, a[0], 1.2, pcz, pocketDetails);
    addMesh('plots', trackGeo(new THREE.BoxGeometry(0.5, 1.3, pd)), boundaryWallMat, b[0], 1.2, pcz, pocketDetails);

    for (let z = a[1] + 5; z + 2 * spec.depth < b[1]; z += 2 * spec.depth + 9) {
      for (let r = 0; r < 2; r++) {
        for (let x = a[0] + 5; x + spec.width < b[0]; x += spec.width + 0.6) {
          plotPositions.push({
            x: x + spec.width / 2,
            z: z + r * spec.depth + spec.depth / 2,
            category: pocket.category,
            pocketName: pocket.name,
          });
        }
      }
    }
  }

  const villaWallTints = ['#f5efe6', '#efe2d0', '#e6dfd4', '#e8ece6', '#ecd9c5'];
  const villaRoofTints = ['#706b65', '#8b5b49', '#5a636b', '#7d6b58'];
  const villaRand = createSeededRandom(909);

  (['A', 'B', 'C'] as const).forEach((category) => {
    const spec = PLOT_CATEGORIES[category];
    const items = plotPositions.filter((p) => p.category === category);
    if (!items.length) return;

    const bw = spec.width - 1.2;
    const bd = spec.depth - 1.8;
    const n = items.length;
    const houseDetails: BlockDetails = {
      title: `Residential Plot (Category ${category})`,
      category: 'Plotted Residential',
      layer: 'plots',
      area: `Plot size ${spec.sizeLabel}`,
      specs: `Footprint ~${spec.width}m × ${spec.depth}m • 2–3 storey house`,
      location: items[0].pocketName,
      features: 'Boundary plinth, stucco facade, glazed windows, terrace mumty & water tank',
    };

    const plinthGeo = trackGeo(new THREE.BoxGeometry(spec.width - 0.5, 0.7, spec.depth - 0.9));
    const houseGeo = trackGeo(scaleBoxSideUVs(new THREE.BoxGeometry(bw, 1, bd), 1, 1, 1));
    const roofSlabGeo = trackGeo(new THREE.BoxGeometry(bw + 0.7, 0.55, bd + 0.7));
    const mumtyGeo = trackGeo(new THREE.BoxGeometry(bw * 0.42, 1.8, bd * 0.36));
    const tankGeo = trackGeo(new THREE.CylinderGeometry(0.65, 0.65, 1.1, 10));

    const plinths = new THREE.InstancedMesh(plinthGeo, curbMat, n);
    const houses = new THREE.InstancedMesh(houseGeo, villaFacadeMat, n);
    const roofSlabs = new THREE.InstancedMesh(
      roofSlabGeo,
      trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 })),
      n,
    );
    const mumties = new THREE.InstancedMesh(mumtyGeo, concreteMat, n);
    const tanks = new THREE.InstancedMesh(tankGeo, waterTankMat, n);

    const dm = new THREE.Object3D();
    const cc = new THREE.Color();

    items.forEach(({ x: px, z: pz }, idx) => {
      const h = (category === 'A' ? 6.2 : category === 'B' ? 8.8 : 9.6) + (idx % 3 === 0 ? 2.6 : 0);

      dm.position.set(px, 1.05, pz);
      dm.rotation.set(0, 0, 0);
      dm.scale.set(1, 1, 1);
      dm.updateMatrix();
      plinths.setMatrixAt(idx, dm.matrix);

      dm.position.set(px, 1.4 + h / 2, pz);
      dm.scale.set(1, h, 1);
      dm.updateMatrix();
      houses.setMatrixAt(idx, dm.matrix);
      houses.setColorAt(idx, cc.set(villaWallTints[Math.floor(villaRand() * villaWallTints.length)]));
      addCollider('plots', px, pz, bw, bd);

      dm.position.set(px, 1.4 + h + 0.27, pz);
      dm.scale.set(1, 1, 1);
      dm.updateMatrix();
      roofSlabs.setMatrixAt(idx, dm.matrix);
      roofSlabs.setColorAt(
        idx,
        cc.set(villaRoofTints[Math.floor(villaRand() * villaRoofTints.length)]),
      );

      dm.position.set(px + bw * 0.15, 1.4 + h + 1.4, pz - bd * 0.18);
      dm.updateMatrix();
      mumties.setMatrixAt(idx, dm.matrix);

      dm.position.set(px + bw * 0.15, 1.4 + h + 2.85, pz - bd * 0.18);
      dm.updateMatrix();
      tanks.setMatrixAt(idx, dm.matrix);
    });

    [plinths, houses, roofSlabs, mumties, tanks].forEach((im) => {
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true;
      im.receiveShadow = true;
      im.userData.details = houseDetails;
      layers.plots.add(im);
    });
    if (houses.instanceColor) houses.instanceColor.needsUpdate = true;
    if (roofSlabs.instanceColor) roofSlabs.instanceColor.needsUpdate = true;
  });

  // =========================================================================
  // 3. GROUP HOUSING TOWERS
  // =========================================================================
  for (const gh of GROUP_HOUSING_BLOCKS) {
    const isEws = gh.name.includes('EWS');
    const facadeMaterial = isEws ? ewsFacadeMat : towerFacadeMat;
    const [titlePart, areaPart] = gh.name.split(':').map((s) => s.trim());
    const numericSqm = areaPart ? Number(areaPart.replace(/[^0-9.]/g, '')) : 0;

    const complexDetails: BlockDetails = {
      title: titlePart,
      category: isEws ? 'Group Housing (EWS/LIG)' : 'Group Housing Residential',
      layer: 'gh',
      area: areaPart ? `${areaPart} (${sqmToAcresNote(numericSqm)})` : '19.11 ac (total group housing)',
      specs: `Approx. ${gh.floors} floors average • Stilt + high-rise residential towers`,
      features:
        gh.x1 - gh.x0 > 90
          ? 'Landscaped podium, central swimming pool, balconies, rooftop solar & lift mumty'
          : 'Paved podium, entrance canopy, balconies, rooftop solar & lift mumty',
    };

    addBox('gh', gh.x0, gh.y0, gh.x1, gh.y1, 1.1, pavingMat, 0.2, complexDetails, false, true);

    const w = gh.x1 - gh.x0;
    const d = gh.y1 - gh.y0;
    if (w > 90 && d > 70) {
      addBox(
        'gh',
        gh.x0 + 6,
        gh.y0 + 6,
        gh.x1 - 6,
        gh.y1 - 6,
        0.35,
        medianGrassMat,
        1.25,
        complexDetails,
        false,
        true,
      );
      const cx = (gh.x0 + gh.x1) / 2;
      const cy = (gh.y0 + gh.y1) / 2;
      addBox('gh', cx - 10, cy - 5, cx + 10, cy + 5, 0.5, curbMat, 1.4, complexDetails, false, true);
      addBox('gh', cx - 8.5, cy - 3.5, cx + 8.5, cy + 3.5, 0.55, waterMat, 1.42, complexDetails, false, true);
    }

    const cols = Math.max(1, Math.floor(w / 46));
    const rows = Math.max(1, Math.floor(d / 46));

    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const cx = gh.x0 + ((i + 0.5) * w) / cols;
        const cy = gh.y0 + ((j + 0.5) * d) / rows;
        const floors = gh.floors + (((i + j) % 3) - 1) * 2;
        const towerH = floors * 3.2;
        const towerDetails: BlockDetails = {
          ...complexDetails,
          specs: `Tower height ~${towerH.toFixed(1)} m (${floors} floors approx.)`,
        };
        const [wx, wz] = toWorld(cx, cy);

        const lobbyH = 3.6;
        addCollider('gh', wx, wz, 23.2, 23.2);
        addMesh(
          'gh',
          trackGeo(new THREE.BoxGeometry(23.2, lobbyH, 23.2)),
          darkConcreteMat,
          wx,
          1.3 + lobbyH / 2,
          wz,
          towerDetails,
        );

        addMesh(
          'gh',
          trackGeo(new THREE.BoxGeometry(9.5, 0.45, 4.2)),
          canopyMetalMat,
          wx,
          1.3 + lobbyH + 0.1,
          wz + 12.6,
          towerDetails,
        );
        // Illuminated stilt lobby strip at night
        addMesh(
          'gh',
          trackGeo(new THREE.BoxGeometry(10.5, 2.2, 0.4)),
          lobbyGlowMat,
          wx,
          2.6,
          wz + 11.6,
          towerDetails,
          false,
          false,
        );

        const shaftH = Math.max(6, towerH - lobbyH);
        const shaftGeo = trackGeo(
          scaleBoxSideUVs(
            new THREE.BoxGeometry(21.6, shaftH, 21.6),
            1.4,
            1.4,
            Math.max(0.5, floors / 8),
          ),
        );
        addMesh(
          'gh',
          shaftGeo,
          [facadeMaterial, facadeMaterial, roofMat, roofMat, facadeMaterial, facadeMaterial],
          wx,
          1.3 + lobbyH + shaftH / 2,
          wz,
          towerDetails,
        );

        const bandStep = Math.max(2, Math.floor(floors / 4));
        for (let f = 2; f < floors; f += bandStep) {
          const by = 1.3 + f * 3.2;
          addMesh(
            'gh',
            trackGeo(new THREE.BoxGeometry(23.0, 0.45, 23.0)),
            concreteMat,
            wx,
            by,
            wz,
            towerDetails,
          );
          addMesh(
            'gh',
            trackGeo(new THREE.BoxGeometry(23.1, 0.9, 23.1)),
            balconyGlassMat,
            wx,
            by + 0.65,
            wz,
            towerDetails,
            false,
            false,
          );
        }

        const roofY = 1.3 + lobbyH + shaftH;
        addMesh(
          'gh',
          trackGeo(new THREE.BoxGeometry(22.8, 0.9, 22.8)),
          concreteMat,
          wx,
          roofY + 0.45,
          wz,
          towerDetails,
        );
        addMesh(
          'gh',
          trackGeo(new THREE.BoxGeometry(7.6, 3.2, 7.6)),
          concreteMat,
          wx - 3.5,
          roofY + 2.4,
          wz - 3.5,
          towerDetails,
        );
        addMesh(
          'gh',
          trackGeo(new THREE.CylinderGeometry(1.4, 1.4, 1.8, 12)),
          waterTankMat,
          wx - 5.5,
          roofY + 1.9,
          wz + 5.2,
          towerDetails,
        );
        const solar = addMesh(
          'gh',
          trackGeo(new THREE.BoxGeometry(7.5, 0.25, 5.2)),
          solarPanelMat,
          wx + 4.8,
          roofY + 1.4,
          wz + 4.2,
          towerDetails,
        );
        solar.rotation.x = 0.25;
      }
    }
  }

  // =========================================================================
  // 4. COMMERCIAL-1 & MIXED USE-1
  // =========================================================================
  {
    const comDetails: BlockDetails = {
      title: 'Commercial-1',
      category: 'Commercial Hub',
      layer: 'com',
      area: `27,755.31 sq.m (${sqmToAcresNote(27755.31)} • 7.50 ac total commercial)`,
      specs: '2-level retail podium + upper curtain-wall office/mall tower (~41 m height)',
      location: 'Sector-1 • 45.0 m Master Plan & 30.0 m Proposed Road junction',
      features: 'Granite plaza apron, cantilevered entrance canopy, curtain-wall glass facade, rooftop crown',
    };
    addBox('com', 1010, 585, 1220, 665, 1.0, pavingMat, 0.2, comDetails, false, true);
    const podiumW = 200;
    const podiumD = 72;
    const [pcx, pcz] = toWorld(1115, 625);
    addCollider('com', pcx, pcz, podiumW, podiumD);
    const comPodiumGeo = trackGeo(
      scaleBoxSideUVs(new THREE.BoxGeometry(podiumW, 18, podiumD), 6, 2.5, 0.5),
    );
    addMesh(
      'com',
      comPodiumGeo,
      [
        commercialFacadeMat,
        commercialFacadeMat,
        roofMat,
        roofMat,
        commercialFacadeMat,
        commercialFacadeMat,
      ],
      pcx,
      1.2 + 9,
      pcz,
      comDetails,
    );
    addMesh(
      'com',
      trackGeo(new THREE.BoxGeometry(podiumW + 8, 0.7, 8)),
      canopyMetalMat,
      pcx,
      7.2,
      pcz - podiumD / 2 - 2.5,
      comDetails,
    );
    addMesh(
      'com',
      trackGeo(new THREE.BoxGeometry(podiumW - 12, 0.25, 4.5)),
      lobbyGlowMat,
      pcx,
      6.7,
      pcz - podiumD / 2 - 1.5,
      comDetails,
      false,
      false,
    );
    const [tcx, tcz] = toWorld(1120, 620);
    const comTowerGeo = trackGeo(
      scaleBoxSideUVs(new THREE.BoxGeometry(118, 22, 42), 3.6, 1.4, 0.75),
    );
    addMesh(
      'com',
      comTowerGeo,
      [
        commercialFacadeMat,
        commercialFacadeMat,
        roofMat,
        roofMat,
        commercialFacadeMat,
        commercialFacadeMat,
      ],
      tcx,
      19.2 + 11,
      tcz,
      comDetails,
    );
    addMesh(
      'com',
      trackGeo(new THREE.BoxGeometry(121, 1.4, 45)),
      commercialCrownMat,
      tcx,
      41.9,
      tcz,
      comDetails,
    );
    addMesh(
      'com',
      trackGeo(new THREE.BoxGeometry(42, 3.2, 18)),
      darkConcreteMat,
      tcx,
      43.8,
      tcz,
      comDetails,
    );

    // Commercial-2 (1,288.78 sq.m) + Convenient Shopping-1 (908.19 sq.m) + Convenient Shopping-2 (349.99 sq.m)
    const buildSmallRetailBlock = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      h: number,
      details: BlockDetails,
    ) => {
      const a = toWorld(x0, y0);
      const b = toWorld(x1, y1);
      const rw = Math.abs(b[0] - a[0]);
      const rd = Math.abs(b[1] - a[1]);
      const rcx = (a[0] + b[0]) / 2;
      const rcz = (a[1] + b[1]) / 2;
      addCollider('com', rcx, rcz, rw, rd);
      addBox('com', x0 - 2, y0 - 2, x1 + 2, y1 + 2, 0.5, pavingMat, 0.2, details, false, true);
      const geo = trackGeo(scaleBoxSideUVs(new THREE.BoxGeometry(rw, h, rd), 1.5, 1.2, 0.5));
      addMesh(
        'com',
        geo,
        [commercialFacadeMat, commercialFacadeMat, roofMat, roofMat, commercialFacadeMat, commercialFacadeMat],
        rcx,
        0.7 + h / 2,
        rcz,
        details,
      );
      addMesh(
        'com',
        trackGeo(new THREE.BoxGeometry(rw + 1.4, 0.7, rd + 1.4)),
        commercialCrownMat,
        rcx,
        0.7 + h + 0.35,
        rcz,
        details,
      );
    };

    buildSmallRetailBlock(756, 346, 792, 378, 12, {
      title: 'Commercial-2',
      category: 'Commercial',
      layer: 'com',
      area: `1,288.78 sq.m (${sqmToAcresNote(1288.78)})`,
      specs: '2–3 level neighbourhood commercial block (~12 m height)',
      location: 'Sector-4 near 12.0 m / 18.0 m road',
      features: 'Retail plaza, storefront glazing, parapet signage crown',
    });

    buildSmallRetailBlock(446, 452, 478, 476, 8.5, {
      title: 'Convenient Shopping-1',
      category: 'Commercial (Convenient Shopping)',
      layer: 'com',
      area: `908.19 sq.m (${sqmToAcresNote(908.19)})`,
      specs: '2-level neighbourhood shopping block (~8.5 m height)',
      location: 'Sector-3 along 12.0 m / 30.0 m road',
    });

    buildSmallRetailBlock(544, 624, 560, 644, 6.5, {
      title: 'Convenient Shopping-2',
      category: 'Commercial (Convenient Shopping)',
      layer: 'com',
      area: `349.99 sq.m (${sqmToAcresNote(349.99)})`,
      specs: 'Compact retail kiosk / shopping complex (~6.5 m height)',
      location: 'Sector-2 near Educational Facility-1',
    });
  }

  {
    const mixDetails: BlockDetails = {
      title: 'Mixed Use-1',
      category: 'Mixed Use Development',
      layer: 'mix',
      area: `27,238.29 sq.m (${sqmToAcresNote(27238.29)} • 6.73 ac total mixed use)`,
      specs: 'Retail podium + stepped upper residential/commercial tower (~47 m height)',
      location: 'Sector-2 • 45.0 m Master Plan & 30.0 m Proposed Road junction',
      features: 'Glazed retail arcade, entrance canopy, stepped tower, rooftop pergola terrace',
    };
    addBox('mix', 710, 590, 870, 660, 1.0, pavingMat, 0.2, mixDetails, false, true);
    const [mcx, mcz] = toWorld(790, 625);
    addCollider('mix', mcx, mcz, 152, 64);
    const mixPodiumGeo = trackGeo(
      scaleBoxSideUVs(new THREE.BoxGeometry(152, 22, 64), 4.5, 2, 0.65),
    );
    addMesh(
      'mix',
      mixPodiumGeo,
      [mixedFacadeMat, mixedFacadeMat, roofMat, roofMat, mixedFacadeMat, mixedFacadeMat],
      mcx,
      1.2 + 11,
      mcz,
      mixDetails,
    );
    addMesh(
      'mix',
      trackGeo(new THREE.BoxGeometry(60, 0.7, 7)),
      canopyMetalMat,
      mcx,
      6.8,
      mcz - 34,
      mixDetails,
    );
    addMesh(
      'mix',
      trackGeo(new THREE.BoxGeometry(56, 0.25, 4)),
      lobbyGlowMat,
      mcx,
      6.3,
      mcz - 33,
      mixDetails,
      false,
      false,
    );
    const [mtcx, mtcz] = toWorld(765, 620);
    const mixTowerGeo = trackGeo(
      scaleBoxSideUVs(new THREE.BoxGeometry(72, 24, 40), 2.4, 1.4, 0.9),
    );
    addMesh(
      'mix',
      mixTowerGeo,
      [mixedFacadeMat, mixedFacadeMat, roofMat, roofMat, mixedFacadeMat, mixedFacadeMat],
      mtcx,
      23.2 + 12,
      mtcz,
      mixDetails,
    );
    addMesh(
      'mix',
      trackGeo(new THREE.BoxGeometry(74.5, 1.1, 42.5)),
      commercialCrownMat,
      mtcx,
      47.7,
      mtcz,
      mixDetails,
    );
    addMesh(
      'mix',
      trackGeo(new THREE.BoxGeometry(24, 2.8, 16)),
      canopyMetalMat,
      mtcx,
      49.4,
      mtcz,
      mixDetails,
    );
  }

  // =========================================================================
  // 5. PUBLIC / SEMI-PUBLIC FACILITIES
  // =========================================================================
  const buildInstitutionalWing = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    height: number,
    details: BlockDetails,
    parapetColorMat: THREE.Material = terracottaMat,
  ) => {
    const a = toWorld(x0, y0);
    const b = toWorld(x1, y1);
    const w = Math.abs(b[0] - a[0]);
    const d = Math.abs(b[1] - a[1]);
    const cx = (a[0] + b[0]) / 2;
    const cz = (a[1] + b[1]) / 2;
    addCollider('pub', cx, cz, w, d);

    const geo = trackGeo(
      scaleBoxSideUVs(
        new THREE.BoxGeometry(w, height, d),
        Math.max(1, w / 35),
        Math.max(1, d / 35),
        Math.max(0.5, height / 14),
      ),
    );
    addMesh(
      'pub',
      geo,
      [publicFacadeMat, publicFacadeMat, roofMat, roofMat, publicFacadeMat, publicFacadeMat],
      cx,
      0.8 + height / 2,
      cz,
      details,
    );
    addMesh(
      'pub',
      trackGeo(new THREE.BoxGeometry(w + 1.4, 0.85, d + 1.4)),
      parapetColorMat,
      cx,
      0.8 + height + 0.4,
      cz,
      details,
    );
  };

  const edu1Details: BlockDetails = {
    title: 'Educational Facility-1',
    category: 'Public / Semi-Public',
    layer: 'pub',
    area: 'Part of 11.00 ac Public / Semi-Public land',
    specs: 'L-shaped institutional campus (~13 m height) + outdoor sports court',
    location: 'South-Central Sector along 45 m Master Plan Road',
    note: 'Exact plot area can be filled in if the layout map image is uploaded.',
  };
  addBox('pub', 558, 588, 632, 650, 0.6, pavingMat, 0.2, edu1Details, false, true);
  buildInstitutionalWing(562, 592, 628, 616, 13, edu1Details);
  buildInstitutionalWing(562, 614, 588, 646, 13, edu1Details);
  addBox('pub', 595, 622, 624, 644, 0.35, terracottaMat, 0.8, edu1Details, false, true);
  addBox('pub', 596, 623, 623, 643, 0.38, roadStripeMat, 0.82, edu1Details, false, false);
  addBox('pub', 597, 624, 622, 642, 0.4, terracottaMat, 0.82, edu1Details, false, true);

  const edu2Details: BlockDetails = {
    title: 'Educational Facility-2',
    category: 'Public / Semi-Public',
    layer: 'pub',
    area: `9,073.50 sq.m (${sqmToAcresNote(9073.5)})`,
    specs: 'U-wing school campus (~12–14 m height) with central assembly courtyard',
    location: 'Sector-3 near EWS/LIG & Open Space-38',
  };
  addBox('pub', 328, 548, 422, 612, 0.6, pavingMat, 0.2, edu2Details, false, true);
  buildInstitutionalWing(332, 552, 418, 574, 14, edu2Details);
  buildInstitutionalWing(332, 574, 356, 608, 12, edu2Details);
  buildInstitutionalWing(394, 574, 418, 608, 12, edu2Details);

  const facDetails: BlockDetails = {
    title: 'Facility Plot',
    category: 'Public / Semi-Public',
    layer: 'pub',
    area: `6,250 sq.m (${sqmToAcresNote(6250)})`,
    specs: 'Low-rise civic utility / facility building (~8.5 m height)',
    location: 'Central Sector along 24 m Road',
  };
  addBox('pub', 560, 505, 630, 545, 0.6, pavingMat, 0.2, facDetails, false, true);
  buildInstitutionalWing(568, 512, 622, 538, 8.5, facDetails, concreteMat);

  const hcDetails: BlockDetails = {
    title: 'Health Centre-1',
    category: 'Public / Semi-Public',
    layer: 'pub',
    area: `4,005 sq.m (${sqmToAcresNote(4005)})`,
    specs: 'Medical clinic building (~12 m height) with ambulance entrance canopy',
    location: 'Sector-3 / Sector-4 junction near Police Chowky',
  };
  addBox('pub', 518, 416, 582, 454, 0.6, pavingMat, 0.2, hcDetails, false, true);
  buildInstitutionalWing(524, 420, 576, 448, 12, hcDetails, concreteMat);
  const [hcx, hcz] = toWorld(550, 449);
  addMesh('pub', trackGeo(new THREE.BoxGeometry(16, 0.6, 7)), canopyMetalMat, hcx, 5.2, hcz, hcDetails);
  const redCrossMat = getStdMat('redCross', { color: '#c83e4d', roughness: 0.4 });
  addMesh('pub', trackGeo(new THREE.BoxGeometry(5, 0.4, 1.5)), redCrossMat, hcx, 13.4, hcz - 14, hcDetails);
  addMesh('pub', trackGeo(new THREE.BoxGeometry(1.5, 0.4, 5)), redCrossMat, hcx, 13.4, hcz - 14, hcDetails);

  const clubDetails: BlockDetails = {
    title: 'Club / Community Centre',
    category: 'Public / Semi-Public',
    layer: 'pub',
    area: `5,056 sq.m (${sqmToAcresNote(5056)})`,
    specs: 'Clubhouse pavilion (~9.5 m height) + outdoor leisure pool',
    location: 'North-Central Sector-4',
  };
  addBox('pub', 688, 333, 752, 367, 0.6, pavingMat, 0.2, clubDetails, false, true);
  buildInstitutionalWing(692, 337, 728, 363, 9.5, clubDetails, terracottaMat);
  addBox('pub', 731, 341, 748, 359, 0.5, waterMat, 0.85, clubDetails, false, true);

  const stpDetails: BlockDetails = {
    title: 'STP (Sewage Treatment Plant)',
    category: 'Public Utility',
    layer: 'pub',
    area: 'Part of 11.00 ac Public / Semi-Public land',
    specs: 'Circular clarifier tank + treatment pump house',
    location: 'South-Central Sector',
  };
  addBox('pub', 655, 575, 688, 600, 0.5, pavingMat, 0.2, stpDetails, false, true);
  const [stpx1, stpz1] = toWorld(666, 588);
  const [stpx2, stpz2] = toWorld(680, 588);
  addCollider('pub', stpx1, stpz1, 14.4, 14.4);
  addCollider('pub', stpx2, stpz2, 10, 14);
  addMesh(
    'pub',
    trackGeo(new THREE.CylinderGeometry(7.2, 7.2, 3.8, 24)),
    concreteMat,
    stpx1,
    2.6,
    stpz1,
    stpDetails,
  );
  addMesh(
    'pub',
    trackGeo(new THREE.CylinderGeometry(6.3, 6.3, 3.95, 24)),
    waterMat,
    stpx1,
    2.65,
    stpz1,
    stpDetails,
    false,
    true,
  );
  addMesh(
    'pub',
    trackGeo(new THREE.BoxGeometry(10, 5.5, 14)),
    darkConcreteMat,
    stpx2,
    3.45,
    stpz2,
    stpDetails,
  );

  const policeDetails: BlockDetails = {
    title: 'Police Chowky',
    category: 'Public Security Outpost',
    layer: 'pub',
    area: 'Part of 11.00 ac Public / Semi-Public land',
    specs: 'Single/double-storey pitched-roof outpost',
    location: 'Adjacent to Health Centre-1',
  };
  addBox('pub', 490, 420, 515, 440, 0.5, pavingMat, 0.2, policeDetails, false, true);
  buildInstitutionalWing(493, 423, 512, 437, 6.5, policeDetails, terracottaMat);
  const [pkx, pkz] = toWorld(502.5, 430);
  addMesh(
    'pub',
    trackGeo(new THREE.ConeGeometry(12.5, 3.6, 4)),
    terracottaMat,
    pkx,
    9.6,
    pkz,
    policeDetails,
  ).rotation.y = Math.PI / 4;

  // =========================================================================
  // 6. PARKS, GAZEBOS, BENCHES, SHRUBS, TREES & SURROUNDING GROVES
  // =========================================================================
  const buildGazeboAndBenches = (mx: number, my: number, details: BlockDetails) => {
    const [gx, gz] = toWorld(mx, my);
    addMesh('green', trackGeo(new THREE.CylinderGeometry(4.2, 4.4, 0.4, 8)), pavingMat, gx, 0.9, gz, details);
    for (let c = 0; c < 4; c++) {
      const ang = (c * Math.PI) / 2 + Math.PI / 4;
      addMesh(
        'green',
        trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 3.4, 6)),
        woodMat,
        gx + Math.cos(ang) * 2.8,
        2.8,
        gz + Math.sin(ang) * 2.8,
        details,
      );
    }
    addMesh(
      'green',
      trackGeo(new THREE.ConeGeometry(4.6, 2.0, 8)),
      terracottaMat,
      gx,
      5.3,
      gz,
      details,
    );
    // Park benches facing gazebo
    for (const side of [-1, 1]) {
      addMesh(
        'green',
        trackGeo(new THREE.BoxGeometry(3.2, 0.7, 1.0)),
        woodMat,
        gx + side * 8,
        1.1,
        gz,
        details,
      );
    }
  };

  const treePositions: Array<{
    x: number;
    z: number;
    scale: number;
    tint: string;
    tall: boolean;
    target: 'green' | 'surroundings';
  }> = [];
  const treeRand = createSeededRandom(20261218);
  const foliageTints = ['#2e6f38', '#3c8044', '#4b9150', '#5a9e58', '#36753f', '#457d3b'];

  for (const park of PARKS) {
    const parkDetails: BlockDetails = {
      title: park.name,
      category: 'Parks & Green Belt',
      layer: 'green',
      area: '16.53 ac (total township parks & green belt)',
      features: 'Central lawn, paved jogging path, shaded gazebo, benches & native trees',
    };
    addBox('green', park.x0, park.y0, park.x1, park.y1, 0.55, medianGrassMat, 0.2, parkDetails, false, true);

    const pw = park.x1 - park.x0;
    const pd = park.y1 - park.y0;
    if (pw > 30 && pd > 22) {
      addBox(
        'green',
        park.x0 + 5,
        park.y0 + 5,
        park.x1 - 5,
        park.y1 - 5,
        0.62,
        pavingMat,
        0.22,
        parkDetails,
        false,
        true,
      );
      addBox(
        'green',
        park.x0 + 8.5,
        park.y0 + 8.5,
        park.x1 - 8.5,
        park.y1 - 8.5,
        0.68,
        medianGrassMat,
        0.24,
        parkDetails,
        false,
        true,
      );
      buildGazeboAndBenches((park.x0 + park.x1) / 2, (park.y0 + park.y1) / 2, parkDetails);
    }

    const a = toWorld(park.x0, park.y0);
    const b = toWorld(park.x1, park.y1);
    const count = Math.min(44, Math.floor(((b[0] - a[0]) * (b[1] - a[1])) / 260) + 4);
    for (let k = 0; k < count; k++) {
      treePositions.push({
        x: a[0] + 4 + treeRand() * (b[0] - a[0] - 8),
        z: a[1] + 3 + treeRand() * (b[1] - a[1] - 6),
        scale: 0.75 + treeRand() * 0.75,
        tint: foliageTints[k % foliageTints.length],
        tall: k % 4 === 0,
        target: 'green',
      });
    }
  }

  for (let r = 0; r < 2; r++) {
    const road = ROADS[r];
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = toWorld(road.points[i][0], road.points[i][1]);
      const b = toWorld(road.points[i + 1][0], road.points[i + 1][1]);
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const ux = dx / len;
      const uz = dz / len;
      const count = Math.floor(len / 30);
      for (let tIdx = 0; tIdx < count; tIdx++) {
        const t = (tIdx + 0.5) / count;
        for (const side of [-1, 1]) {
          const offset = side * (road.width / 2 + 4.5);
          treePositions.push({
            x: a[0] + dx * t - uz * offset,
            z: a[1] + dz * t + ux * offset,
            scale: 0.8 + treeRand() * 0.45,
            tint: foliageTints[Math.floor(treeRand() * foliageTints.length)],
            tall: tIdx % 3 === 0,
            target: 'green',
          });
        }
      }
    }
  }

  for (let i = 0; i < 240; i++) {
    const angle = treeRand() * Math.PI * 2;
    const rx = 560 + treeRand() * 580;
    const rz = 370 + treeRand() * 440;
    treePositions.push({
      x: Math.cos(angle) * rx,
      z: Math.sin(angle) * rz,
      scale: 0.9 + treeRand() * 0.95,
      tint: foliageTints[Math.floor(treeRand() * foliageTints.length)],
      tall: i % 5 === 0,
      target: 'surroundings',
    });
  }

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.4, 0.7, 3.8, 6));
  const roundCrownGeo = trackGeo(createTreeCrownGeometry());
  const tallCrownGeo = trackGeo(createTallTreeCrownGeometry());
  const trunkMat = getStdMat('treeTrunk', { color: '#5c4433', roughness: 0.94, metalness: 0.0 });
  const crownMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0.02 }),
  );

  const treeDetails: BlockDetails = {
    title: 'Trees & Green Cover',
    category: 'Parks & Green Belt',
    layer: 'green',
    area: '16.53 ac (total parks & green belt)',
    features: 'Avenue plantation, park trees & green buffer belts',
  };

  const buildTreeGroup = (
    items: typeof treePositions,
    destination: THREE.Group,
    details?: BlockDetails,
  ) => {
    const roundItems = items.filter((t) => !t.tall);
    const tallItems = items.filter((t) => t.tall);
    const dm = new THREE.Object3D();
    const cc = new THREE.Color();

    const makeBatch = (batch: typeof treePositions, crownGeo: THREE.BufferGeometry) => {
      if (!batch.length) return;
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, batch.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, batch.length);
      batch.forEach((tree, idx) => {
        dm.position.set(tree.x, 0.5 + 1.9 * tree.scale, tree.z);
        dm.rotation.set(0, treeRand() * Math.PI * 2, 0);
        dm.scale.set(tree.scale, tree.scale, tree.scale);
        dm.updateMatrix();
        trunks.setMatrixAt(idx, dm.matrix);

        dm.position.set(tree.x, 0.5, tree.z);
        dm.updateMatrix();
        crowns.setMatrixAt(idx, dm.matrix);
        crowns.setColorAt(idx, cc.set(tree.tint));
      });
      trunks.castShadow = true;
      crowns.castShadow = true;
      crowns.receiveShadow = true;
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      if (details) crowns.userData.details = details;
      destination.add(trunks, crowns);
    };

    makeBatch(roundItems, roundCrownGeo);
    makeBatch(tallItems, tallCrownGeo);
  };

  buildTreeGroup(
    treePositions.filter((t) => t.target === 'green'),
    layers.green,
    treeDetails,
  );
  buildTreeGroup(
    treePositions.filter((t) => t.target === 'surroundings'),
    surroundingsGroup,
  );

  if (shrubPlacements.length > 0) {
    const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.75, 0));
    const shrubMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0.0 }),
    );
    const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubPlacements.length);
    const dm = new THREE.Object3D();
    const cc = new THREE.Color();
    shrubPlacements.forEach((s, idx) => {
      dm.position.set(s.x, 1.35, s.z);
      dm.rotation.set(0, idx * 0.8, 0);
      dm.scale.set(s.scale, s.scale * 0.75, s.scale);
      dm.updateMatrix();
      shrubs.setMatrixAt(idx, dm.matrix);
      shrubs.setColorAt(idx, cc.set(s.isFlower ? '#c45b7a' : '#3e7d44'));
    });
    shrubs.castShadow = true;
    shrubs.instanceMatrix.needsUpdate = true;
    if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
    layers.green.add(shrubs);
  }

  for (const label of LANDMARK_LABELS) {
    addLabel(label.text, label.x, label.y, label.height);
  }

  addColliderBounds(
    'green',
    ROUNDABOUT.x - 6.5,
    ROUNDABOUT.y - 6.5,
    ROUNDABOUT.x + 6.5,
    ROUNDABOUT.y + 6.5,
  );

  // =========================================================================
  // 7. ANIMATED PEDESTRIANS (INCREASED TOWNSHIP POPULATION)
  // =========================================================================
  const pedestrians: AnimatedPedestrian[] = [];
  const pedRand = createSeededRandom(31415);
  const addWalkPath = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    yBase: number,
    count: number,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 4) return;
    for (let i = 0; i < count; i++) {
      pedestrians.push({
        ax: x1,
        az: z1,
        dx,
        dz,
        len,
        yBase,
        speed: 1.5 + pedRand() * 0.9,
        phase: pedRand(),
        pingPong: true,
      });
    }
  };

  // Sidewalk pedestrians along 30m, 45m & 24m roads
  for (let r = 0; r < 4; r++) {
    const road = ROADS[r];
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = toWorld(road.points[i][0], road.points[i][1]);
      const b = toWorld(road.points[i + 1][0], road.points[i + 1][1]);
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const ux = dx / len;
      const uz = dz / len;
      for (const side of [-1, 1]) {
        const off = side * (road.width / 2 + 1.4);
        addWalkPath(
          a[0] - uz * off,
          a[1] + ux * off,
          b[0] - uz * off,
          b[1] + ux * off,
          0.5,
          Math.max(2, Math.floor(len / 55)),
        );
      }
    }
  }

  // Park strollers
  for (const park of PARKS) {
    const a = toWorld(park.x0 + 6, park.y0 + 6);
    const b = toWorld(park.x1 - 6, park.y1 - 6);
    addWalkPath(a[0], a[1], b[0], a[1], 0.85, 4);
    addWalkPath(b[0], a[1], b[0], b[1], 0.85, 3);
    addWalkPath(a[0], b[1], b[0], b[1], 0.85, 4);
  }

  // Commercial-1, Mixed Use-1 & Group Housing podium residents
  const [comA1, comA2] = [toWorld(1020, 588), toWorld(1210, 588)];
  addWalkPath(comA1[0], comA1[1], comA2[0], comA2[1], 1.2, 10);
  const [mixA1, mixA2] = [toWorld(718, 593), toWorld(862, 593)];
  addWalkPath(mixA1[0], mixA1[1], mixA2[0], mixA2[1], 1.2, 8);
  const [gh2A1, gh2A2] = [toWorld(915, 490), toWorld(1025, 490)];
  addWalkPath(gh2A1[0], gh2A1[1], gh2A2[0], gh2A2[1], 1.5, 7);
  const [gh3A1, gh3A2] = [toWorld(1065, 495), toWorld(1215, 495)];
  addWalkPath(gh3A1[0], gh3A1[1], gh3A2[0], gh3A2[1], 1.5, 7);

  let pedBodies: THREE.InstancedMesh | null = null;
  let pedHeads: THREE.InstancedMesh | null = null;
  if (pedestrians.length > 0) {
    const pedBodyGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 1.18, 6));
    const pedHeadGeo = trackGeo(new THREE.SphereGeometry(0.23, 6, 5));
    const pedBodyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, metalness: 0.02 }),
    );
    const pedHeadMat = getStdMat('pedHead', { color: '#3b2c22', roughness: 0.85, metalness: 0.0 });
    pedBodies = new THREE.InstancedMesh(pedBodyGeo, pedBodyMat, pedestrians.length);
    pedHeads = new THREE.InstancedMesh(pedHeadGeo, pedHeadMat, pedestrians.length);
    const clothesPalette = [
      '#2d4c7c',
      '#a83d4d',
      '#d49a35',
      '#2d7868',
      '#d8d8dc',
      '#5b4a7a',
      '#c75b39',
      '#465058',
    ];
    const cc = new THREE.Color();
    pedestrians.forEach((_, idx) => {
      pedBodies?.setColorAt(idx, cc.set(clothesPalette[idx % clothesPalette.length]));
    });
    pedBodies.castShadow = true;
    pedHeads.castShadow = true;
    if (pedBodies.instanceColor) pedBodies.instanceColor.needsUpdate = true;
    scene.add(pedBodies, pedHeads);
  }

  // =========================================================================
  // 8. FLYING BIRDS FLOCKS
  // =========================================================================
  const birds: FlyingBird[] = [];
  const birdRand = createSeededRandom(8842);
  const flockCenters: Array<{ x: number; z: number; y: number; count: number; radius: number }> = [
    { x: 145, z: 186, y: 42, count: 9, radius: 55 }, // Chowk fountain
    { x: 85, z: 75, y: 34, count: 8, radius: 48 }, // Open Space park
    { x: -60, z: 120, y: 36, count: 7, radius: 45 }, // Central Park
    { x: 260, z: 105, y: 68, count: 8, radius: 75 }, // Group Housing towers
    { x: -160, z: -90, y: 44, count: 6, radius: 65 }, // Sector-4
  ];
  for (const flock of flockCenters) {
    for (let i = 0; i < flock.count; i++) {
      birds.push({
        cx: flock.x + (birdRand() - 0.5) * 24,
        cz: flock.z + (birdRand() - 0.5) * 24,
        cy: flock.y + (birdRand() - 0.5) * 14,
        rx: flock.radius * (0.65 + birdRand() * 0.65),
        rz: flock.radius * (0.65 + birdRand() * 0.65),
        speed: (0.28 + birdRand() * 0.22) * (i % 2 === 0 ? 1 : -1),
        phase: birdRand() * Math.PI * 2,
        flapSpeed: 8 + birdRand() * 5,
        scale: 0.75 + birdRand() * 0.45,
      });
    }
  }

  const birdBodyGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.28, 0.34));
  const leftWingGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.06, 1.15));
  leftWingGeo.translate(0, 0, -0.58);
  const rightWingGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.06, 1.15));
  rightWingGeo.translate(0, 0, 0.58);
  const birdMat = getStdMat('bird', { color: '#2b3036', roughness: 0.7, metalness: 0.1 });
  const birdBodies = new THREE.InstancedMesh(birdBodyGeo, birdMat, birds.length);
  const birdLeftWings = new THREE.InstancedMesh(leftWingGeo, birdMat, birds.length);
  const birdRightWings = new THREE.InstancedMesh(rightWingGeo, birdMat, birds.length);
  birdBodies.castShadow = true;
  birdLeftWings.castShadow = true;
  birdRightWings.castShadow = true;
  scene.add(birdBodies, birdLeftWings, birdRightWings);

  // Dynamic environment update
  const carDummy = new THREE.Object3D();
  const pedDummy = new THREE.Object3D();
  const birdDummy = new THREE.Object3D();
  const wingDummy = new THREE.Object3D();

  const updateEnvironment = (elapsedSec: number, reduceMotion: boolean) => {
    const animTime = reduceMotion ? 0 : elapsedSec;
    skyMat.uniforms.uTime.value = animTime;
    textures.waterNormalMap.offset.set(animTime * 0.025, animTime * 0.018);
    fountainPlume.scale.set(
      1 + Math.sin(animTime * 4) * 0.08,
      1 + Math.cos(animTime * 5.2) * 0.12,
      1 + Math.sin(animTime * 4) * 0.08,
    );

    // 1. Animated Pedestrians
    if (pedBodies && pedHeads && pedestrians.length > 0) {
      for (let i = 0; i < pedestrians.length; i++) {
        const p = pedestrians[i];
        const raw = (p.phase + (animTime * p.speed) / p.len) % 2;
        const t = p.pingPong ? (raw > 1 ? 2 - raw : raw) : raw % 1;
        const px = p.ax + p.dx * t;
        const pz = p.az + p.dz * t;
        const bob = Math.abs(Math.sin(animTime * 6.5 + i)) * 0.1;

        pedDummy.position.set(px, p.yBase + 0.59 + bob, pz);
        pedDummy.rotation.set(0, 0, 0);
        pedDummy.scale.set(1, 1, 1);
        pedDummy.updateMatrix();
        pedBodies.setMatrixAt(i, pedDummy.matrix);

        pedDummy.position.set(px, p.yBase + 1.38 + bob, pz);
        pedDummy.updateMatrix();
        pedHeads.setMatrixAt(i, pedDummy.matrix);
      }
      pedBodies.instanceMatrix.needsUpdate = true;
      pedHeads.instanceMatrix.needsUpdate = true;
    }

    // 3. Flying Birds Flocks
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const ang = b.phase + animTime * b.speed;
      const bx = b.cx + Math.cos(ang) * b.rx;
      const bz = b.cz + Math.sin(ang) * b.rz;
      const by = b.cy + Math.sin(ang * 2 + i) * 2.5;
      const vx = -Math.sin(ang) * b.rx * b.speed;
      const vz = Math.cos(ang) * b.rz * b.speed;
      const yaw = -Math.atan2(vz, vx);
      const flap = reduceMotion ? 0.25 : Math.sin(animTime * b.flapSpeed + b.phase * 4) * 0.58;

      birdDummy.position.set(bx, by, bz);
      birdDummy.rotation.set(0, yaw, 0);
      birdDummy.scale.set(b.scale, b.scale, b.scale);
      birdDummy.updateMatrix();
      birdBodies.setMatrixAt(i, birdDummy.matrix);

      wingDummy.position.set(bx, by + 0.05, bz);
      wingDummy.rotation.set(flap, yaw, 0, 'YXZ');
      wingDummy.scale.set(b.scale, b.scale, b.scale);
      wingDummy.updateMatrix();
      birdLeftWings.setMatrixAt(i, wingDummy.matrix);

      wingDummy.rotation.set(-flap, yaw, 0, 'YXZ');
      wingDummy.updateMatrix();
      birdRightWings.setMatrixAt(i, wingDummy.matrix);
    }
    birdBodies.instanceMatrix.needsUpdate = true;
    birdLeftWings.instanceMatrix.needsUpdate = true;
    birdRightWings.instanceMatrix.needsUpdate = true;

    // 4. Animated Cars + Headlights/Taillights/Beams

    if (
      carBodies &&
      carCabins &&
      carHeadlights &&
      carTaillights &&
      carBeams &&
      carTailGlows &&
      animatedCars.length > 0
    ) {
      for (let i = 0; i < animatedCars.length; i++) {
        const car = animatedCars[i];
        const t = (((car.phase + (animTime * car.speed) / car.len) % 1) + 1) % 1;
        const px = car.ax + car.dx * t;
        const pz = car.az + car.dz * t;
        const cosY = Math.cos(-car.yaw);
        const sinY = Math.sin(-car.yaw);
        const rightX = -sinY;
        const rightZ = cosY;

        carDummy.position.set(px, 1.15, pz);
        carDummy.rotation.set(0, car.yaw, 0);
        carDummy.scale.set(1, 1, 1);
        carDummy.updateMatrix();
        carBodies.setMatrixAt(i, carDummy.matrix);

        carDummy.position.set(px - cosY * 0.2, 1.82, pz - sinY * 0.2);
        carDummy.updateMatrix();
        carCabins.setMatrixAt(i, carDummy.matrix);

        // Dual headlights & dual taillights
        for (let s = 0; s < 2; s++) {
          const lat = s === 0 ? -0.56 : 0.56;
          carDummy.position.set(
            px + cosY * 1.92 + rightX * lat,
            1.05,
            pz + sinY * 1.92 + rightZ * lat,
          );
          carDummy.updateMatrix();
          carHeadlights.setMatrixAt(i * 2 + s, carDummy.matrix);

          carDummy.position.set(
            px - cosY * 1.92 + rightX * lat,
            1.1,
            pz - sinY * 1.92 + rightZ * lat,
          );
          carDummy.updateMatrix();
          carTaillights.setMatrixAt(i * 2 + s, carDummy.matrix);
        }

        // Road-projected headlight beam ahead & red tail glow behind
        carDummy.position.set(px + cosY * 10.6, 0.77, pz + sinY * 10.6);
        carDummy.updateMatrix();
        carBeams.setMatrixAt(i, carDummy.matrix);

        carDummy.position.set(px - cosY * 3.2, 0.77, pz - sinY * 3.2);
        carDummy.updateMatrix();
        carTailGlows.setMatrixAt(i, carDummy.matrix);
      }
      carBodies.instanceMatrix.needsUpdate = true;
      carCabins.instanceMatrix.needsUpdate = true;
      carHeadlights.instanceMatrix.needsUpdate = true;
      carTaillights.instanceMatrix.needsUpdate = true;
      carBeams.instanceMatrix.needsUpdate = true;
      carTailGlows.instanceMatrix.needsUpdate = true;
    }
  };

  updateEnvironment(0, false);

  // Continuous 24-hour Day/Night cycle interpolation
  const dayZenith = new THREE.Color('#3b73b8');
  const goldenZenith = new THREE.Color('#273e69');
  const nightZenith = new THREE.Color('#070e1c');

  const dayHorizon = new THREE.Color('#d7e8f2');
  const goldenHorizon = new THREE.Color('#f3a871');
  const nightHorizon = new THREE.Color('#16233a');

  const dayGround = new THREE.Color('#7f9471');
  const goldenGround = new THREE.Color('#555342');
  const nightGround = new THREE.Color('#101714');

  const daySunCol = new THREE.Color('#fff4db');
  const goldenSunCol = new THREE.Color('#ffa252');
  const moonCol = new THREE.Color('#9ab6e8');

  const dayHemiSky = new THREE.Color('#d4ecff');
  const goldenHemiSky = new THREE.Color('#ffcaa0');
  const nightHemiSky = new THREE.Color('#283c63');

  const dayHemiGnd = new THREE.Color('#5d734f');
  const nightHemiGnd = new THREE.Color('#131c17');

  const setTimeOfDay = (hourInput: number) => {
    const hour = ((hourInput % 24) + 24) % 24;
    const sunTheta = ((hour - 6) / 12) * Math.PI;
    const sunElev = Math.sin(sunTheta);
    const sunHoriz = Math.cos(sunTheta);

    const dayFactor = THREE.MathUtils.smoothstep(sunElev, -0.08, 0.35);
    const goldenFactor =
      THREE.MathUtils.smoothstep(sunElev, -0.18, 0.05) *
      (1 - THREE.MathUtils.smoothstep(sunElev, 0.12, 0.45));
    const nightFactor = 1 - THREE.MathUtils.smoothstep(sunElev, -0.22, 0.08);

    const sunDir = new THREE.Vector3(-sunHoriz * 0.85, Math.max(sunElev, -0.3), 0.48).normalize();
    const moonDir = new THREE.Vector3(sunHoriz * 0.72, Math.max(-sunElev, 0.28), -0.52).normalize();

    skyMat.uniforms.uSunDir.value.copy(sunDir);
    skyMat.uniforms.uMoonDir.value.copy(moonDir);
    skyMat.uniforms.uSunStrength.value = THREE.MathUtils.smoothstep(sunElev, -0.12, 0.1);
    skyMat.uniforms.uMoonStrength.value = nightFactor;
    skyMat.uniforms.uStarStrength.value = THREE.MathUtils.smoothstep(nightFactor, 0.35, 0.95);

    // Blend sky colors: Night -> Golden -> Day
    const zCol = nightZenith.clone().lerp(goldenZenith, goldenFactor).lerp(dayZenith, dayFactor);
    const hCol = nightHorizon.clone().lerp(goldenHorizon, goldenFactor).lerp(dayHorizon, dayFactor);
    const gCol = nightGround.clone().lerp(goldenGround, goldenFactor).lerp(dayGround, dayFactor);

    skyMat.uniforms.uZenith.value.copy(zCol);
    skyMat.uniforms.uHorizon.value.copy(hCol);
    skyMat.uniforms.uGround.value.copy(gCol);

    const sunColor = goldenSunCol.clone().lerp(daySunCol, dayFactor);
    skyMat.uniforms.uSunColor.value.copy(sunColor);

    fog.color.copy(hCol);
    fog.density = THREE.MathUtils.lerp(0.00024, 0.00032, Math.max(goldenFactor * 0.6, nightFactor));

    // Directional light switches between Sun (day/golden) and Moon (night)
    if (nightFactor < 0.72) {
      const clampedElev = Math.max(0.14, sunElev);
      const lightDir = new THREE.Vector3(-sunHoriz * 0.85, clampedElev, 0.48).normalize();
      sunLight.position.copy(lightDir.multiplyScalar(760));
      sunLight.color.copy(sunColor);
      sunLight.intensity =
        THREE.MathUtils.lerp(0.5, 2.55, dayFactor) + goldenFactor * 1.15;
    } else {
      sunLight.position.copy(moonDir.clone().multiplyScalar(760));
      sunLight.color.copy(moonCol);
      sunLight.intensity = 0.65 * nightFactor;
    }

    hemiLight.color
      .copy(nightHemiSky)
      .lerp(goldenHemiSky, goldenFactor)
      .lerp(dayHemiSky, dayFactor);
    hemiLight.groundColor.copy(nightHemiGnd).lerp(dayHemiGnd, Math.max(dayFactor, goldenFactor * 0.5));
    hemiLight.intensity = THREE.MathUtils.lerp(0.42, 1.15, Math.max(dayFactor, goldenFactor * 0.75));

    fillLight.intensity = THREE.MathUtils.lerp(0.18, 0.48, dayFactor);

    // Swap pre-baked sky IBL map
    if (nightFactor > 0.55) {
      scene.environment = nightEnvRT.texture;
      scene.environmentIntensity = 0.55;
    } else if (goldenFactor > 0.35) {
      scene.environment = goldenEnvRT.texture;
      scene.environmentIntensity = 0.64;
    } else {
      scene.environment = dayEnvRT.texture;
      scene.environmentIntensity = 0.72;
    }

    // Artificial city lighting: turns ON smoothly as sun sets / night falls (min < max required!)
    const artificialGlow = 1 - THREE.MathUtils.smoothstep(sunElev, -0.12, 0.18);
    lampHeadMat.emissiveIntensity = 0.2 + artificialGlow * 3.0;
    lampPoolMat.opacity = artificialGlow * 0.62;
    headlightMat.emissiveIntensity = artificialGlow * 4.5;
    taillightMat.emissiveIntensity = artificialGlow * 4.0;
    carBeamMat.opacity = artificialGlow * 0.72;
    carTailGlowMat.opacity = artificialGlow * 0.55;
    lobbyGlowMat.emissiveIntensity = artificialGlow * 2.1;
    waterMat.emissiveIntensity = artificialGlow * 0.45;
    commercialCrownMat.emissiveIntensity = artificialGlow * 1.25;
    horizonGlowMat.emissiveIntensity = artificialGlow * 1.8;
    facadeMaterials.forEach((m) => {
      m.emissiveIntensity = artificialGlow * 2.4;
    });
  };

  setTimeOfDay(14.5);

  const dispose = () => {
    geometries.forEach((geo) => geo.dispose());
    materials.forEach((mat) => mat.dispose());
    extraTextures.forEach((t) => t.dispose());
    textures.dispose();
    dayEnvRT.dispose();
    goldenEnvRT.dispose();
    nightEnvRT.dispose();
  };

  return {
    scene,
    layers,
    labels,
    colliders,
    setTimeOfDay,
    updateEnvironment,
    dispose,
  };
}
