import * as THREE from 'three';
import { AIRCRAFT_CATALOG } from '../../data/aircraftCatalog';
import { AirportSpec, GateSpec, TimeOfDay, WeatherPreset } from '../../types/simulator';
import {
  createAirportSignTexture,
  createGateApronMarkTexture,
  createRunwayTexture,
  ProceduralTextureSet,
} from '../textures';
import { buildPassengerAircraft } from './AircraftBuilder';

export interface AnimatedVehicle {
  group: THREE.Group;
  beacon: THREE.Mesh;
  waypoints: THREE.Vector3[];
  speedMps: number;
  progress: number;
}

export interface BuiltAirportWorld {
  root: THREE.Group;
  radarDish: THREE.Group;
  towerBeacon: THREE.Group;
  vehicles: AnimatedVehicle[];
  apronFloods: THREE.PointLight[];
  runwayLightMaterials: THREE.MeshBasicMaterial[];
  haloSprites: THREE.Sprite[];
  terminalGlassMat: THREE.MeshStandardMaterial;
  setAtmosphere: (timeOfDay: TimeOfDay, weather: WeatherPreset, cloudsEnabled: boolean) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

function parseRunwayEnds(id: string): [string, string] {
  const parts = id.split('/');
  return [parts[0] || '27', parts[1] || '09'];
}

export function buildAirportWorld(
  airport: AirportSpec,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
  selectedGateId?: string
): BuiltAirportWorld {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const activeGateId =
    selectedGateId && airport.gates.some((g) => g.id === selectedGateId)
      ? selectedGateId
      : airport.gates.find((g) => g.id === 'A4')?.id ?? airport.gates[0]?.id ?? 'A1';

  // 1. Graded Airport Plateau Turf (blends cleanly into OpenWorldManager terrain)
  const turfColor =
    airport.biome === 'dubai'
      ? 0xd9c39b
      : airport.biome === 'amritsar'
        ? 0xcfd198
        : 0xffffff;
  const terrainGeo = track(new THREE.PlaneGeometry(3100, 4500));
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.terrain,
      color: turfColor,
      roughness: 0.94,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.position.set(100, 0.012, -200);
  terrain.receiveShadow = true;
  root.add(terrain);

  // Shared materials
  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: airport.biome === 'amritsar' ? 0xd6cfc2 : 0xcbd5e1,
      roughness: 0.72,
      metalness: 0.1,
    })
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color:
        airport.layoutType === 'single-crosswind'
          ? 0xb45309
          : airport.layoutType === 'midfield-twin'
            ? 0xd97706
            : airport.layoutType === 'central-island'
              ? 0xb91c1c
              : airport.layoutType === 'parallel-concourse'
                ? 0x0284c7
                : 0x0f766e,
      roughness: 0.42,
      metalness: 0.35,
    })
  );
  const roofMat = track(
    new THREE.MeshStandardMaterial({
      color: airport.layoutType === 'parallel-concourse' ? 0x94a3b8 : 0x334155,
      roughness: 0.4,
      metalness: 0.62,
    })
  );
  const terminalGlassMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.terminalGlass,
      roughness: 0.15,
      metalness: 0.68,
      emissive: new THREE.Color(0xfef08a),
      emissiveMap: textures.terminalGlass,
      emissiveIntensity: 0.18,
    })
  );
  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.32,
      metalness: 0.8,
    })
  );
  const apronMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.apron,
      roughness: 0.88,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const taxiMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x343b46,
      roughness: 0.86,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const yellowLineMat = track(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  const redStopMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const whitePaintMat = track(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));

  // Lighting track arrays
  const runwayLightMaterials: THREE.MeshBasicMaterial[] = [];
  const haloSprites: THREE.Sprite[] = [];
  const whiteEdgeMat = track(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
  const blueTaxiMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const greenThreshMat = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const redPapiMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const amberMat = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  runwayLightMaterials.push(whiteEdgeMat, blueTaxiMat, greenThreshMat, redPapiMat, amberMat);

  const bulbGeo = track(new THREE.SphereGeometry(0.44, 8, 8));
  const edgePositions: Array<[number, number]> = [];
  const taxiLightPositions: Array<[number, number]> = [];

  // Helper to construct a runway with painted numbers, lights, thresholds & PAPI
  const buildRunwayStrip = (
    rwyId: string,
    cx: number,
    cz: number,
    widthM: number,
    lengthM: number,
    rotYRad: number,
    yLevel: number,
    addApproachStrobes: boolean
  ) => {
    const rwyGroup = new THREE.Group();
    rwyGroup.position.set(cx, yLevel, cz);
    rwyGroup.rotation.y = rotYRad;

    const [southNum, northNum] = parseRunwayEnds(rwyId);
    const rwyTex = track(createRunwayTexture(southNum, northNum, textures.maxAnisotropy));
    const rwyMat = track(
      new THREE.MeshStandardMaterial({
        map: rwyTex,
        roughness: 0.82,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const rwyGeo = track(new THREE.PlaneGeometry(widthM, lengthM));
    rwyGeo.rotateX(-Math.PI / 2);
    const rwyMesh = new THREE.Mesh(rwyGeo, rwyMat);
    rwyMesh.receiveShadow = true;
    rwyGroup.add(rwyMesh);

    const halfL = lengthM * 0.5;
    const halfW = widthM * 0.5 + 1.5;

    // Edge bulbs & threshold green/red bars (in local runway space)
    const localEdgePos: Array<[number, number]> = [];
    for (let z = -halfL + 60; z <= halfL - 60; z += 85) {
      localEdgePos.push([-halfW, z], [halfW, z]);
    }
    const rwyEdgeInst = new THREE.InstancedMesh(bulbGeo, whiteEdgeMat, localEdgePos.length);
    const dObj = new THREE.Object3D();
    localEdgePos.forEach(([x, z], idx) => {
      dObj.position.set(x, 0.42, z);
      dObj.updateMatrix();
      rwyEdgeInst.setMatrixAt(idx, dObj.matrix);
    });
    rwyEdgeInst.instanceMatrix.needsUpdate = true;
    rwyEdgeInst.computeBoundingSphere();
    rwyGroup.add(rwyEdgeInst);

    // Threshold green & end red lights
    for (let x = -widthM * 0.42; x <= widthM * 0.42; x += 6.8) {
      const greenBulb = new THREE.Mesh(bulbGeo, greenThreshMat);
      greenBulb.position.set(x, 0.44, halfL - 8);
      const redBulb = new THREE.Mesh(bulbGeo, redPapiMat);
      redBulb.position.set(x, 0.44, -halfL + 8);
      rwyGroup.add(greenBulb, redBulb);
    }

    // 4-Box PAPI Approach Slope Lights
    for (let p = 0; p < 4; p++) {
      const papi = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.4, 1.0, 1.0)),
        p < 2 ? whiteEdgeMat : redPapiMat
      );
      papi.position.set(-halfW - 10 - p * 3.5, 0.65, halfL - 380);
      rwyGroup.add(papi);
    }

    // Sequenced Approach Lighting System (ALS) strobe crossbars
    if (addApproachStrobes) {
      for (let s = 1; s <= 7; s++) {
        const az = halfL + s * 65;
        const barW = s === 4 ? 22 : 8;
        const bar = new THREE.Mesh(track(new THREE.BoxGeometry(barW, 0.35, 0.6)), amberMat);
        bar.position.set(0, 0.7, az);
        rwyGroup.add(bar);
      }
    }

    root.add(rwyGroup);
  };

  // 2. Multiple Runways & Airport-Specific Airfield Geometry
  const primarySpec = airport.runways[0];
  buildRunwayStrip(primarySpec.id, 0, -200, 62, 3200, 0, 0.044, true);

  if (airport.layoutType === 'single-crosswind') {
    // Amritsar: Angled Crosswind Runway 07/25 crossing north of midfield
    const sec = airport.runways[1];
    buildRunwayStrip(sec?.id ?? '07/25', 280, -1060, 48, 2250, -0.96, 0.036, false);
  } else if (airport.layoutType === 'midfield-twin') {
    // Delhi: Wide Parallel Runway 29R/11L + North Staggered Runway 28/10
    const sec = airport.runways[1];
    const third = airport.runways[2];
    buildRunwayStrip(sec?.id ?? '29R/11L', 580, -200, 62, 3200, 0, 0.044, true);
    if (third) {
      buildRunwayStrip(third.id, -580, -1250, 48, 2200, 0.14, 0.036, false);
    }
  } else if (airport.layoutType === 'crossing-x') {
    // Mumbai: Iconic X-Crossing Runway 32/14
    const sec = airport.runways[1];
    buildRunwayStrip(sec?.id ?? '32/14', 85, -280, 52, 2800, 0.66, 0.036, true);
  } else if (airport.layoutType === 'parallel-concourse') {
    // Dubai: Parallel Widebody Twin Runway 30L/12R
    const sec = airport.runways[1];
    buildRunwayStrip(sec?.id ?? '30L/12R', 490, -200, 62, 3300, 0, 0.044, true);
  } else {
    // London Heathrow: Central-Island Twin Parallel Runway 27L/09R
    const sec = airport.runways[1];
    buildRunwayStrip(sec?.id ?? '27L/09R', 580, -200, 60, 3150, 0, 0.044, true);
  }

  // 3. Taxiways, Hold-Short Bars & Connectors
  const taxiAlphaGeo = track(new THREE.PlaneGeometry(24, 3150));
  taxiAlphaGeo.rotateX(-Math.PI / 2);
  const taxiAlpha = new THREE.Mesh(taxiAlphaGeo, taxiMat);
  taxiAlpha.position.set(-95, 0.03, -200);
  taxiAlpha.receiveShadow = true;
  root.add(taxiAlpha);

  const taxiLineGeo = track(new THREE.PlaneGeometry(0.6, 3100));
  taxiLineGeo.rotateX(-Math.PI / 2);
  const taxiLineA = new THREE.Mesh(taxiLineGeo, yellowLineMat);
  taxiLineA.position.set(-95, 0.05, -200);
  root.add(taxiLineA);

  for (let z = -1700; z <= 1300; z += 90) {
    taxiLightPositions.push([-108, z], [-82, z]);
  }

  // Parallel Taxiway Bravo for multi-parallel layouts
  const hasEasternParallel =
    airport.layoutType === 'midfield-twin' ||
    airport.layoutType === 'parallel-concourse' ||
    airport.layoutType === 'central-island';

  if (hasEasternParallel) {
    const eastX = airport.layoutType === 'parallel-concourse' ? 395 : 480;
    const taxiB = new THREE.Mesh(taxiAlphaGeo, taxiMat);
    taxiB.position.set(eastX, 0.03, -200);
    taxiB.receiveShadow = true;
    const taxiLineB = new THREE.Mesh(taxiLineGeo, yellowLineMat);
    taxiLineB.position.set(eastX, 0.05, -200);
    root.add(taxiB, taxiLineB);

    for (let z = -1650; z <= 1250; z += 110) {
      taxiLightPositions.push([eastX - 13, z], [eastX + 13, z]);
    }
  }

  // Cross-field connector taxiways + Hold-short yellow/black/red runway guard bars
  const connZList = [1150, 380, -440, -1180];
  const connGeo = track(new THREE.PlaneGeometry(95, 22));
  connGeo.rotateX(-Math.PI / 2);
  const connLineGeo = track(new THREE.PlaneGeometry(92, 0.55));
  connLineGeo.rotateX(-Math.PI / 2);
  const holdBarGeo = track(new THREE.PlaneGeometry(1.1, 22));
  holdBarGeo.rotateX(-Math.PI / 2);

  for (const cz of connZList) {
    const conn = new THREE.Mesh(connGeo, taxiMat);
    conn.position.set(-47, 0.028, cz);
    conn.receiveShadow = true;
    const cl = new THREE.Mesh(connLineGeo, yellowLineMat);
    cl.position.set(-47, 0.049, cz);
    const hold = new THREE.Mesh(holdBarGeo, yellowLineMat);
    hold.position.set(-48, 0.05, cz);
    root.add(conn, cl, hold);
  }

  // Cross-field connectors to East hangars / fuel / parallel runways
  const eastSpan = hasEasternParallel ? 480 : 210;
  const eastConnGeo = track(new THREE.PlaneGeometry(eastSpan, 22));
  eastConnGeo.rotateX(-Math.PI / 2);
  for (const ez of [-440, 380]) {
    const ec = new THREE.Mesh(eastConnGeo, taxiMat);
    ec.position.set(eastSpan * 0.5, 0.027, ez);
    ec.receiveShadow = true;
    root.add(ec);
  }

  // Instanced Taxiway Blue Lights
  const dummy = new THREE.Object3D();
  if (taxiLightPositions.length > 0) {
    const taxiInst = new THREE.InstancedMesh(bulbGeo, blueTaxiMat, taxiLightPositions.length);
    taxiLightPositions.forEach(([x, z], idx) => {
      dummy.position.set(x, 0.38, z);
      dummy.updateMatrix();
      taxiInst.setMatrixAt(idx, dummy.matrix);
    });
    taxiInst.instanceMatrix.needsUpdate = true;
    taxiInst.computeBoundingSphere();
    root.add(taxiInst);
  }

  // Main Concrete Apron
  const apronZCenter = airport.layoutType === 'crossing-x' ? 95 : -10;
  const apronGeo = track(new THREE.PlaneGeometry(185, 540));
  apronGeo.rotateX(-Math.PI / 2);
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.set(-190, 0.024, apronZCenter);
  apron.receiveShadow = true;
  root.add(apron);

  // Midfield Apron for Delhi (B1/B2 gates)
  if (airport.layoutType === 'midfield-twin') {
    const midApronGeo = track(new THREE.PlaneGeometry(165, 290));
    midApronGeo.rotateX(-Math.PI / 2);
    const midApron = new THREE.Mesh(midApronGeo, apronMat);
    midApron.position.set(235, 0.024, 0);
    midApron.receiveShadow = true;
    root.add(midApron);
  }

  // 4. Large Passenger Terminals (Per-Airport Architectural Silhouettes)
  const terminalGroup = new THREE.Group();
  root.add(terminalGroup);

  if (airport.layoutType === 'single-crosswind') {
    // Amritsar: Heritage-accented Terminal with warm scalloped roof overhangs
    const hall = new THREE.Mesh(track(new THREE.BoxGeometry(36, 15, 310)), terminalGlassMat);
    hall.position.set(-224, 7.5, -10);
    hall.castShadow = !isSoftwareGl;
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(46, 2.4, 326)), accentMat);
    roof.position.set(-222, 16.2, -10);
    const portico = new THREE.Mesh(track(new THREE.BoxGeometry(44, 18, 92)), concreteMat);
    portico.position.set(-264, 9, -10);
    const dome = new THREE.Mesh(
      track(new THREE.CylinderGeometry(18, 22, 10, 16)),
      accentMat
    );
    dome.position.set(-264, 23, -10);
    terminalGroup.add(hall, roof, portico, dome);
  } else if (airport.layoutType === 'midfield-twin') {
    // Delhi T3: Sweeping Main Concourse + Midfield Satellite Concourse
    const hall = new THREE.Mesh(track(new THREE.BoxGeometry(40, 18, 480)), terminalGlassMat);
    hall.position.set(-226, 9, -10);
    hall.castShadow = !isSoftwareGl;
    const wingRoof = new THREE.Mesh(track(new THREE.BoxGeometry(54, 2.8, 496)), roofMat);
    wingRoof.position.set(-224, 19.2, -10);
    const atrium = new THREE.Mesh(track(new THREE.BoxGeometry(72, 24, 150)), concreteMat);
    atrium.position.set(-275, 12, -10);
    const copperTrim = new THREE.Mesh(track(new THREE.BoxGeometry(76, 3.2, 156)), accentMat);
    copperTrim.position.set(-275, 25.5, -10);

    // Midfield East Satellite Pier for Gates B1/B2
    const satPier = new THREE.Mesh(track(new THREE.BoxGeometry(32, 15, 220)), terminalGlassMat);
    satPier.position.set(278, 7.5, 0);
    const satRoof = new THREE.Mesh(track(new THREE.BoxGeometry(40, 2.4, 232)), roofMat);
    satRoof.position.set(278, 16.2, 0);
    terminalGroup.add(hall, wingRoof, atrium, copperTrim, satPier, satRoof);
  } else if (airport.layoutType === 'crossing-x') {
    // Mumbai T2: Sweeping Cantilevered Petal Roof Terminal in SW Quadrant
    const mainBody = new THREE.Mesh(track(new THREE.BoxGeometry(42, 17, 360)), terminalGlassMat);
    mainBody.position.set(-226, 8.5, 100);
    mainBody.castShadow = !isSoftwareGl;
    const rotunda = new THREE.Mesh(
      track(new THREE.CylinderGeometry(42, 36, 22, 20)),
      concreteMat
    );
    rotunda.position.set(-268, 11, 100);
    for (let k = -2; k <= 2; k++) {
      const petal = new THREE.Mesh(track(new THREE.CylinderGeometry(28, 8, 3.5, 8)), roofMat);
      petal.position.set(-232, 19.5, 100 + k * 68);
      terminalGroup.add(petal);
    }
    const canopyTrim = new THREE.Mesh(track(new THREE.BoxGeometry(54, 1.8, 376)), accentMat);
    canopyTrim.position.set(-224, 18.2, 100);
    terminalGroup.add(mainBody, rotunda, canopyTrim);
  } else if (airport.layoutType === 'parallel-concourse') {
    // Dubai DXB: Ultra-Long Gleaming Emirates Linear Barrel-Vault Concourse
    const hall = new THREE.Mesh(track(new THREE.BoxGeometry(38, 17, 520)), terminalGlassMat);
    hall.position.set(-220, 8.5, -10);
    hall.castShadow = !isSoftwareGl;
    const vault = new THREE.Mesh(
      track(new THREE.CylinderGeometry(26, 26, 534, 20, 1, false, 0, Math.PI)),
      roofMat
    );
    vault.rotation.x = Math.PI / 2;
    vault.scale.set(1, 0.42, 1);
    vault.position.set(-220, 17, -10);
    const spine = new THREE.Mesh(track(new THREE.BoxGeometry(64, 22, 140)), concreteMat);
    spine.position.set(-268, 11, -10);
    const fin = new THREE.Mesh(track(new THREE.BoxGeometry(68, 3.2, 148)), accentMat);
    fin.position.set(-268, 23.5, -10);
    terminalGroup.add(hall, vault, spine, fin);
  } else {
    // London Heathrow T5: Multi-Span Arched Wave Roof Complex
    const hall = new THREE.Mesh(track(new THREE.BoxGeometry(40, 18, 440)), terminalGlassMat);
    hall.position.set(-224, 9, -10);
    hall.castShadow = !isSoftwareGl;
    for (let w = -1; w <= 1; w++) {
      const wave = new THREE.Mesh(
        track(new THREE.CylinderGeometry(24, 24, 452, 18, 1, false, 0, Math.PI)),
        roofMat
      );
      wave.rotation.x = Math.PI / 2;
      wave.scale.set(0.85, 0.36, 1);
      wave.position.set(-244 + w * 18, 18.5, -10);
      terminalGroup.add(wave);
    }
    const landside = new THREE.Mesh(track(new THREE.BoxGeometry(58, 20, 128)), concreteMat);
    landside.position.set(-275, 10, -10);
    const redStripe = new THREE.Mesh(track(new THREE.BoxGeometry(60, 1.6, 130)), accentMat);
    redStripe.position.set(-275, 20.8, -10);
    terminalGroup.add(hall, landside, redStripe);
  }

  // 5. Aircraft Parking Gates, Markings, Boarding Bridges & VDGS Guidance
  const leadLineGeo = track(new THREE.PlaneGeometry(46, 0.65));
  leadLineGeo.rotateX(-Math.PI / 2);
  const stopBarGeo = track(new THREE.PlaneGeometry(1.1, 9));
  stopBarGeo.rotateX(-Math.PI / 2);
  const standMarkGeo = track(new THREE.PlaneGeometry(9.5, 4.8));
  standMarkGeo.rotateX(-Math.PI / 2);

  const rotundaGeo = track(new THREE.CylinderGeometry(2.6, 2.6, 5.2, 14));
  const tunnelGeo = track(new THREE.BoxGeometry(28, 3.4, 2.8));
  const pillarGeo = track(new THREE.CylinderGeometry(0.42, 0.55, 6.5, 10));
  const cabGeo = track(new THREE.BoxGeometry(4.4, 3.6, 3.6));

  const buildGateAndJetway = (gate: GateSpec) => {
    const isEastFacing = gate.headingDeg === 90;
    const isPlayerGate = gate.id === activeGateId;

    // Apron yellow lead-in & red nose-wheel stop bar
    const lead = new THREE.Mesh(leadLineGeo, yellowLineMat);
    lead.position.set(gate.x, 0.05, gate.z);
    root.add(lead);

    const stopX = isEastFacing ? gate.x + 20 : gate.x - 20;
    const stop = new THREE.Mesh(stopBarGeo, redStopMat);
    stop.position.set(stopX, 0.052, gate.z);
    root.add(stop);

    // Painted Stand Number Stencil on Concrete Apron
    const standTex = track(createGateApronMarkTexture(gate.id, textures.maxAnisotropy));
    const standMat = track(
      new THREE.MeshBasicMaterial({
        map: standTex,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    const standPlane = new THREE.Mesh(standMarkGeo, standMat);
    standPlane.rotation.y = isEastFacing ? -Math.PI / 2 : Math.PI / 2;
    standPlane.position.set(isEastFacing ? gate.x + 26 : gate.x - 26, 0.054, gate.z - 8);
    root.add(standPlane);

    // Passenger Boarding Bridge (Jetway)
    const jetway = new THREE.Group();
    if (!isEastFacing) {
      // West terminal concourse at x ~ -202
      const rotunda = new THREE.Mesh(rotundaGeo, concreteMat);
      rotunda.position.set(gate.x - 32, 6.2, gate.z + 8.5);
      const tunnel = new THREE.Mesh(tunnelGeo, concreteMat);
      tunnel.position.set(gate.x - 17, 5.6, gate.z + 7.2);
      tunnel.rotation.y = isPlayerGate ? -0.11 : -0.06;
      tunnel.castShadow = !isSoftwareGl;
      const pillar = new THREE.Mesh(pillarGeo, steelMat);
      pillar.position.set(gate.x - 6.5, 3.25, gate.z + 6.5);
      const cab = new THREE.Mesh(cabGeo, steelMat);
      cab.position.set(gate.x - (isPlayerGate ? 4.2 : 6.2), 5.4, gate.z + 6);
      jetway.add(rotunda, tunnel, pillar, cab);
    } else {
      // Midfield satellite concourse at x ~ 260 (facing East +X)
      const rotunda = new THREE.Mesh(rotundaGeo, concreteMat);
      rotunda.position.set(gate.x + 42, 6.2, gate.z - 8.5);
      const tunnel = new THREE.Mesh(tunnelGeo, concreteMat);
      tunnel.position.set(gate.x + 24, 5.6, gate.z - 7.2);
      tunnel.rotation.y = -0.08;
      tunnel.castShadow = !isSoftwareGl;
      const pillar = new THREE.Mesh(pillarGeo, steelMat);
      pillar.position.set(gate.x + 12, 3.25, gate.z - 6.5);
      const cab = new THREE.Mesh(cabGeo, steelMat);
      cab.position.set(gate.x + 7, 5.4, gate.z - 6);
      jetway.add(rotunda, tunnel, pillar, cab);
    }
    terminalGroup.add(jetway);

    // VDGS (Visual Docking Guidance System) illuminated beacon box on concourse
    const vdgsBox = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.2, 2.2, 2.4)),
      isPlayerGate ? greenThreshMat : amberMat
    );
    vdgsBox.position.set(isEastFacing ? gate.x + 45 : gate.x - 36, 9.5, gate.z);
    terminalGroup.add(vdgsBox);
  };

  for (const gate of airport.gates) {
    buildGateAndJetway(gate);
  }

  // Park AI guest airliners at neighboring non-player gates
  const parkedGuests: Array<{ dispose: () => void }> = [];
  const guestGates = airport.gates.filter((g) => g.id !== activeGateId);
  guestGates.slice(0, 2).forEach((g, idx) => {
    const guestSpec = AIRCRAFT_CATALOG[(idx + 1) % AIRCRAFT_CATALOG.length];
    const guest = buildPassengerAircraft(guestSpec, textures.contactShadow, !isSoftwareGl);
    guest.root.position.set(g.x, 0, g.z);
    guest.root.rotation.y = THREE.MathUtils.degToRad(-g.headingDeg);
    root.add(guest.root);
    parkedGuests.push(guest);
  });

  // 6. Airport Control Tower (Regional Silhouette + Radar + Beacon)
  const atcGroup = new THREE.Group();
  atcGroup.position.set(airport.towerPos[0], 0, airport.towerPos[1]);
  root.add(atcGroup);

  const shaft = new THREE.Mesh(
    track(new THREE.CylinderGeometry(4.4, 7.2, 48, 12)),
    concreteMat
  );
  shaft.position.y = 24;
  shaft.castShadow = !isSoftwareGl;
  const collar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(9.2, 4.8, 5, 12)),
    airport.layoutType === 'central-island' ? accentMat : roofMat
  );
  collar.position.y = 49.5;
  const cabGlass = new THREE.Mesh(
    track(new THREE.CylinderGeometry(10.6, 8.8, 6.2, 12)),
    terminalGlassMat
  );
  cabGlass.position.y = 54.8;
  const towerRoof = new THREE.Mesh(
    track(new THREE.ConeGeometry(11.4, 3.6, 12)),
    roofMat
  );
  towerRoof.position.y = 59.6;
  atcGroup.add(shaft, collar, cabGlass, towerRoof);

  const radarDish = new THREE.Group();
  radarDish.position.set(0, 62.8, 0);
  const dishBar = new THREE.Mesh(track(new THREE.BoxGeometry(7.8, 1.5, 0.7)), steelMat);
  const dishPedestal = new THREE.Mesh(track(new THREE.CylinderGeometry(0.5, 0.7, 2.4, 8)), steelMat);
  dishPedestal.position.y = -1;
  radarDish.add(dishBar, dishPedestal);
  atcGroup.add(radarDish);

  const towerBeacon = new THREE.Group();
  towerBeacon.position.set(4.2, 61.2, 0);
  const b1 = new THREE.Mesh(track(new THREE.SphereGeometry(0.65, 10, 10)), greenThreshMat);
  b1.position.x = 0.75;
  const b2 = new THREE.Mesh(track(new THREE.SphereGeometry(0.65, 10, 10)), whiteEdgeMat);
  b2.position.x = -0.75;
  towerBeacon.add(b1, b2);
  atcGroup.add(towerBeacon);

  // 7. MRO Maintenance Hangars Complex (Multi-Bay Arched Roofs + Illuminated Open Bays)
  const [hx, hz] = airport.hangarPos;
  const hangarGroup = new THREE.Group();
  hangarGroup.position.set(hx, 0, hz);
  root.add(hangarGroup);

  const hangarPadGeo = track(new THREE.PlaneGeometry(170, 190));
  hangarPadGeo.rotateX(-Math.PI / 2);
  const hangarPad = new THREE.Mesh(hangarPadGeo, apronMat);
  hangarPad.position.set(0, 0.024, 0);
  hangarPad.receiveShadow = true;
  hangarGroup.add(hangarPad);

  const bayInteriorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: new THREE.Color(0xfef08a),
      emissiveIntensity: 0.25,
      roughness: 0.6,
    })
  );

  for (const offsetZ of [-46, 46]) {
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(72, 22, 74)), concreteMat);
    body.position.set(16, 11, offsetZ);
    body.castShadow = !isSoftwareGl;

    const arch = new THREE.Mesh(
      track(new THREE.CylinderGeometry(37, 37, 74, 18, 1, false, 0, Math.PI)),
      roofMat
    );
    arch.rotation.x = Math.PI / 2;
    arch.scale.set(1, 0.34, 1);
    arch.position.set(16, 22, offsetZ);

    const bayGlow = new THREE.Mesh(track(new THREE.BoxGeometry(4, 17, 56)), bayInteriorMat);
    bayGlow.position.set(-18.5, 8.8, offsetZ);

    const doorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.5, 2.2, 62)), accentMat);
    doorFrame.position.set(-19.5, 18.2, offsetZ);

    hangarGroup.add(body, arch, bayGlow, doorFrame);
  }

  // 8. Aviation Fuel Farm & Refueling Station (Jet-A1 Storage Tanks + Manifold + Canopy)
  const [fx, fz] = airport.fuelFarmPos;
  const fuelGroup = new THREE.Group();
  fuelGroup.position.set(fx, 0, fz);
  root.add(fuelGroup);

  const fuelPadGeo = track(new THREE.PlaneGeometry(130, 130));
  fuelPadGeo.rotateX(-Math.PI / 2);
  const fuelPad = new THREE.Mesh(fuelPadGeo, apronMat);
  fuelPad.position.y = 0.025;
  fuelPad.receiveShadow = true;
  fuelGroup.add(fuelPad);

  const tankWhiteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.35 })
  );
  const tankStripeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.38, metalness: 0.25 })
  );

  // Containment berm walls
  const bermN = new THREE.Mesh(track(new THREE.BoxGeometry(92, 1.8, 2)), concreteMat);
  bermN.position.set(10, 0.9, -46);
  const bermS = bermN.clone();
  bermS.position.set(10, 0.9, 46);
  fuelGroup.add(bermN, bermS);

  // 4 Cylindrical Aviation Jet-A1 Fuel Tanks
  const tankGeo = track(new THREE.CylinderGeometry(11.5, 11.5, 16, 18));
  const stripeGeo = track(new THREE.CylinderGeometry(11.65, 11.65, 2.2, 18));
  for (const [tx, tz] of [
    [-12, -20],
    [26, -20],
    [-12, 20],
    [26, 20],
  ]) {
    const tank = new THREE.Mesh(tankGeo, tankWhiteMat);
    tank.position.set(tx, 8, tz);
    tank.castShadow = !isSoftwareGl;
    const band = new THREE.Mesh(stripeGeo, tankStripeMat);
    band.position.set(tx, 12.2, tz);
    fuelGroup.add(tank, band);
  }

  // Pipe manifold & Bowser Refueling Canopy Bay
  const pipeRack = new THREE.Mesh(track(new THREE.BoxGeometry(66, 1.4, 3.2)), steelMat);
  pipeRack.position.set(6, 4.8, 0);
  const gantryRoof = new THREE.Mesh(track(new THREE.BoxGeometry(24, 1.6, 36)), accentMat);
  gantryRoof.position.set(-42, 7.5, 0);
  const pumpIsland = new THREE.Mesh(track(new THREE.BoxGeometry(4.5, 2.6, 16)), tankStripeMat);
  pumpIsland.position.set(-42, 1.3, 0);
  fuelGroup.add(pipeRack, gantryRoof, pumpIsland);

  // 9. Airport Landside & Perimeter Service Roads
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.roadAsphalt,
      roughness: 0.85,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Landside Main Terminal Departure Boulevard (behind terminal west edge)
  const blvdGeo = track(new THREE.PlaneGeometry(20, 1280));
  blvdGeo.rotateX(-Math.PI / 2);
  const blvd = new THREE.Mesh(blvdGeo, roadMat);
  blvd.position.set(-322, 0.026, -40);
  blvd.receiveShadow = true;
  root.add(blvd);

  // Southern Cross-Field Airside Service Road connecting Terminal, Hangars & Fuel
  const crossRoadGeo = track(new THREE.PlaneGeometry(14, 720));
  crossRoadGeo.rotateX(-Math.PI / 2);
  const crossRoadS = new THREE.Mesh(crossRoadGeo, roadMat);
  crossRoadS.rotation.y = Math.PI / 2;
  crossRoadS.position.set(10, 0.025, 420);
  root.add(crossRoadS);

  // Eastern Service Road along Hangars & Fuel Farm
  const eastRoad = new THREE.Mesh(blvdGeo, roadMat);
  eastRoad.position.set(275, 0.025, -40);
  root.add(eastRoad);

  // 10. Illuminated Airfield Guidance Signs (Mandatory Hold, Taxiways, Facilities)
  const signPostGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 2.2, 6));
  const addAirfieldSign = (
    x: number,
    z: number,
    rotY: number,
    label: string,
    variant: 'mandatory' | 'direction' | 'facility' | 'gate',
    scaleW = 9.5
  ) => {
    const tex = track(createAirportSignTexture(label, variant, textures.maxAnisotropy));
    const faceMat = track(
      new THREE.MeshBasicMaterial({
        map: tex,
      })
    );
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(scaleW, 2.8, 0.55)), [
      steelMat,
      steelMat,
      steelMat,
      steelMat,
      faceMat,
      faceMat,
    ]);
    box.position.y = 2.4;

    const legL = new THREE.Mesh(signPostGeo, steelMat);
    legL.position.set(-scaleW * 0.35, 1.1, 0);
    const legR = new THREE.Mesh(signPostGeo, steelMat);
    legR.position.set(scaleW * 0.35, 1.1, 0);

    const signGrp = new THREE.Group();
    signGrp.position.set(x, 0, z);
    signGrp.rotation.y = rotY;
    signGrp.add(box, legL, legR);
    root.add(signGrp);
  };

  const rwyLabel = primarySpec.id.replace('/', '-');
  addAirfieldSign(-52, 362, Math.PI / 2, rwyLabel, 'mandatory', 10);
  addAirfieldSign(-52, -458, Math.PI / 2, rwyLabel, 'mandatory', 10);
  addAirfieldSign(-114, 362, Math.PI / 2, 'TWY A ->', 'direction', 9);
  addAirfieldSign(-114, -458, Math.PI / 2, '<- APRON', 'direction', 9);
  if (hasEasternParallel) {
    addAirfieldSign(455, 362, -Math.PI / 2, 'TWY B', 'direction', 8.5);
  }
  addAirfieldSign(hx - 24, hz - 95, Math.PI / 2, 'MRO HANGARS', 'facility', 12);
  addAirfieldSign(fx - 52, fz - 55, Math.PI / 2, 'JET-A1 FUEL', 'facility', 12);
  addAirfieldSign(-198, -10, Math.PI / 2, `${airport.iata} TERMINAL`, 'gate', 13);

  // 11. Apron Floodlight Masts
  const apronFloods: THREE.PointLight[] = [];
  const mastGeo = track(new THREE.CylinderGeometry(0.32, 0.55, 26, 8));
  const lampHeadGeo = track(new THREE.BoxGeometry(3.2, 0.9, 1.4));
  const haloMat = track(
    new THREE.SpriteMaterial({
      map: textures.lightHalo,
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const mastZs = [-170, -50, 70, 190];
  for (const mz of mastZs) {
    const mast = new THREE.Mesh(mastGeo, steelMat);
    mast.position.set(-200, 13, mz);
    const head = new THREE.Mesh(lampHeadGeo, whiteEdgeMat);
    head.position.set(-199.2, 26.2, mz);
    const sprite = new THREE.Sprite(haloMat);
    sprite.position.set(-198.8, 26.2, mz);
    sprite.scale.set(16, 16, 1);
    root.add(mast, head, sprite);
    haloSprites.push(sprite);

    if (!isSoftwareGl && mz === -50) {
      const flood = new THREE.PointLight(0xfff1d6, 22, 180, 1.4);
      flood.position.set(-178, 25, -50);
      root.add(flood);
      apronFloods.push(flood);
    }
  }

  // 12. Animated Airport Ground Vehicles (6 Composite Multi-Part Vehicles)
  const vehicles: AnimatedVehicle[] = [];
  const vehBodyYellow = track(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.2 })
  );
  const vehBodyWhite = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.15 })
  );
  const vehBodyRed = track(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.2 })
  );
  const vehTankMat = track(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.28, metalness: 0.45 })
  );
  const vehDarkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8, metalness: 0.1 })
  );
  const vehGlassMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.5 })
  );

  const addWheelsToVehicle = (g: THREE.Group, xSpread: number, zPositions: number[]) => {
    const wGeo = track(new THREE.CylinderGeometry(0.45, 0.45, 0.32, 12));
    wGeo.rotateZ(Math.PI / 2);
    for (const z of zPositions) {
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(wGeo, vehDarkMat);
        w.position.set(side * xSpread, 0.45, z);
        g.add(w);
      }
    }
  };

  // Vehicle 1: Baggage Tug + 2 Towed Carts
  const tugGroup = new THREE.Group();
  const tugChassis = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 1.1, 3.6)), vehBodyYellow);
  tugChassis.position.y = 0.85;
  const tugCab = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 1.1, 1.8)), vehGlassMat);
  tugCab.position.set(0, 1.8, -0.3);
  const tugBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 8, 8)), amberMat);
  tugBeacon.position.set(0, 2.45, -0.3);
  tugGroup.add(tugChassis, tugCab, tugBeacon);
  addWheelsToVehicle(tugGroup, 1.05, [-1.1, 1.1]);
  for (let c = 1; c <= 2; c++) {
    const cart = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 1.3, 3.0)), vehBodyWhite);
    cart.position.set(0, 1.05, c * 3.8 + 0.6);
    const hitch = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.15, 1.2)), vehDarkMat);
    hitch.position.set(0, 0.65, c * 3.8 - 1.3);
    tugGroup.add(cart, hitch);
  }
  root.add(tugGroup);
  vehicles.push({
    group: tugGroup,
    beacon: tugBeacon,
    speedMps: 7.5,
    progress: 0.1,
    waypoints: [
      new THREE.Vector3(-194, 0, -210),
      new THREE.Vector3(-194, 0, 210),
      new THREE.Vector3(-124, 0, 210),
      new THREE.Vector3(-124, 0, -210),
    ],
  });

  // Vehicle 2: Aviation Fuel Tanker (cycles between Fuel Farm & Apron!)
  const fuelTruckGroup = new THREE.Group();
  const fuelCab = new THREE.Mesh(track(new THREE.BoxGeometry(2.5, 2.3, 2.6)), vehBodyWhite);
  fuelCab.position.set(0, 1.5, -3.2);
  const fuelWindshield = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.9, 0.2)), vehGlassMat);
  fuelWindshield.position.set(0, 2.1, -4.45);
  const fuelTank = new THREE.Mesh(track(new THREE.CylinderGeometry(1.25, 1.25, 6.2, 16)), vehTankMat);
  fuelTank.rotation.x = Math.PI / 2;
  fuelTank.position.set(0, 1.9, 1.2);
  const fuelBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.2, 8, 8)), amberMat);
  fuelBeacon.position.set(0, 2.8, -3.2);
  fuelTruckGroup.add(fuelCab, fuelWindshield, fuelTank, fuelBeacon);
  addWheelsToVehicle(fuelTruckGroup, 1.25, [-3.2, 0.4, 2.8]);
  root.add(fuelTruckGroup);
  vehicles.push({
    group: fuelTruckGroup,
    beacon: fuelBeacon,
    speedMps: 8.5,
    progress: 0.4,
    waypoints: [
      new THREE.Vector3(-130, 0, 190),
      new THREE.Vector3(-130, 0, 420),
      new THREE.Vector3(275, 0, 420),
      new THREE.Vector3(fx - 45, 0, fz),
      new THREE.Vector3(-190, 0, -440),
    ],
  });

  // Vehicle 3: Catering Hi-Lift Service Truck
  const catGroup = new THREE.Group();
  const catCab = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 2.1, 2.4)), vehBodyWhite);
  catCab.position.set(0, 1.4, -2.8);
  const catBox = new THREE.Mesh(track(new THREE.BoxGeometry(2.5, 2.6, 5.4)), vehBodyYellow);
  catBox.position.set(0, 2.2, 1.3);
  const catBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 8, 8)), amberMat);
  catBeacon.position.set(0, 2.6, -2.8);
  catGroup.add(catCab, catBox, catBeacon);
  addWheelsToVehicle(catGroup, 1.2, [-2.8, 2.4]);
  root.add(catGroup);
  vehicles.push({
    group: catGroup,
    beacon: catBeacon,
    speedMps: 5.8,
    progress: 0.35,
    waypoints: [
      new THREE.Vector3(-192, 0, 155),
      new THREE.Vector3(-192, 0, -155),
      new THREE.Vector3(-140, 0, -155),
      new THREE.Vector3(-140, 0, 155),
    ],
  });

  // Vehicle 4: Follow-Me Airport Marshaller SUV along Taxiway Alpha
  const suvGroup = new THREE.Group();
  const suvBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 1.1, 4.4)), vehBodyYellow);
  suvBody.position.y = 0.85;
  const suvRoof = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 0.85, 2.3)), vehGlassMat);
  suvRoof.position.set(0, 1.75, 0.2);
  const suvBeacon = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.22, 0.35)), amberMat);
  suvBeacon.position.set(0, 2.28, 0.2);
  suvGroup.add(suvBody, suvRoof, suvBeacon);
  addWheelsToVehicle(suvGroup, 1.0, [-1.4, 1.4]);
  root.add(suvGroup);
  vehicles.push({
    group: suvGroup,
    beacon: suvBeacon,
    speedMps: 11.5,
    progress: 0.2,
    waypoints: [
      new THREE.Vector3(-76, 0, 480),
      new THREE.Vector3(-76, 0, -520),
      new THREE.Vector3(-114, 0, -520),
      new THREE.Vector3(-114, 0, 480),
    ],
  });

  // Vehicle 5: Airport Crash Fire & Rescue Tender near Hangars & East Service Road
  const fireGroup = new THREE.Group();
  const fireBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 2.4, 7.6)), vehBodyRed);
  fireBody.position.y = 1.65;
  const fireCab = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 1.2, 2.2)), vehGlassMat);
  fireCab.position.set(0, 2.3, -2.5);
  const fireTurret = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.6, 1.4)), steelMat);
  fireTurret.position.set(0, 3.1, -2.6);
  const fireBeacon = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.28, 0.45)), redPapiMat);
  fireBeacon.position.set(0, 3.05, -1.2);
  fireGroup.add(fireBody, fireCab, fireTurret, fireBeacon);
  addWheelsToVehicle(fireGroup, 1.4, [-2.4, 0.5, 2.6]);
  root.add(fireGroup);
  vehicles.push({
    group: fireGroup,
    beacon: fireBeacon,
    speedMps: 9.2,
    progress: 0.65,
    waypoints: [
      new THREE.Vector3(275, 0, -520),
      new THREE.Vector3(275, 0, 520),
      new THREE.Vector3(hx - 55, 0, hz),
      new THREE.Vector3(275, 0, -120),
    ],
  });

  // Vehicle 6: Landside Terminal Shuttle Bus along Departure Boulevard
  const busGroup = new THREE.Group();
  const busBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 2.7, 9.2)), vehBodyWhite);
  busBody.position.y = 1.75;
  const busGlass = new THREE.Mesh(track(new THREE.BoxGeometry(2.68, 1.1, 8.2)), vehGlassMat);
  busGlass.position.y = 2.25;
  const busBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 8, 8)), amberMat);
  busBeacon.position.set(0, 3.2, -3.5);
  busGroup.add(busBody, busGlass, busBeacon);
  addWheelsToVehicle(busGroup, 1.3, [-2.8, 2.8]);
  root.add(busGroup);
  vehicles.push({
    group: busGroup,
    beacon: busBeacon,
    speedMps: 10.5,
    progress: 0.5,
    waypoints: [
      new THREE.Vector3(-326, 0, -560),
      new THREE.Vector3(-326, 0, 560),
      new THREE.Vector3(-318, 0, 560),
      new THREE.Vector3(-318, 0, -560),
    ],
  });

  // 13. Instanced Perimeter Trees inside airport landside edge
  const treeCount = 160;
  const trunkGeo = track(new THREE.CylinderGeometry(0.45, 0.65, 5, 6));
  const crownGeo = track(new THREE.ConeGeometry(4.2, 11, 7));
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.9 }));
  const crownMat = track(new THREE.MeshStandardMaterial({ color: 0x2f5e36, roughness: 0.85 }));

  const trunksInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crownsInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const treeColor = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const tx = -360 - (i % 10) * 38;
    const tz = -1500 + Math.floor(i / 10) * 195 + Math.sin(i * 1.9) * 28;
    const s = 0.85 + ((i * 13) % 30) / 100;

    dummy.position.set(tx, 2.5 * s, tz);
    dummy.scale.set(s, s, s);
    dummy.rotation.y = i * 0.7;
    dummy.updateMatrix();
    trunksInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 8.2 * s, tz);
    dummy.updateMatrix();
    crownsInst.setMatrixAt(i, dummy.matrix);

    const gShift = 0.85 + ((i * 17) % 30) / 100;
    treeColor.setRGB(0.22 * gShift, 0.44 * gShift, 0.25 * gShift);
    crownsInst.setColorAt(i, treeColor);
  }
  trunksInst.instanceMatrix.needsUpdate = true;
  crownsInst.instanceMatrix.needsUpdate = true;
  if (crownsInst.instanceColor) crownsInst.instanceColor.needsUpdate = true;
  trunksInst.computeBoundingSphere();
  crownsInst.computeBoundingSphere();
  root.add(trunksInst, crownsInst);

  // Atmosphere update method
  const setAtmosphere = (
    timeOfDay: TimeOfDay,
    weather: WeatherPreset,
    _cloudsEnabled: boolean
  ) => {
    const isNight = timeOfDay === 'night';
    const isSunset = timeOfDay === 'sunset';
    const isMorning = timeOfDay === 'morning';
    const lowVis =
      weather === 'fog' ||
      weather === 'heavy-rain' ||
      weather === 'thunderstorm' ||
      weather === 'lightning' ||
      weather === 'snow';

    terminalGlassMat.emissiveIntensity = isNight
      ? 0.95
      : isSunset
        ? 0.58
        : isMorning || lowVis
          ? 0.38
          : 0.14;
    bayInteriorMat.emissiveIntensity = isNight
      ? 0.9
      : isSunset || lowVis
        ? 0.55
        : isMorning
          ? 0.4
          : 0.22;

    const haloOpacity = isNight ? 0.88 : lowVis ? 0.78 : isSunset || isMorning ? 0.62 : 0.18;
    haloMat.opacity = haloOpacity;
    for (const sp of haloSprites) {
      sp.visible = isNight || isSunset || isMorning || lowVis;
    }
    for (const fl of apronFloods) {
      fl.intensity = isNight ? 58 : lowVis ? 42 : isSunset ? 32 : isMorning ? 20 : 6;
    }
  };

  // Frame animation for radar, beacons, and ground vehicles
  const update = (dt: number, elapsed: number) => {
    radarDish.rotation.y += dt * 1.4;
    towerBeacon.rotation.y += dt * 2.8;

    for (const v of vehicles) {
      const pts = v.waypoints;
      const totalSegs = pts.length;
      const prevIdx = Math.floor(v.progress * totalSegs) % totalSegs;
      const nextIdx = (prevIdx + 1) % totalSegs;
      _vA.copy(pts[prevIdx]);
      _vB.copy(pts[nextIdx]);
      const segLen = Math.max(1, _vA.distanceTo(_vB));
      const segFrac = (v.progress * totalSegs) % 1;

      v.group.position.lerpVectors(_vA, _vB, segFrac);
      v.group.lookAt(_vB.x, 0, _vB.z);
      v.group.rotateY(Math.PI);

      v.progress = (v.progress + (v.speedMps * dt) / (segLen * totalSegs)) % 1;
      v.beacon.visible = Math.sin(elapsed * 9 + v.progress * 10) > -0.2;
    }
  };

  return {
    root,
    radarDish,
    towerBeacon,
    vehicles,
    apronFloods,
    runwayLightMaterials,
    haloSprites,
    terminalGlassMat,
    setAtmosphere,
    update,
    dispose: () => {
      parkedGuests.forEach((g) => g.dispose());
      disposables.forEach((d) => d.dispose());
    },
  };
}
