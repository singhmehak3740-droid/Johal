import * as THREE from 'three';
import { BiomeProfileId } from '../../types/simulator';
import { isOnHighway, noise2D, sampleTerrain } from './TerrainBiomes';

export const CHUNK_SIZE = 2200;

export interface SharedWorldAssets {
  terrainMat: THREE.MeshStandardMaterial;
  waterMat: THREE.MeshPhysicalMaterial;
  skyscraperMat: THREE.MeshStandardMaterial;
  residentialMat: THREE.MeshStandardMaterial;
  roadMat: THREE.MeshStandardMaterial;
  bridgeSteelMat: THREE.MeshStandardMaterial;
  trunkMat: THREE.MeshStandardMaterial;
  foliageMat: THREE.MeshStandardMaterial;
  unitBoxGeo: THREE.BoxGeometry;
  trunkGeo: THREE.CylinderGeometry;
  foliageGeo: THREE.ConeGeometry;
  waterPlaneGeo: THREE.PlaneGeometry;
  dispose: () => void;
}

export function createSharedWorldAssets(): SharedWorldAssets {
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.03,
  });

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b486b,
    roughness: 0.14,
    metalness: 0.38,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  const skyscraperMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.65,
    emissive: new THREE.Color(0xfde68a),
    emissiveIntensity: 0.06,
  });

  const residentialMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.08,
    emissive: new THREE.Color(0xfbbf24),
    emissiveIntensity: 0.03,
  });

  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x2a3038,
    roughness: 0.86,
    metalness: 0.05,
  });

  const bridgeSteelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.75,
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x4a3525,
    roughness: 0.92,
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.02,
  });

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.68, 4.8, 5);
  const foliageGeo = new THREE.ConeGeometry(4.6, 12.5, 6);
  const waterPlaneGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE);
  waterPlaneGeo.rotateX(-Math.PI / 2);

  return {
    terrainMat,
    waterMat,
    skyscraperMat,
    residentialMat,
    roadMat,
    bridgeSteelMat,
    trunkMat,
    foliageMat,
    unitBoxGeo,
    trunkGeo,
    foliageGeo,
    waterPlaneGeo,
    dispose: () => {
      terrainMat.dispose();
      waterMat.dispose();
      skyscraperMat.dispose();
      residentialMat.dispose();
      roadMat.dispose();
      bridgeSteelMat.dispose();
      trunkMat.dispose();
      foliageMat.dispose();
      unitBoxGeo.dispose();
      trunkGeo.dispose();
      foliageGeo.dispose();
      waterPlaneGeo.dispose();
    },
  };
}

