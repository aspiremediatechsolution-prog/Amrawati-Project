import * as THREE from 'three';

export interface FacadeTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

export interface ProceduralTextureRegistry {
  terrainMap: THREE.CanvasTexture;
  terrainBumpMap: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  asphaltBumpMap: THREE.CanvasTexture;
  roofMap: THREE.CanvasTexture;
  pavingMap: THREE.CanvasTexture;
  towerFacade: FacadeTextureSet;
  ewsFacade: FacadeTextureSet;
  commercialFacade: FacadeTextureSet;
  mixedFacade: FacadeTextureSet;
  publicFacade: FacadeTextureSet;
  villaFacade: FacadeTextureSet;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for procedural textures');
  }
  return [canvas, ctx];
}

function createHashRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureRepeatTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTerrainTextures(
  track: (t: THREE.Texture) => void,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [bumpCanvas, bumpCtx] = makeCanvas(512, 512);
  const rand = createHashRandom(101);

  ctx.fillStyle = '#7e9968';
  ctx.fillRect(0, 0, 512, 512);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 512, 512);

  // Soft natural meadow & soil variation patches
  for (let i = 0; i < 520; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 12 + rand() * 44;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const pick = rand();
    const tone =
      pick > 0.65
        ? 'rgba(98, 128, 78, 0.2)'
        : pick > 0.3
          ? 'rgba(148, 166, 110, 0.16)'
          : 'rgba(136, 126, 94, 0.12)';
    grad.addColorStop(0, tone);
    grad.addColorStop(1, 'rgba(126, 153, 104, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bVal = Math.floor(110 + rand() * 36);
    bumpCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.18)`;
    bumpCtx.beginPath();
    bumpCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bumpCtx.fill();
  }

  // Fine organic grass blades & earth micro-grain
  for (let i = 0; i < 7500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(54, 78, 42, 0.11)' : 'rgba(198, 212, 164, 0.09)';
    ctx.fillRect(x, y, 2, 2);

    const bg = rand() > 0.5 ? 148 : 108;
    bumpCtx.fillStyle = `rgba(${bg},${bg},${bg},0.3)`;
    bumpCtx.fillRect(x, y, 2, 2);
  }

  const map = configureRepeatTexture(canvas, 28, 20, true);
  const bumpMap = configureRepeatTexture(bumpCanvas, 28, 20, false);
  track(map);
  track(bumpMap);
  return { map, bumpMap };
}

function createWaterNormalTexture(track: (t: THREE.Texture) => void): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createHashRandom(333);

  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 240; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 6 + rand() * 18;
    const nx = Math.floor(108 + rand() * 40);
    const ny = Math.floor(108 + rand() * 40);
    ctx.strokeStyle = `rgba(${nx}, ${ny}, 250, 0.35)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = configureRepeatTexture(canvas, 3, 3, false);
  track(tex);
  return tex;
}

function createAsphaltTextures(
  track: (t: THREE.Texture) => void,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const [canvas, ctx] = makeCanvas(256, 256);
  const [bumpCanvas, bumpCtx] = makeCanvas(256, 256);
  const rand = createHashRandom(202);

  ctx.fillStyle = '#383d45';
  ctx.fillRect(0, 0, 256, 256);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 256, 256);

  // Subtle aggregate grain
  for (let i = 0; i < 4500; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = Math.floor(46 + rand() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 1.5, 1.5);

    const b = Math.floor(110 + rand() * 36);
    bumpCtx.fillStyle = `rgb(${b},${b},${b})`;
    bumpCtx.fillRect(x, y, 1.5, 1.5);
  }

  // Slight tire track darkening along U
  ctx.fillStyle = 'rgba(24, 27, 32, 0.16)';
  ctx.fillRect(0, 56, 256, 36);
  ctx.fillRect(0, 164, 256, 36);

  // Edge shoulder lines
  ctx.fillStyle = 'rgba(232, 234, 230, 0.55)';
  ctx.fillRect(0, 8, 256, 3);
  ctx.fillRect(0, 245, 256, 3);

  const map = configureRepeatTexture(canvas, 4, 1, true);
  const bumpMap = configureRepeatTexture(bumpCanvas, 4, 1, false);
  track(map);
  track(bumpMap);
  return { map, bumpMap };
}

