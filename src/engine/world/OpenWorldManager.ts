import * as THREE from 'three';
import { BiomeProfileId, TimeOfDay } from '../../types/simulator';
import {
  buildTerrainChunk,
  BuiltChunk,
  CHUNK_SIZE,
  createSharedWorldAssets,
  SharedWorldAssets,
} from './ChunkBuilder';

export class OpenWorldManager {
  public root = new THREE.Group();
  private assets: SharedWorldAssets;
  private biome: BiomeProfileId;
  private isSoftwareGl: boolean;
  private chunks = new Map<string, BuiltChunk>();
  private landmarkGroup: THREE.Group | null = null;
  private chunkRadius = 4; // 9x9 chunks (~20km x 20km active LOD terrain around aircraft)

  constructor(biome: BiomeProfileId, isSoftwareGl: boolean) {
    this.biome = biome;
    this.isSoftwareGl = isSoftwareGl;
    this.assets = createSharedWorldAssets();
    this.rebuildBiome(biome);
  }

  public rebuildBiome(biome: BiomeProfileId, offsetZ = 0, focusX = 0, focusZ = 0): void {
    this.biome = biome;
    for (const chunk of this.chunks.values()) {
      this.root.remove(chunk.lod);
      chunk.dispose();
    }
    this.chunks.clear();

    if (this.landmarkGroup) {
      this.root.remove(this.landmarkGroup);
      this.landmarkGroup = null;
    }
    this.landmarkGroup = this.buildRegionalLandmarks(biome);
    this.landmarkGroup.position.set(0, 0, offsetZ);
    this.root.add(this.landmarkGroup);

    // Pre-build initial ring around active airport sector
    this.streamChunksAround(focusX, focusZ, 99);
  }

  public switchSectorBiome(biome: BiomeProfileId, offsetZ: number, focusPos: THREE.Vector3): void {
    this.rebuildBiome(biome, offsetZ, focusPos.x, focusPos.z);
  }

  public setTimeOfDay(timeOfDay: TimeOfDay): void {
    const night = timeOfDay === 'night';
    const sunset = timeOfDay === 'sunset';
    const morning = timeOfDay === 'morning';
    this.assets.skyscraperMat.emissiveIntensity = night
      ? 0.88
      : sunset
        ? 0.38
        : morning
          ? 0.24
          : 0.04;
    this.assets.residentialMat.emissiveIntensity = night
      ? 0.58
      : sunset
        ? 0.24
        : morning
          ? 0.16
          : 0.02;
  }

  public update(camera: THREE.Camera, focusPos: THREE.Vector3): void {
    this.streamChunksAround(focusPos.x, focusPos.z, 3);
    for (const chunk of this.chunks.values()) {
      chunk.lod.update(camera);
    }
  }