function buildTerrainGeometry(
  originX: number,
  originZ: number,
  segments: number,
  biome: BiomeProfileId
): { geo: THREE.BufferGeometry; hasWater: boolean } {
  const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  let hasWater = false;

  for (let i = 0; i < count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wx = originX + lx;
    const wz = originZ + lz;

    const s = sampleTerrain(wx, wz, biome);
    pos.setY(i, s.height);
    if (s.isWater) hasWater = true;

    colors[i * 3] = s.r;
    colors[i * 3 + 1] = s.g;
    colors[i * 3 + 2] = s.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return { geo, hasWater };
}

function buildSuspensionBridge(
  x: number,
  z: number,
  horizontal: boolean,
  assets: SharedWorldAssets
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  if (!horizontal) group.rotation.y = Math.PI / 2;

  const deck = new THREE.Mesh(assets.unitBoxGeo, assets.roadMat);
  deck.scale.set(24, 3.2, 340);
  deck.position.y = 22;
  group.add(deck);

  for (const pz of [-95, 95]) {
    const towerL = new THREE.Mesh(assets.unitBoxGeo, assets.bridgeSteelMat);
    towerL.scale.set(3.2, 68, 4.2);
    towerL.position.set(-10.5, 34, pz);

    const towerR = new THREE.Mesh(assets.unitBoxGeo, assets.bridgeSteelMat);
    towerR.scale.set(3.2, 68, 4.2);
    towerR.position.set(10.5, 34, pz);

    const cross = new THREE.Mesh(assets.unitBoxGeo, assets.bridgeSteelMat);
    cross.scale.set(24, 3.4, 3.5);
    cross.position.set(0, 62, pz);

    group.add(towerL, towerR, cross);
  }

  return group;
}

export interface BuiltChunk {
  key: string;
  cx: number;
  cz: number;
  lod: THREE.LOD;
  dispose: () => void;
}

export function buildTerrainChunk(
  cx: number,
  cz: number,
  biome: BiomeProfileId,
  assets: SharedWorldAssets,
  isSoftwareGl: boolean
): BuiltChunk {
  const key = `${cx},${cz}`;
  const originX = cx * CHUNK_SIZE;
  const originZ = cz * CHUNK_SIZE;

  const lod = new THREE.LOD();
  lod.position.set(originX, 0, originZ);

  const chunkGeometries: THREE.BufferGeometry[] = [];
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // --- LOD 0: High Detail (Terrain 32x32, Skyscrapers, Residential, Bridges, Forests) ---
  const level0 = new THREE.Group();
  const { geo: geo0, hasWater } = buildTerrainGeometry(originX, originZ, 32, biome);
  chunkGeometries.push(geo0);

  const mesh0 = new THREE.Mesh(geo0, assets.terrainMat);
  mesh0.receiveShadow = true;
  level0.add(mesh0);

  if (hasWater) {
    const water0 = new THREE.Mesh(assets.waterPlaneGeo, assets.waterMat);
    water0.position.y = -0.35;
    level0.add(water0);
  }

  // Sample grid inside chunk for skyscrapers, residential blocks, forests, and bridges
  const skyTransforms: Array<{ x: number; y: number; z: number; w: number; h: number; d: number; color: number }> = [];
  const resTransforms: Array<{ x: number; y: number; z: number; w: number; h: number; d: number; color: number }> = [];
  const treeTransforms: Array<{ x: number; y: number; z: number; s: number; gShift: number }> = [];

  const step = 135;
  for (let lx = -CHUNK_SIZE * 0.46; lx <= CHUNK_SIZE * 0.46; lx += step) {
    for (let lz = -CHUNK_SIZE * 0.46; lz <= CHUNK_SIZE * 0.46; lz += step) {
      const wx = originX + lx;
      const wz = originZ + lz;
      const s = sampleTerrain(wx, wz, biome);
      if (s.isWater || s.isRoad) continue;

      const rng = noise2D(wx * 0.017, wz * 0.017);

      if (s.isCityZone) {
        if (rng > 0.62) {
          // Tall Skyscraper
          const maxH =
            biome === 'dubai'
              ? 320
              : biome === 'newyork' || biome === 'mumbai'
                ? 280
                : biome === 'amritsar'
                  ? 145
                  : 215;
          const h = 75 + rng * (maxH - 75);
          const w = 28 + rng * 18;
          const color =
            biome === 'dubai'
              ? 0xdbeafe
              : biome === 'paris'
                ? 0xd6d3d1
                : biome === 'mumbai'
                  ? 0xcbd5e1
                  : 0x64748b;
          skyTransforms.push({ x: lx, y: s.height + h * 0.5, z: lz, w, h, d: w * 0.92, color });
        } else if (rng > 0.22) {
          // Residential Apartment / Row House Block
          const h = 14 + rng * 32;
          const w = 22 + rng * 16;
          const color =
            biome === 'india' || biome === 'delhi'
              ? 0xd97757
              : biome === 'amritsar'
                ? 0xe7c99f
                : biome === 'mumbai'
                  ? 0xc2b29b
                  : biome === 'london'
                    ? 0xa87654
                    : biome === 'paris'
                      ? 0xe7dec8
                      : 0x94a3b8;
          resTransforms.push({ x: lx, y: s.height + h * 0.5, z: lz, w, h, d: w * 0.85, color });
        }
      } else if (s.isForestZone && rng > 0.48 && s.height < 350) {
        const sc = 0.9 + rng * 0.8;
        treeTransforms.push({ x: lx, y: s.height, z: lz, s: sc, gShift: 0.75 + rng * 0.4 });
      }
    }
  }

  // Skyscrapers InstancedMesh (LOD 0)
  if (skyTransforms.length > 0) {
    const skyInst = new THREE.InstancedMesh(assets.unitBoxGeo, assets.skyscraperMat, skyTransforms.length);
    skyInst.castShadow = !isSoftwareGl;
    skyTransforms.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.rotation.set(0, (idx % 4) * 0.1, 0);
      dummy.updateMatrix();
      skyInst.setMatrixAt(idx, dummy.matrix);
      col.setHex(b.color);
      skyInst.setColorAt(idx, col);
    });
    skyInst.instanceMatrix.needsUpdate = true;
    if (skyInst.instanceColor) skyInst.instanceColor.needsUpdate = true;
    skyInst.computeBoundingSphere();
    level0.add(skyInst);
  }

  // Residential Buildings InstancedMesh (LOD 0)
  if (resTransforms.length > 0) {
    const resInst = new THREE.InstancedMesh(assets.unitBoxGeo, assets.residentialMat, resTransforms.length);
    resTransforms.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.rotation.set(0, (idx % 3) * 0.15, 0);
      dummy.updateMatrix();
      resInst.setMatrixAt(idx, dummy.matrix);
      col.setHex(b.color);
      resInst.setColorAt(idx, col);
    });
    resInst.instanceMatrix.needsUpdate = true;
    if (resInst.instanceColor) resInst.instanceColor.needsUpdate = true;
    resInst.computeBoundingSphere();
    level0.add(resInst);
  }

  // Forests InstancedMesh (LOD 0)
  if (treeTransforms.length > 0) {
    const trunkInst = new THREE.InstancedMesh(assets.trunkGeo, assets.trunkMat, treeTransforms.length);
    const folInst = new THREE.InstancedMesh(assets.foliageGeo, assets.foliageMat, treeTransforms.length);
    treeTransforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y + 2.4 * t.s, t.z);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(t.x, t.y + 8.6 * t.s, t.z);
      dummy.updateMatrix();
      folInst.setMatrixAt(idx, dummy.matrix);

      col.setRGB(0.14 * t.gShift, 0.36 * t.gShift, 0.16 * t.gShift);
      folInst.setColorAt(idx, col);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    folInst.instanceMatrix.needsUpdate = true;
    if (folInst.instanceColor) folInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    folInst.computeBoundingSphere();
    level0.add(trunkInst, folInst);
  }

  // Highway Bridges over rivers/ocean channels inside LOD 0
  for (let bx = -CHUNK_SIZE * 0.35; bx <= CHUNK_SIZE * 0.35; bx += 550) {
    for (let bz = -CHUNK_SIZE * 0.35; bz <= CHUNK_SIZE * 0.35; bz += 550) {
      const wx = originX + bx;
      const wz = originZ + bz;
      const s = sampleTerrain(wx, wz, biome);
      if (s.isWater && isOnHighway(wx, wz, biome)) {
        level0.add(buildSuspensionBridge(bx, bz, Math.abs(wz + 2900) < 40, assets));
      }
    }
  }

  lod.addLevel(level0, 0);

  // --- LOD 1: Medium Detail (Terrain 14x14 + Simplified City Skyline Massing) ---
  const level1 = new THREE.Group();
  const { geo: geo1 } = buildTerrainGeometry(originX, originZ, 14, biome);
  chunkGeometries.push(geo1);
  level1.add(new THREE.Mesh(geo1, assets.terrainMat));

  if (hasWater) {
    const water1 = new THREE.Mesh(assets.waterPlaneGeo, assets.waterMat);
    water1.position.y = -0.35;
    level1.add(water1);
  }

  if (skyTransforms.length > 0) {
    const skyMed = new THREE.InstancedMesh(assets.unitBoxGeo, assets.skyscraperMat, skyTransforms.length);
    skyTransforms.forEach((b, idx) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      skyMed.setMatrixAt(idx, dummy.matrix);
      col.setHex(b.color);
      skyMed.setColorAt(idx, col);
    });
    skyMed.instanceMatrix.needsUpdate = true;
    if (skyMed.instanceColor) skyMed.instanceColor.needsUpdate = true;
    skyMed.computeBoundingSphere();
    level1.add(skyMed);
  }

  lod.addLevel(level1, 3500);

  // --- LOD 2: Low Detail Horizon Terrain (6x6 grid for distant mountains, snow peaks & oceans) ---
  const level2 = new THREE.Group();
  const { geo: geo2 } = buildTerrainGeometry(originX, originZ, 6, biome);
  chunkGeometries.push(geo2);
  level2.add(new THREE.Mesh(geo2, assets.terrainMat));

  if (hasWater) {
    const water2 = new THREE.Mesh(assets.waterPlaneGeo, assets.waterMat);
    water2.position.y = -0.35;
    level2.add(water2);
  }

  lod.addLevel(level2, 7200);

  return {
    key,
    cx,
    cz,
    lod,
    dispose: () => {
      chunkGeometries.forEach((g) => g.dispose());
    },
  };
}