function createRoofTexture(track: (t: THREE.Texture) => void): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createHashRandom(303);

  ctx.fillStyle = '#c9c6be';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2000; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const g = Math.floor(182 + rand() * 30);
    ctx.fillStyle = `rgba(${g},${g - 2},${g - 6},0.25)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Expansion joint grid
  ctx.strokeStyle = 'rgba(130, 128, 122, 0.32)';
  ctx.lineWidth = 1;
  for (let p = 0; p < 256; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }

  const tex = configureRepeatTexture(canvas, 2, 2, true);
  track(tex);
  return tex;
}

function createPavingTexture(track: (t: THREE.Texture) => void): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createHashRandom(404);

  ctx.fillStyle = '#b9b4a8';
  ctx.fillRect(0, 0, 256, 256);

  const tile = 16;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const shade = Math.floor(172 + rand() * 24);
      ctx.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
      ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }

  const tex = configureRepeatTexture(canvas, 6, 6, true);
  track(tex);
  return tex;
}

interface FacadeStyle {
  seed: number;
  wallColor: string;
  accentBandColor: string;
  mullionColor: string;
  glassTop: string;
  glassBottom: string;
  rows: number;
  cols: number;
  windowWidthRatio: number;
  windowHeightRatio: number;
  litRatio: number;
  glassRoughnessByte: number;
  wallRoughnessByte: number;
  isCurtainWall?: boolean;
}

function createFacadeSet(
  style: FacadeStyle,
  track: (t: THREE.Texture) => void,
): FacadeTextureSet {
  const size = 512;
  const [mapCanvas, mapCtx] = makeCanvas(size, size);
  const [roughCanvas, roughCtx] = makeCanvas(size, size);
  const [bumpCanvas, bumpCtx] = makeCanvas(size, size);
  const [emitCanvas, emitCtx] = makeCanvas(size, size);

  const rand = createHashRandom(style.seed);

  // Base wall diffuse, high roughness, high bump, dark emissive
  mapCtx.fillStyle = style.wallColor;
  mapCtx.fillRect(0, 0, size, size);

  const wallR = style.wallRoughnessByte;
  roughCtx.fillStyle = `rgb(${wallR},${wallR},${wallR})`;
  roughCtx.fillRect(0, 0, size, size);

  bumpCtx.fillStyle = '#d8d8d8';
  bumpCtx.fillRect(0, 0, size, size);

  emitCtx.fillStyle = '#000000';
  emitCtx.fillRect(0, 0, size, size);

  // Subtle plaster/concrete texture
  for (let i = 0; i < 3000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    mapCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    mapCtx.fillRect(x, y, 3, 2);
  }

  const cellW = size / style.cols;
  const cellH = size / style.rows;

  for (let r = 0; r < style.rows; r++) {
    const y0 = r * cellH;

    // Horizontal floor slab / spandrel band
    mapCtx.fillStyle = style.accentBandColor;
    mapCtx.fillRect(0, y0, size, Math.max(3, cellH * 0.14));
    bumpCtx.fillStyle = '#ffffff';
    bumpCtx.fillRect(0, y0, size, Math.max(3, cellH * 0.14));

    // Subtle shadow line under floor slab
    mapCtx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    mapCtx.fillRect(0, y0 + Math.max(3, cellH * 0.14), size, 2);

    for (let c = 0; c < style.cols; c++) {
      const x0 = c * cellW;
      const winW = cellW * style.windowWidthRatio;
      const winH = cellH * style.windowHeightRatio;
      const wx = x0 + (cellW - winW) / 2;
      const wy = y0 + (cellH - winH) * 0.58;

      // Window frame / sill
      mapCtx.fillStyle = style.mullionColor;
      mapCtx.fillRect(wx - 2, wy - 2, winW + 4, winH + 4);
      bumpCtx.fillStyle = '#b0b0b0';
      bumpCtx.fillRect(wx - 2, wy - 2, winW + 4, winH + 4);

      // Glazing gradient (sky reflection feel)
      const glassGrad = mapCtx.createLinearGradient(wx, wy, wx, wy + winH);
      glassGrad.addColorStop(0, style.glassTop);
      glassGrad.addColorStop(1, style.glassBottom);
      mapCtx.fillStyle = glassGrad;
      mapCtx.fillRect(wx, wy, winW, winH);

      // Glass roughness (very glossy) & recessed bump
      const gr = style.glassRoughnessByte;
      roughCtx.fillStyle = `rgb(${gr},${gr},${gr})`;
      roughCtx.fillRect(wx, wy, winW, winH);

      bumpCtx.fillStyle = '#404040';
      bumpCtx.fillRect(wx, wy, winW, winH);

      // Interior blinds/curtains & warm lit rooms
      const isLit = rand() < style.litRatio;
      if (isLit) {
        mapCtx.fillStyle = 'rgba(255, 224, 165, 0.24)';
        mapCtx.fillRect(wx, wy, winW, winH);

        const intensity = 0.62 + rand() * 0.38;
        const warmShift = rand();
        const er = Math.floor(255 * intensity);
        const eg = Math.floor((warmShift > 0.35 ? 212 : 236) * intensity);
        const eb = Math.floor((warmShift > 0.35 ? 128 : 185) * intensity);
        emitCtx.fillStyle = `rgb(${er},${eg},${eb})`;
        emitCtx.fillRect(wx + 1, wy + 1, winW - 2, winH - 2);
      } else if (rand() < 0.38) {
        // Subtle curtain / interior depth
        mapCtx.fillStyle = 'rgba(220, 225, 232, 0.14)';
        mapCtx.fillRect(wx, wy, winW * 0.42, winH);
      }

      // Window center mullion
      if (winW > 18) {
        mapCtx.fillStyle = style.mullionColor;
        const midX = wx + winW / 2 - 1;
        mapCtx.fillRect(midX, wy, 2, winH);
        roughCtx.fillStyle = `rgb(${wallR},${wallR},${wallR})`;
        roughCtx.fillRect(midX, wy, 2, winH);
        emitCtx.fillStyle = '#000000';
        emitCtx.fillRect(midX, wy, 2, winH);
      }

      if (style.isCurtainWall && winH > 22) {
        mapCtx.fillStyle = style.mullionColor;
        const midY = wy + winH * 0.52;
        mapCtx.fillRect(wx, midY, winW, 2);
        emitCtx.fillStyle = '#000000';
        emitCtx.fillRect(wx, midY, winW, 2);
      }
    }
  }

  const map = configureRepeatTexture(mapCanvas, 1, 1, true);
  const roughnessMap = configureRepeatTexture(roughCanvas, 1, 1, false);
  const bumpMap = configureRepeatTexture(bumpCanvas, 1, 1, false);
  const emissiveMap = configureRepeatTexture(emitCanvas, 1, 1, true);

  track(map);
  track(roughnessMap);
  track(bumpMap);
  track(emissiveMap);

  return { map, roughnessMap, bumpMap, emissiveMap };
}

export function createProceduralTextureRegistry(): ProceduralTextureRegistry {
  const textures: THREE.Texture[] = [];
  const track = (t: THREE.Texture) => {
    textures.push(t);
  };

  const { map: terrainMap, bumpMap: terrainBumpMap } = createTerrainTextures(track);
  const waterNormalMap = createWaterNormalTexture(track);
  const { map: asphaltMap, bumpMap: asphaltBumpMap } = createAsphaltTextures(track);
  const roofMap = createRoofTexture(track);
  const pavingMap = createPavingTexture(track);

  const towerFacade = createFacadeSet(
    {
      seed: 501,
      wallColor: '#e7e2d8',
      accentBandColor: '#d3ccc0',
      mullionColor: '#485058',
      glassTop: '#33536d',
      glassBottom: '#1c2f40',
      rows: 8,
      cols: 4,
      windowWidthRatio: 0.7,
      windowHeightRatio: 0.56,
      litRatio: 0.52,
      glassRoughnessByte: 34,
      wallRoughnessByte: 220,
    },
    track,
  );

  const ewsFacade = createFacadeSet(
    {
      seed: 502,
      wallColor: '#dfd7cc',
      accentBandColor: '#c7b8a8',
      mullionColor: '#564e48',
      glassTop: '#3c5669',
      glassBottom: '#223340',
      rows: 7,
      cols: 4,
      windowWidthRatio: 0.6,
      windowHeightRatio: 0.5,
      litRatio: 0.48,
      glassRoughnessByte: 38,
      wallRoughnessByte: 224,
    },
    track,
  );

  const commercialFacade = createFacadeSet(
    {
      seed: 503,
      wallColor: '#5e6b78',
      accentBandColor: '#c8a982',
      mullionColor: '#2e3842',
      glassTop: '#4f85a6',
      glassBottom: '#23465e',
      rows: 8,
      cols: 6,
      windowWidthRatio: 0.88,
      windowHeightRatio: 0.74,
      litRatio: 0.56,
      glassRoughnessByte: 24,
      wallRoughnessByte: 150,
      isCurtainWall: true,
    },
    track,
  );

  const mixedFacade = createFacadeSet(
    {
      seed: 504,
      wallColor: '#d8d5dd',
      accentBandColor: '#9b8fb0',
      mullionColor: '#3a3f4a',
      glassTop: '#426b8a',
      glassBottom: '#203b52',
      rows: 8,
      cols: 5,
      windowWidthRatio: 0.78,
      windowHeightRatio: 0.64,
      litRatio: 0.54,
      glassRoughnessByte: 28,
      wallRoughnessByte: 195,
      isCurtainWall: true,
    },
    track,
  );

  const publicFacade = createFacadeSet(
    {
      seed: 505,
      wallColor: '#e5dad0',
      accentBandColor: '#b9696b',
      mullionColor: '#4c4648',
      glassTop: '#3e5e73',
      glassBottom: '#243947',
      rows: 4,
      cols: 6,
      windowWidthRatio: 0.64,
      windowHeightRatio: 0.56,
      litRatio: 0.38,
      glassRoughnessByte: 36,
      wallRoughnessByte: 215,
    },
    track,
  );

  const villaFacade = createFacadeSet(
    {
      seed: 506,
      wallColor: '#f1eadf',
      accentBandColor: '#d8c5ae',
      mullionColor: '#5c493a',
      glassTop: '#36546b',
      glassBottom: '#1d303f',
      rows: 3,
      cols: 3,
      windowWidthRatio: 0.54,
      windowHeightRatio: 0.5,
      litRatio: 0.46,
      glassRoughnessByte: 36,
      wallRoughnessByte: 222,
    },
    track,
  );

  return {
    terrainMap,
    terrainBumpMap,
    waterNormalMap,
    asphaltMap,
    asphaltBumpMap,
    roofMap,
    pavingMap,
    towerFacade,
    ewsFacade,
    commercialFacade,
    mixedFacade,
    publicFacade,
    villaFacade,
    dispose: () => {
      textures.forEach((t) => t.dispose());
    },
  };
}