  private streamChunksAround(wx: number, wz: number, maxNewPerFrame: number): void {
    const centerCx = Math.round(wx / CHUNK_SIZE);
    const centerCz = Math.round(wz / CHUNK_SIZE);

    // Unload chunks out of active radius
    for (const [key, chunk] of this.chunks.entries()) {
      if (
        Math.abs(chunk.cx - centerCx) > this.chunkRadius ||
        Math.abs(chunk.cz - centerCz) > this.chunkRadius
      ) {
        this.root.remove(chunk.lod);
        chunk.dispose();
        this.chunks.delete(key);
      }
    }

    // Load missing chunks nearest-first with frame budget to maintain smooth 60fps
    let builtCount = 0;
    for (let r = 0; r <= this.chunkRadius; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const cx = centerCx + dx;
          const cz = centerCz + dz;
          const key = `${cx},${cz}`;
          if (this.chunks.has(key)) continue;

          const chunk = buildTerrainChunk(cx, cz, this.biome, this.assets, this.isSoftwareGl);
          this.chunks.set(key, chunk);
          this.root.add(chunk.lod);

          builtCount++;
          if (builtCount >= maxNewPerFrame) return;
        }
      }
    }
  }

  /** Builds multi-part iconic architectural landmarks tailored to each region */
  private buildRegionalLandmarks(biome: BiomeProfileId): THREE.Group {
    const g = new THREE.Group();
    const metal = this.assets.bridgeSteelMat;
    const glass = this.assets.skyscraperMat;
    const stone = this.assets.residentialMat;

    if (biome === 'dubai') {
      // Stepped Supertall Needle Spire (Burj-style)
      const baseX = 2100;
      const baseZ = -1800;
      const tiers = [
        { w: 72, h: 140, y: 70 },
        { w: 50, h: 160, y: 210 },
        { w: 32, h: 170, y: 365 },
        { w: 16, h: 150, y: 515 },
        { w: 4, h: 120, y: 640 },
      ];
      for (const t of tiers) {
        const seg = new THREE.Mesh(this.assets.unitBoxGeo, glass);
        seg.scale.set(t.w, t.h, t.w);
        seg.position.set(baseX, t.y, baseZ);
        g.add(seg);
      }
    } else if (biome === 'amritsar') {
      // Golden Pavilion Heritage Complex & Sarovar Courtyard
      const bx = -2400;
      const bz = -2100;
      const base = new THREE.Mesh(this.assets.unitBoxGeo, stone);
      base.scale.set(130, 10, 130);
      base.position.set(bx, 5, bz);
      const sanctum = new THREE.Mesh(this.assets.unitBoxGeo, glass);
      sanctum.scale.set(54, 42, 54);
      sanctum.position.set(bx, 30, bz);
      const dome = new THREE.Mesh(this.assets.unitBoxGeo, metal);
      dome.scale.set(28, 28, 28);
      dome.position.set(bx, 62, bz);
      g.add(base, sanctum, dome);
    } else if (biome === 'mumbai') {
      // Bandra-Worli Cable-Stayed Sea Link Pylons + Coastal Twin Supertalls
      const seaBridgeX = -2250;
      const seaBridgeZ = 1200;
      for (const offset of [-140, 140]) {
        const pylon = new THREE.Mesh(this.assets.unitBoxGeo, metal);
        pylon.scale.set(14, 155, 18);
        pylon.position.set(seaBridgeX + offset, 78, seaBridgeZ);
        g.add(pylon);
      }
      const deck = new THREE.Mesh(this.assets.unitBoxGeo, this.assets.roadMat);
      deck.scale.set(640, 4, 28);
      deck.position.set(seaBridgeX, 26, seaBridgeZ);
      const twinA = new THREE.Mesh(this.assets.unitBoxGeo, glass);
      twinA.scale.set(52, 290, 48);
      twinA.position.set(1900, 145, 1400);
      const twinB = new THREE.Mesh(this.assets.unitBoxGeo, glass);
      twinB.scale.set(48, 265, 48);
      twinB.position.set(2020, 132, 1480);
      g.add(deck, twinA, twinB);
    } else if (biome === 'paris') {
      // Tapered Steel Lattice Spire Landmark
      const baseX = 2350;
      const baseZ = -2200;
      for (const [sx, sz] of [
        [-28, -28],
        [28, -28],
        [-28, 28],
        [28, 28],
      ]) {
        const leg = new THREE.Mesh(this.assets.unitBoxGeo, metal);
        leg.scale.set(12, 120, 12);
        leg.position.set(baseX + sx * 0.7, 60, baseZ + sz * 0.7);
        g.add(leg);
      }
      const mid = new THREE.Mesh(this.assets.unitBoxGeo, metal);
      mid.scale.set(34, 130, 34);
      mid.position.set(baseX, 175, baseZ);
      const top = new THREE.Mesh(this.assets.unitBoxGeo, metal);
      top.scale.set(12, 120, 12);
      top.position.set(baseX, 295, baseZ);
      g.add(mid, top);
    } else if (biome === 'london') {
      // Shard-style Tapered Glass Pyramid
      const shard = new THREE.Mesh(this.assets.unitBoxGeo, glass);
      shard.scale.set(48, 310, 48);
      shard.position.set(2350, 155, -2100);
      const spire = new THREE.Mesh(this.assets.unitBoxGeo, metal);
      spire.scale.set(14, 95, 14);
      spire.position.set(2350, 355, -2100);
      g.add(shard, spire);
    } else if (biome === 'singapore') {
      // Triple Waterfront Towers topped by a Skybridge Boat Deck
      const bx = 2250;
      const bz = -2100;
      for (const offset of [-55, 0, 55]) {
        const tower = new THREE.Mesh(this.assets.unitBoxGeo, glass);
        tower.scale.set(34, 210, 42);
        tower.position.set(bx + offset, 105, bz);
        g.add(tower);
      }
      const skybridge = new THREE.Mesh(this.assets.unitBoxGeo, metal);
      skybridge.scale.set(175, 16, 48);
      skybridge.position.set(bx, 218, bz);
      g.add(skybridge);
    } else if (biome === 'delhi' || biome === 'india') {
      // Grand Sandstone Monumental Archway & Dome Complex in Delhi
      const bx = 2450;
      const bz = -1800;
      const plinth = new THREE.Mesh(this.assets.unitBoxGeo, stone);
      plinth.scale.set(95, 22, 65);
      plinth.position.set(bx, 11, bz);
      const archL = new THREE.Mesh(this.assets.unitBoxGeo, stone);
      archL.scale.set(22, 68, 28);
      archL.position.set(bx - 24, 52, bz);
      const archR = new THREE.Mesh(this.assets.unitBoxGeo, stone);
      archR.scale.set(22, 68, 28);
      archR.position.set(bx + 24, 52, bz);
      const crown = new THREE.Mesh(this.assets.unitBoxGeo, stone);
      crown.scale.set(78, 20, 30);
      crown.position.set(bx, 94, bz);
      g.add(plinth, archL, archR, crown);
    } else {
      // New York Midtown Stepped Art-Deco Supertall Spire
      const bx = 2450;
      const bz = -2500;
      const body = new THREE.Mesh(this.assets.unitBoxGeo, glass);
      body.scale.set(58, 290, 58);
      body.position.set(bx, 145, bz);
      const crown = new THREE.Mesh(this.assets.unitBoxGeo, metal);
      crown.scale.set(24, 80, 24);
      crown.position.set(bx, 330, bz);
      const needle = new THREE.Mesh(this.assets.unitBoxGeo, metal);
      needle.scale.set(5, 75, 5);
      needle.position.set(bx, 405, bz);
      g.add(body, crown, needle);
    }

    return g;
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.root.remove(chunk.lod);
      chunk.dispose();
    }
    this.chunks.clear();
    this.assets.dispose();
  }
}
