import { BiomeProfileId } from '../../types/simulator';

export interface TerrainSample {
  height: number;
  isWater: boolean;
  isRiver: boolean;
  isOcean: boolean;
  isRoad: boolean;
  isCityZone: boolean;
  isForestZone: boolean;
  r: number;
  g: number;
  b: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Fast deterministic 2D value noise (zero heap allocations)
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function noise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

export function ridged2D(x: number, z: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise2D(x * freq, z * freq) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  return sum / norm;
}

/** Smoothly masks generous 3,100m x 4,500m airfield plateaus at departure (z=0) and arrival (z=-18000) */
export function getAirportFlattenFactor(x: number, z: number): number {
  const dxDep = Math.max(0, Math.abs(x - 100) - 1550);
  const dzDep = Math.max(0, Math.abs(z + 200) - 2250);
  const distDep = Math.hypot(dxDep, dzDep);

  const dxArr = Math.max(0, Math.abs(x - 100) - 1550);
  const dzArr = Math.max(0, Math.abs(z + 18200) - 2250);
  const distArr = Math.hypot(dxArr, dzArr);

  return smoothstep(0, 1200, Math.min(distDep, distArr));
}

/** Returns true when world position sits on a major highway corridor */
export function isOnHighway(x: number, z: number, biome: BiomeProfileId): boolean {
  if (getAirportFlattenFactor(x, z) < 0.35) return false;

  const ringDist = Math.hypot(x, z);
  if (Math.abs(ringDist - 4200) < 30 || Math.abs(ringDist - 8800) < 34) {
    return true;
  }
  if (Math.abs(x - 2100) < 26 || Math.abs(z + 3200) < 26) {
    return true;
  }
  if (biome === 'newyork' || biome === 'singapore' || biome === 'dubai' || biome === 'mumbai') {
    if (Math.abs(x + 2600) < 24 || Math.abs(z - 2800) < 24) return true;
  }
  return false;
}

/** Deterministic regional heightfield + surface classifier */
export function sampleTerrain(x: number, z: number, biome: BiomeProfileId): TerrainSample {
  const flatMask = getAirportFlattenFactor(x, z);

  // Far-distance open-world exploration mountain belt (>26km away)
  const distFromOrigin = Math.hypot(x, z);
  const farBlend = smoothstep(26000, 38000, distFromOrigin);

  const nLow = fbm2D(x * 0.00022 + 11.3, z * 0.00022 - 7.1, 4);
  const nDetail = fbm2D(x * 0.0012 - 3.7, z * 0.0012 + 9.4, 3);
  const nRidge = ridged2D(x * 0.00018 + 5.1, z * 0.00018 + 2.2, 4);

  const riverCurveZ = -3450 + Math.sin(x * 0.00045) * 620 + Math.cos(x * 0.00018) * 320;
  const riverCurveX = 2450 + Math.sin(z * 0.00042) * 580;

  let rawHeight = 0;
  let isOcean = false;
  let isRiver = false;
  let isCityZone = false;
  let isForestZone = false;
  let r = 0.24;
  let g = 0.36;
  let b = 0.22;

  if (biome === 'amritsar') {
    // Punjab plains: fertile mustard/wheat patchwork fields, Beas/Ravi canal to NW, distant Dhauladhar snow ridges to NE
    const neMountains = smoothstep(5500, 13000, x - z) * (150 + nRidge * 820);
    const gentlePlains = Math.max(0, nLow - 0.42) * 85 + nDetail * 9;
    rawHeight = gentlePlains + neMountains;

    const canalDist = Math.abs(x + z * 0.65 + 4200);
    if (canalDist < 110 && flatMask > 0.35 && neMountains < 80) {
      isRiver = true;
      rawHeight = -4;
    }

    const cityDist = Math.hypot(x + 2400, z + 2100);
    isCityZone = cityDist < 2000 && !isRiver && flatMask > 0.45;

    if (rawHeight > 380) {
      const snowMix = smoothstep(380, 540, rawHeight);
      r = lerp(0.45, 0.94, snowMix);
      g = lerp(0.43, 0.96, snowMix);
      b = lerp(0.40, 0.99, snowMix);
    } else if (rawHeight > 130) {
      r = 0.36 + nDetail * 0.08;
      g = 0.41 + nDetail * 0.08;
      b = 0.27;
      isForestZone = !isCityZone;
    } else {
      // Golden mustard & emerald wheat fields
      const patchId = (Math.floor(x / 380) * 7 + Math.floor(z / 380) * 13) & 3;
      if (patchId === 0) {
        r = 0.56 + nDetail * 0.06;
        g = 0.52 + nDetail * 0.06;
        b = 0.16;
      } else if (patchId === 1) {
        r = 0.26 + nDetail * 0.05;
        g = 0.46 + nDetail * 0.07;
        b = 0.19;
      } else {
        r = 0.33 + nDetail * 0.06;
        g = 0.44 + nDetail * 0.06;
        b = 0.21;
      }
      isForestZone = nLow > 0.62 && !isCityZone && !isRiver;
    }
  } else if (biome === 'delhi' || biome === 'india') {
    // Gangetic green plains + Yamuna river + dense New Delhi metro + far northern snow-covered Himalayas
    const northMountains = smoothstep(-4800, -12000, z) * (180 + nRidge * 1150);
    const rollingHills = Math.max(0, nLow - 0.45) * 195 + nDetail * 15;
    rawHeight = rollingHills + northMountains;

    const riverDist = Math.abs(z - riverCurveZ);
    if (riverDist < 150 && flatMask > 0.35 && northMountains < 120) {
      isRiver = true;
      rawHeight = -4.5;
    }

    const cityDist = Math.hypot(x - 2450, z + 1800);
    isCityZone = cityDist < 2400 && !isRiver && flatMask > 0.42;

    if (rawHeight > 390) {
      const snowMix = smoothstep(390, 560, rawHeight);
      r = lerp(0.42, 0.94, snowMix);
      g = lerp(0.41, 0.96, snowMix);
      b = lerp(0.40, 0.99, snowMix);
    } else if (rawHeight > 140) {
      r = 0.38 + nDetail * 0.1;
      g = 0.39 + nDetail * 0.08;
      b = 0.31;
      isForestZone = rawHeight < 250 && !isCityZone;
    } else {
      const fieldChecker =
        ((Math.floor(x / 420) + Math.floor(z / 420)) % 2 === 0 ? 0.06 : -0.04);
      r = 0.22 + fieldChecker + nDetail * 0.06;
      g = 0.42 + fieldChecker + nDetail * 0.08;
      b = 0.19;
      isForestZone = nLow > 0.56 && !isCityZone && !isRiver;
    }
  } else if (biome === 'mumbai') {
    // Coastal Arabian Sea bay west/south + Sanjay Gandhi hills & dense coastal financial peninsula
    const westCoastLine = -2250 + Math.sin(z * 0.00038) * 520 + z * 0.12;
    const southBay = z > 3200 + Math.sin(x * 0.0004) * 420;
    const isSea = (x < westCoastLine || southBay) && flatMask > 0.45;
    const harborIsland = Math.hypot(x + 4200, z - 1200) < 920;

    if (isSea && !harborIsland) {
      isOcean = true;
      rawHeight = -6;
    } else if (harborIsland) {
      rawHeight = 8 + nDetail * 14;
      r = 0.18;
      g = 0.41;
      b = 0.21;
      isForestZone = true;
    } else {
      const northHills = smoothstep(-3200, -8200, z) * (110 + nRidge * 480);
      rawHeight = Math.max(2, (nLow - 0.35) * 150 + nDetail * 18 + northHills);

      const cityDist = Math.hypot(x - 1900, z - 1400);
      const bkcDist = Math.hypot(x - 2200, z + 1500);
      isCityZone = (cityDist < 2200 || bkcDist < 1700) && flatMask > 0.42;
      isForestZone = !isCityZone && !isOcean && nLow > 0.50;

      if (rawHeight > 320) {
        r = 0.36;
        g = 0.39;
        b = 0.28;
      } else if (rawHeight < 5.5) {
        // Sandy Chowpatty-style coastal shoreline
        r = 0.74;
        g = 0.67;
        b = 0.49;
      } else {
        r = 0.18 + nDetail * 0.05;
        g = 0.43 + nDetail * 0.07;
        b = 0.20;
      }
    }
  } else if (biome === 'dubai') {
    // Arabian golden sand dunes + Persian Gulf & Palm/Crescent artificial islands
    const coastLine = -3200 + Math.sin(x * 0.00035) * 450 + x * 0.25;
    const isGulf = z < coastLine && flatMask > 0.45;

    const palmCenter = Math.hypot(x - 2100, z + 5600);
    const islandB = Math.hypot(x + 2400, z + 6200);
    const isIsland = palmCenter < 950 || islandB < 780;

    if (isGulf && !isIsland) {
      isOcean = true;
      rawHeight = -6;
    } else if (isIsland) {
      rawHeight = 3.5 + nDetail * 4;
      r = 0.84;
      g = 0.74;
      b = 0.52;
      isCityZone = palmCenter < 680;
    } else {
      const duneWave = Math.sin(x * 0.0032 + nLow * 6) * 14 + nRidge * 145;
      const farMountains = smoothstep(8200, 15000, distFromOrigin) * nRidge * 520;
      rawHeight = Math.max(2, duneWave + farMountains);
      r = 0.82 + nDetail * 0.08;
      g = 0.69 + nDetail * 0.07;
      b = 0.45 + nDetail * 0.04;
      if (rawHeight > 320) {
        r = 0.54;
        g = 0.45;
        b = 0.36;
      }
      const cityDist = Math.hypot(x - 2100, z + 1800);
      isCityZone = cityDist < 2400 && flatMask > 0.42;
      isForestZone = false;
    }
  } else if (biome === 'london') {
    // Green rolling British hills, meandering Thames river, dense London metro
    const riverDist = Math.abs(z - riverCurveZ);
    rawHeight = Math.max(2, (nLow - 0.34) * 185 + nDetail * 18);

    if (riverDist < 135 && flatMask > 0.35) {
      isRiver = true;
      rawHeight = -4.5;
    }

    const cityDist = Math.hypot(x - 2350, z + 2100);
    isCityZone = cityDist < 2400 && !isRiver && flatMask > 0.42;
    isForestZone = !isCityZone && !isRiver && nLow > 0.52;

    const patch = (Math.floor(x / 520) + Math.floor(z / 520)) % 2 === 0 ? 0.04 : -0.03;
    r = 0.21 + patch + nDetail * 0.05;
    g = 0.41 + patch + nDetail * 0.07;
    b = 0.20 + nDetail * 0.03;
  } else if (biome === 'paris') {
    const seineDist = Math.abs(z - riverCurveZ);
    const ileDist = Math.hypot(x - 2100, z - riverCurveZ);
    rawHeight = Math.max(2, (nLow - 0.36) * 165 + nDetail * 15);

    if (seineDist < 140 && ileDist > 260 && flatMask > 0.35) {
      isRiver = true;
      rawHeight = -4.5;
    }

    const cityDist = Math.hypot(x - 2350, z + 2200);
    isCityZone = cityDist < 2400 && !isRiver && flatMask > 0.42;
    isForestZone = !isCityZone && !isRiver && nLow > 0.53;

    const fieldTone = (Math.floor(x / 460) + Math.floor(z / 460)) % 2 === 0 ? 0.05 : -0.03;
    r = 0.27 + fieldTone + nDetail * 0.05;
    g = 0.43 + fieldTone + nDetail * 0.06;
    b = 0.21;
  } else if (biome === 'newyork') {
    const channelMask =
      Math.abs(x - riverCurveX) < 340 ||
      Math.abs(z + 4200 + Math.sin(x * 0.0003) * 480) < 380 ||
      z < -7200;

    const manhattanMask = Math.hypot((x - 2450) * 1.4, (z + 2500) * 0.55) < 1900;
    const outerIsland = Math.hypot(x + 2800, z + 5600) < 1200;

    if (channelMask && !manhattanMask && !outerIsland && flatMask > 0.42) {
      isOcean = true;
      rawHeight = -6;
    } else {
      const hills = smoothstep(5800, 13000, Math.abs(x) + Math.max(0, z)) * nRidge * 580;
      rawHeight = Math.max(3, (nLow - 0.4) * 110 + hills);
      isCityZone = (manhattanMask || outerIsland) && flatMask > 0.42;
      isForestZone = !isCityZone && !isOcean && nLow > 0.48;

      if (rawHeight > 360) {
        const snow = smoothstep(360, 500, rawHeight);
        r = lerp(0.38, 0.92, snow);
        g = lerp(0.40, 0.94, snow);
        b = lerp(0.38, 0.98, snow);
      } else {
        r = 0.23 + nDetail * 0.05;
        g = 0.39 + nDetail * 0.07;
        b = 0.22;
      }
    }
  } else if (biome === 'mountain') {
    // High Himalayan alpine valley: steep snow-covered mountain ranges flanking a scenic clear approach valley along X ~ 0
    const corridorWidth = 1050;
    const valleyWall = smoothstep(corridorWidth, 4200, Math.abs(x));
    const ridgeMassif = (260 + nRidge * 1150) * valleyWall + nLow * 160;
    rawHeight = Math.max(12, ridgeMassif + nDetail * 24);

    // Alpine glacier river winding alongside western ridge
    const glacierRiverDist = Math.abs(x + 760 + Math.sin(z * 0.0005) * 180);
    if (glacierRiverDist < 75 && flatMask > 0.35 && rawHeight < 95) {
      isRiver = true;
      rawHeight = -4;
    }

    const townDist = Math.hypot(x - 1650, z + 1850);
    isCityZone = townDist < 1100 && !isRiver && flatMask > 0.45 && rawHeight < 140;
    isForestZone = !isCityZone && !isRiver && rawHeight > 14 && rawHeight < 290;

    if (rawHeight > 310) {
      const snowMix = smoothstep(310, 480, rawHeight);
      r = lerp(0.41, 0.94, snowMix);
      g = lerp(0.42, 0.96, snowMix);
      b = lerp(0.45, 0.99, snowMix);
    } else if (rawHeight > 145) {
      r = 0.36 + nDetail * 0.08;
      g = 0.39 + nDetail * 0.07;
      b = 0.34 + nDetail * 0.05;
    } else {
      r = 0.24 + nDetail * 0.05;
      g = 0.38 + nDetail * 0.07;
      b = 0.24;
    }
  } else {
    // Singapore
    const islandNoise = fbm2D(x * 0.00028 + 3.1, z * 0.00028 + 8.4, 3);
    const mainIsland = Math.hypot((x - 300) * 0.6, (z + 600) * 0.65) < 3400;
    const resortIsland = Math.hypot(x - 2400, z + 5900) < 1100;
    const northIsland = Math.hypot(x + 2800, z + 5200) < 1350;

    const isLand =
      flatMask < 0.5 || mainIsland || resortIsland || northIsland || islandNoise > 0.58;

    if (!isLand) {
      isOcean = true;
      rawHeight = -6;
    } else {
      rawHeight = Math.max(2, (nLow - 0.38) * 135 + nDetail * 20);
      const cityDist = Math.hypot(x - 2250, z + 2100);
      isCityZone = cityDist < 2050 && flatMask > 0.42;
      isForestZone = !isCityZone && !isOcean && rawHeight > 6;

      if (rawHeight < 5.5) {
        r = 0.76;
        g = 0.71;
        b = 0.52;
      } else {
        r = 0.14 + nDetail * 0.04;
        g = 0.41 + nDetail * 0.08;
        b = 0.19;
      }
    }
  }

  // Far-horizon mountain belt (>26km)
  if (farBlend > 0.05 && !isOcean && !isRiver) {
    const alpineAdd = farBlend * nRidge * 780;
    rawHeight += alpineAdd;
    if (rawHeight > 380) {
      const snowMix = smoothstep(380, 560, rawHeight);
      r = lerp(r, 0.94, snowMix);
      g = lerp(g, 0.96, snowMix);
      b = lerp(b, 0.99, snowMix);
    }
  }

  const height = rawHeight * flatMask;
  if (flatMask < 0.35) {
    isForestZone = false;
  }

  const isRoad = !isOcean && !isRiver && isOnHighway(x, z, biome);
  if (isRoad) {
    r = 0.21;
    g = 0.23;
    b = 0.27;
  } else if (isCityZone && !isOcean && !isRiver) {
    r = lerp(r, 0.36, 0.65);
    g = lerp(g, 0.38, 0.65);
    b = lerp(b, 0.41, 0.65);
  }

  return {
    height,
    isWater: isOcean || isRiver,
    isRiver,
    isOcean,
    isRoad,
    isCityZone,
    isForestZone,
    r: clamp(r, 0, 1),
    g: clamp(g, 0, 1),
    b: clamp(b, 0, 1),
  };
}

/** Human-readable geographical zone label for the HUD readout */
export function describeWorldZone(x: number, z: number, biome: BiomeProfileId): string {
  const sample = sampleTerrain(x, z, biome);
  if (getAirportFlattenFactor(x, z) < 0.25) return 'INTERNATIONAL AIRPORT COMPLEX';
  if (sample.isOcean) {
    if (biome === 'mumbai') return 'ARABIAN SEA COAST';
    if (biome === 'dubai') return 'PERSIAN GULF & ISLANDS';
    return 'OPEN OCEAN & STRAITS';
  }
  if (sample.isRiver) {
    if (biome === 'london') return 'THAMES RIVER VALLEY';
    if (biome === 'delhi' || biome === 'india') return 'YAMUNA RIVER CORRIDOR';
    if (biome === 'amritsar') return 'PUNJAB CANAL CORRIDOR';
    return 'RIVER CORRIDOR';
  }
  if (sample.height > 390) return 'SNOW-CAPPED PEAKS';
  if (sample.height > 150) return 'MOUNTAIN HIGHLANDS';
  if (sample.isCityZone) return 'METROPOLITAN SKYLINE';
  if (biome === 'dubai') return 'ARABIAN DESERT DUNES';
  if (biome === 'amritsar') return 'PUNJAB FARMLAND PLAINS';
  if (biome === 'mountain') return 'HIMALAYAN ALPINE VALLEY';
  if (sample.isForestZone) return 'FOREST & HILLS';
  return 'GREEN PLAINS & ROADS';
}
