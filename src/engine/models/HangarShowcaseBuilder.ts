import * as THREE from 'three';
import { ProceduralTextureSet } from '../textures';

export interface HangarShowcaseRig {
  root: THREE.Group;
  turntableGroup: THREE.Group;
  centerWorld: THREE.Vector3;
  dispose: () => void;
}

export const HANGAR_STAGE_WORLD_POS = new THREE.Vector3(-840, 0, 480);

export function buildHangarShowcase(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): HangarShowcaseRig {
  const root = new THREE.Group();
  root.position.copy(HANGAR_STAGE_WORLD_POS);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 1. Concrete Hangar Bay Slab + Turntable Rotating Stage
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.apron,
      color: 0x8d99a8,
      roughness: 0.42,
      metalness: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const floorGeo = track(new THREE.PlaneGeometry(118, 118));
  floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = 0.028;
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  // Rotating Turntable Disc
  const turntableGroup = new THREE.Group();
  turntableGroup.position.set(0, 0.05, 0);
  root.add(turntableGroup);

  const discMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.36,
      metalness: 0.28,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const discGeo = track(new THREE.CylinderGeometry(39, 39.5, 0.08, 48));
  const discMesh = new THREE.Mesh(discGeo, discMat);
  discMesh.receiveShadow = true;
  turntableGroup.add(discMesh);

  const rimMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const rimRingGeo = track(new THREE.RingGeometry(38.4, 39.0, 64));
  rimRingGeo.rotateX(-Math.PI / 2);
  const rimRing = new THREE.Mesh(rimRingGeo, rimMat);
  rimRing.position.y = 0.055;
  turntableGroup.add(rimRing);

  const cautionMat = track(new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  const innerLineGeo = track(new THREE.PlaneGeometry(1.2, 68));
  innerLineGeo.rotateX(-Math.PI / 2);
  const crossA = new THREE.Mesh(innerLineGeo, cautionMat);
  crossA.position.y = 0.052;
  const crossB = new THREE.Mesh(innerLineGeo, cautionMat);
  crossB.rotation.y = Math.PI / 2;
  crossB.position.y = 0.052;
  turntableGroup.add(crossA, crossB);

  // 2. Architectural Arched Steel Hangar Pavilion & Overhead Light Bays
  const steelFrameMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.36,
      metalness: 0.72,
    })
  );
  const wallPanelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.62,
      metalness: 0.25,
    })
  );
  const roofShellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.55,
      metalness: 0.45,
      side: THREE.DoubleSide,
    })
  );
  const ceilingLightMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
    })
  );

  // Side walls (open front Z = -54 toward sunny tarmac, enclosed rear Z = +54)
  const sideWallGeo = track(new THREE.BoxGeometry(2.4, 24, 108));
  const leftWall = new THREE.Mesh(sideWallGeo, wallPanelMat);
  leftWall.position.set(-54, 12, 0);
  const rightWall = new THREE.Mesh(sideWallGeo, wallPanelMat);
  rightWall.position.set(54, 12, 0);
  root.add(leftWall, rightWall);

  // Rear structural wall + illuminated service bay doors
  const rearWall = new THREE.Mesh(track(new THREE.BoxGeometry(108, 26, 2.6)), wallPanelMat);
  rearWall.position.set(0, 13, 54);
  root.add(rearWall);

  // Arched Steel Roof & Ribs
  const roofArchGeo = track(
    new THREE.CylinderGeometry(56, 56, 108, 24, 1, true, 0, Math.PI)
  );
  roofArchGeo.rotateX(Math.PI / 2);
  const roofArch = new THREE.Mesh(roofArchGeo, roofShellMat);
  roofArch.scale.set(1, 0.32, 1);
  roofArch.position.set(0, 24, 0);
  root.add(roofArch);

  const trussGeo = track(
    new THREE.TorusGeometry(55, 0.75, 8, 28, Math.PI)
  );
  const lightStripGeo = track(new THREE.BoxGeometry(36, 0.5, 1.4));
  for (let z = -45; z <= 45; z += 22.5) {
    const truss = new THREE.Mesh(trussGeo, steelFrameMat);
    truss.scale.set(1, 0.31, 1);
    truss.position.set(0, 24, z);
    root.add(truss);

    const lightBar = new THREE.Mesh(lightStripGeo, ceilingLightMat);
    lightBar.position.set(0, 39.2, z);
    root.add(lightBar);
  }

  // Open Sliding Hangar Bay Door Leaves (East & West Front Flanks)
  const doorLeafGeo = track(new THREE.BoxGeometry(18, 26, 1.8));
  const doorTrimGeo = track(new THREE.BoxGeometry(18.2, 1.4, 2.0));
  const amberTrimMat = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(doorLeafGeo, steelFrameMat);
    door.position.set(side * 45, 13, -54);
    door.castShadow = !isSoftwareGl;
    const stripe = new THREE.Mesh(doorTrimGeo, amberTrimMat);
    stripe.position.set(side * 45, 2.5, -54);
    root.add(door, stripe);
  }

  // 3. Maintenance Equipment Props around Turntable Perimeter
  const gpuBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 }));
  const tireMat = track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));

  // Ground Power Unit (GPU) Cart
  const gpu = new THREE.Group();
  gpu.position.set(-44, 0, -28);
  gpu.rotation.y = 0.5;
  const gpuBox = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 1.6, 4.2)), gpuBodyMat);
  gpuBox.position.y = 1.1;
  const gpuWheelGeo = track(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 10));
  gpuWheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-1.4, -1.4],
    [1.4, -1.4],
    [-1.4, 1.4],
    [1.4, 1.4],
  ]) {
    const w = new THREE.Mesh(gpuWheelGeo, tireMat);
    w.position.set(wx, 0.4, wz);
    gpu.add(w);
  }
  gpu.add(gpuBox);
  root.add(gpu);

  // Aircraft Maintenance Workstand / Mobile Stairs
  const stand = new THREE.Group();
  stand.position.set(44, 0, -18);
  stand.rotation.y = -0.6;
  const standBase = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.6, 5.5)), steelFrameMat);
  standBase.position.y = 0.5;
  const stairs = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 3.2, 4.2)), steelFrameMat);
  stairs.position.set(0, 2.1, -0.5);
  stairs.rotation.x = 0.45;
  const rail = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.25, 2.2)), cautionMat);
  rail.position.set(0, 4.2, -2.0);
  stand.add(standBase, stairs, rail);
  root.add(stand);

  // Subtle Overhead Warm Spotlight
  const hangarFill = new THREE.PointLight(0xe0f2fe, 220, 140, 1.2);
  hangarFill.position.set(0, 32, -12);
  root.add(hangarFill);

  return {
    root,
    turntableGroup,
    centerWorld: HANGAR_STAGE_WORLD_POS.clone(),
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
