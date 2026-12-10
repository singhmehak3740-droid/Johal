import * as THREE from 'three';
import { AircraftSpec } from '../../types/simulator';
import {
  createLiveCockpitTexture,
  createPassengerWindowsTexture,
} from '../textures';

export interface GearPivotRig {
  group: THREE.Group;
  axis: 'x' | 'z';
  retractAngleRad: number;
}

export interface FlapRig {
  group: THREE.Group;
  side: 1 | -1;
  baseZ: number;
  baseY: number;
  sweepAngleRad: number;
}

export interface BuiltAircraftRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  fanDisks: THREE.Object3D[];
  propBlurDisks: THREE.Mesh[];
  gearGroups: THREE.Group[];
  gearPivots: GearPivotRig[];
  flapRigs: FlapRig[];
  spoilerGroups: THREE.Group[];
  rudderGroup: THREE.Group;
  yokeGroup: THREE.Group;
  throttleGroup: THREE.Group;
  gearLeverGroup: THREE.Group;
  flapsLeverGroup: THREE.Group;
  avionicsCanvas: HTMLCanvasElement;
  avionicsCtx: CanvasRenderingContext2D;
  avionicsTex: THREE.CanvasTexture;
  beaconLight: THREE.Mesh;
  strobeLights: THREE.Mesh[];
  navLights: THREE.Mesh[];
  landingBeam: THREE.Mesh;
  contactShadow: THREE.Mesh;
  gearHeightM: number;
  cockpitEyeLocal: THREE.Vector3;
  cabinEyeLocal: THREE.Vector3;
  dispose: () => void;
}

export function buildPassengerAircraft(
  spec: AircraftSpec,
  contactShadowTex: THREE.CanvasTexture,
  castShadow = true
): BuiltAircraftRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const L = spec.fuselageLengthM;
  const R = spec.fuselageRadiusM;
  const halfSpan = spec.wingspanM * 0.5;
  const isCessna = spec.airframeType === 'cessna';
  const isPrivateJet = spec.airframeType === 'private-jet';
  const isRegional = spec.airframeType === 'regional-prop';
  const isBoeing = spec.airframeType === 'boeing';
  const isHeavy747 = spec.airframeType === 'heavy-longhaul';
  const isCargo = spec.airframeType === 'cargo';
  const isHighWing = isCessna || isRegional;
  const isTTail = isPrivateJet || isRegional;

  const gearHeightM = isCessna ? R * 0.9 + 0.72 : R * 0.85 + 1.15;
  bodyGroup.position.y = gearHeightM;

  // 1. Calibrated PBR Materials (distinct roughness/metalness contrast)
  const fuselageMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.livery.fuselage),
      roughness: 0.22,
      metalness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    })
  );

  const bellyMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.livery.belly),
      roughness: 0.34,
      metalness: 0.35,
    })
  );

  const accentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.livery.accent),
      roughness: 0.24,
      metalness: 0.25,
      clearcoat: 0.75,
    })
  );

  const tailMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.livery.tail),
      roughness: 0.26,
      metalness: 0.22,
      clearcoat: 0.75,
    })
  );

  const wingMat = track(
    new THREE.MeshStandardMaterial({
      color: isCargo ? 0xcad3de : 0xdbe3ec,
      roughness: 0.38,
      metalness: 0.34,
    })
  );

  const flapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.44,
      metalness: 0.36,
    })
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.14,
      metalness: 0.92,
    })
  );

  const engineCowlingMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.livery.engine),
      roughness: 0.25,
      metalness: 0.28,
      clearcoat: 0.7,
    })
  );

  // Semi-transparent optical cockpit windshield so functional interior is visible
  const cockpitGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f2742,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const interiorWallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.72,
      metalness: 0.12,
    })
  );

  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.78,
      metalness: 0.08,
    })
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x15181d,
      roughness: 0.88,
      metalness: 0.05,
    })
  );

  // Procedural cabin windows & cockpit MFD canvas textures
  const windowStyle = isCargo
    ? 'cargo'
    : isPrivateJet
      ? 'oval'
      : isCessna
        ? 'cessna'
        : 'airline';
  const windowTex = track(
    createPassengerWindowsTexture(windowStyle, spec.livery.fuselage, spec.livery.accent)
  );
  const windowBandMat = track(
    new THREE.MeshStandardMaterial({
      map: windowTex,
      roughness: 0.28,
      metalness: 0.16,
    })
  );

  const avionicsBundle = createLiveCockpitTexture();
  const avionicsTex = track(avionicsBundle.texture);
  const avionicsMat = track(
    new THREE.MeshStandardMaterial({
      map: avionicsTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: avionicsTex,
      emissiveIntensity: 0.92,
      roughness: 0.22,
    })
  );

  // 2. Primary Silhouette: Sculpted Fuselage Profile (nose points -Z)
  const noseLen = isCessna ? L * 0.2 : isPrivateJet ? L * 0.17 : isBoeing ? L * 0.15 : L * 0.135;
  const tailLen = L * 0.23;
  const cabinHalf = (L - noseLen - tailLen) * 0.5;
  const noseTipZ = -L * 0.5;
  const tailTipZ = L * 0.5;

  const lathePts: THREE.Vector2[] = isCessna
    ? [
        new THREE.Vector2(R * 0.36, noseTipZ),
        new THREE.Vector2(R * 0.62, noseTipZ + noseLen * 0.45),
        new THREE.Vector2(R * 0.94, noseTipZ + noseLen),
        new THREE.Vector2(R * 0.98, -L * 0.04),
        new THREE.Vector2(R * 0.82, tailTipZ - tailLen * 0.8),
        new THREE.Vector2(R * 0.44, tailTipZ - tailLen * 0.32),
        new THREE.Vector2(R * 0.18, tailTipZ),
      ]
    : [
        new THREE.Vector2(0.0, noseTipZ),
        new THREE.Vector2(R * (isBoeing || isPrivateJet ? 0.22 : 0.32), noseTipZ + noseLen * 0.16),
        new THREE.Vector2(R * (isBoeing || isPrivateJet ? 0.54 : 0.68), noseTipZ + noseLen * 0.42),
        new THREE.Vector2(R * 0.88, noseTipZ + noseLen * 0.74),
        new THREE.Vector2(R, noseTipZ + noseLen),
        new THREE.Vector2(R, tailTipZ - tailLen),
        new THREE.Vector2(R * 0.72, tailTipZ - tailLen * 0.54),
        new THREE.Vector2(R * 0.32, tailTipZ - tailLen * 0.18),
        new THREE.Vector2(R * 0.12, tailTipZ),
      ];

  const fuselageGeo = track(new THREE.LatheGeometry(lathePts, 32));
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselageMesh = new THREE.Mesh(fuselageGeo, fuselageMat);
  fuselageMesh.castShadow = castShadow;
  fuselageMesh.receiveShadow = true;
  bodyGroup.add(fuselageMesh);

  // Double-deck upper cabin hump on Atlas 747-8
  if (isHeavy747) {
    const humpGeo = track(new THREE.CapsuleGeometry(R * 0.72, L * 0.26, 12, 20));
    humpGeo.rotateX(Math.PI / 2);
    const hump = new THREE.Mesh(humpGeo, fuselageMat);
    hump.position.set(0, R * 0.42, -L * 0.2);
    hump.castShadow = castShadow;
    bodyGroup.add(hump);

    // Upper-deck passenger window strip
    const upperWinGeo = track(new THREE.BoxGeometry(R * 1.46, R * 0.14, L * 0.22));
    const upperWin = new THREE.Mesh(upperWinGeo, windowBandMat);
    upperWin.position.set(0, R * 0.62, -L * 0.18);
    bodyGroup.add(upperWin);
  }

  // Lower belly fairing
  const bellyGeo = track(
    new THREE.CylinderGeometry(R * 0.95, R * 0.95, cabinHalf * 1.48, 24, 1, false, Math.PI * 0.65, Math.PI * 0.7)
  );
  bellyGeo.rotateX(Math.PI / 2);
  const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
  bellyMesh.position.set(0, -R * 0.04, 0);
  bodyGroup.add(bellyMesh);

  // Textured Cabin Passenger Windows / Cargo Door Side Arcs (hugging fuselage cylinder seamlessly)
  const cabinPanelLen = L - noseLen - tailLen * 0.85;
  const winZ = -L * 0.02;
  const portWinGeo = track(
    new THREE.CylinderGeometry(
      R * 1.007,
      R * 1.007,
      cabinPanelLen,
      20,
      1,
      true,
      Math.PI * 1.24,
      Math.PI * 0.44
    )
  );
  portWinGeo.rotateX(Math.PI / 2);
  const portPanel = new THREE.Mesh(portWinGeo, windowBandMat);
  portPanel.position.set(0, 0, winZ);

  const stbdWinGeo = track(
    new THREE.CylinderGeometry(
      R * 1.007,
      R * 1.007,
      cabinPanelLen,
      20,
      1,
      true,
      Math.PI * 0.32,
      Math.PI * 0.44
    )
  );
  stbdWinGeo.rotateX(Math.PI / 2);
  const stbdPanel = new THREE.Mesh(stbdWinGeo, windowBandMat);
  stbdPanel.position.set(0, 0, winZ);
  bodyGroup.add(portPanel, stbdPanel);

  // Airline accent stripe extending to tail cone
  const stripeGeo = track(new THREE.BoxGeometry(R * 2.025, R * 0.11, L * 0.64));
  const stripeMesh = new THREE.Mesh(stripeGeo, accentMat);
  stripeMesh.position.set(0, -R * 0.18, -L * 0.02);
  bodyGroup.add(stripeMesh);

  // 3. Functional 3D Cockpit Interior + Transparent Windshield
  const cockpitZ = isCessna ? noseTipZ + noseLen * 1.08 : noseTipZ + noseLen * 0.74;
  const cockpitY = isHeavy747 ? R * 0.68 : isCessna ? R * 0.24 : R * 0.22;
  const cockpitScale = Math.max(0.55, R * 0.52);

  const cockpitInterior = new THREE.Group();
  cockpitInterior.position.set(0, cockpitY, cockpitZ);
  bodyGroup.add(cockpitInterior);

  // Cockpit floor & rear bulkhead
  const deckGeo = track(new THREE.BoxGeometry(R * 1.32, 0.08, cockpitScale * 2.2));
  const deck = new THREE.Mesh(deckGeo, interiorWallMat);
  deck.position.set(0, -cockpitScale * 0.36, 0);
  cockpitInterior.add(deck);

  // Glareshield & angled Avionics Instrument Panel
  const glareGeo = track(new THREE.BoxGeometry(R * 1.24, cockpitScale * 0.18, cockpitScale * 0.72));
  const glare = new THREE.Mesh(glareGeo, interiorWallMat);
  glare.position.set(0, cockpitScale * 0.12, -cockpitScale * 0.62);
  cockpitInterior.add(glare);

  const dashGeo = track(new THREE.PlaneGeometry(R * 1.15, cockpitScale * 0.42));
  const dashScreen = new THREE.Mesh(dashGeo, avionicsMat);
  dashScreen.position.set(0, -cockpitScale * 0.06, -cockpitScale * 0.66);
  dashScreen.rotation.x = -0.22;
  cockpitInterior.add(dashScreen);

  // Dual Pilot Seats
  const seatBaseGeo = track(new THREE.BoxGeometry(cockpitScale * 0.42, cockpitScale * 0.16, cockpitScale * 0.42));
  const seatBackGeo = track(new THREE.BoxGeometry(cockpitScale * 0.4, cockpitScale * 0.62, cockpitScale * 0.12));
  const seatSpacing = Math.max(0.24, R * 0.34);
  for (const sx of [-seatSpacing, seatSpacing]) {
    const sBase = new THREE.Mesh(seatBaseGeo, seatMat);
    sBase.position.set(sx, -cockpitScale * 0.22, cockpitScale * 0.32);
    const sBack = new THREE.Mesh(seatBackGeo, seatMat);
    sBack.position.set(sx, cockpitScale * 0.05, cockpitScale * 0.5);
    sBack.rotation.x = 0.12;
    cockpitInterior.add(sBase, sBack);
  }

  // Animated 3D Control Yoke / Steering Column
  const yokeGroup = new THREE.Group();
  yokeGroup.position.set(-seatSpacing, -cockpitScale * 0.16, -cockpitScale * 0.24);
  const yokeCol = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.035 * cockpitScale, 0.04 * cockpitScale, cockpitScale * 0.34, 8)),
    chromeMat
  );
  yokeCol.position.y = cockpitScale * 0.12;
  const yokeBar = new THREE.Mesh(
    track(new THREE.BoxGeometry(cockpitScale * 0.34, 0.045 * cockpitScale, 0.045 * cockpitScale)),
    interiorWallMat
  );
  yokeBar.position.y = cockpitScale * 0.28;
  const yokeGripL = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.045 * cockpitScale, cockpitScale * 0.16, 0.045 * cockpitScale)),
    accentMat
  );
  yokeGripL.position.set(-cockpitScale * 0.15, cockpitScale * 0.33, 0);
  const yokeGripR = yokeGripL.clone();
  yokeGripR.position.x = cockpitScale * 0.15;
  yokeGroup.add(yokeCol, yokeBar, yokeGripL, yokeGripR);
  cockpitInterior.add(yokeGroup);

  // Animated Center Throttle Quadrant
  const throttlePedestal = new THREE.Mesh(
    track(new THREE.BoxGeometry(cockpitScale * 0.28, cockpitScale * 0.32, cockpitScale * 0.56)),
    interiorWallMat
  );
  throttlePedestal.position.set(0, -cockpitScale * 0.24, -cockpitScale * 0.12);
  cockpitInterior.add(throttlePedestal);

  const throttleGroup = new THREE.Group();
  throttleGroup.position.set(0, -cockpitScale * 0.08, -cockpitScale * 0.14);
  for (const lx of [-0.05 * cockpitScale, 0.05 * cockpitScale]) {
    const arm = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.03 * cockpitScale, cockpitScale * 0.18, 0.03 * cockpitScale)),
      chromeMat
    );
    arm.position.set(lx, cockpitScale * 0.08, 0);
    const knob = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.06 * cockpitScale, 0.05 * cockpitScale, 0.07 * cockpitScale)),
      interiorWallMat
    );
    knob.position.set(lx, cockpitScale * 0.18, 0);
    throttleGroup.add(arm, knob);
  }
  cockpitInterior.add(throttleGroup);

  // Side Console Walls & Rear Bulkhead Door
  const sideWallGeo = track(new THREE.BoxGeometry(cockpitScale * 0.12, cockpitScale * 0.44, cockpitScale * 1.45));
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(sideWallGeo, interiorWallMat);
    sideWall.position.set(side * (R * 0.64), -cockpitScale * 0.14, -cockpitScale * 0.08);
    cockpitInterior.add(sideWall);
  }

  // Windshield Center Mullion Post & Magnetic Standby Compass
  const centerPost = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.05 * cockpitScale, cockpitScale * 0.56, 0.06 * cockpitScale)),
    interiorWallMat
  );
  centerPost.position.set(0, cockpitScale * 0.34, -cockpitScale * 0.62);
  centerPost.rotation.x = 0.28;
  cockpitInterior.add(centerPost);

  const compassHousing = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.11 * cockpitScale, 0.09 * cockpitScale, 0.09 * cockpitScale)),
    interiorWallMat
  );
  compassHousing.position.set(0, cockpitScale * 0.44, -cockpitScale * 0.55);
  const compassDial = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.08 * cockpitScale, 0.06 * cockpitScale)),
    track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
  );
  compassDial.position.set(0, cockpitScale * 0.44, -cockpitScale * 0.504);
  cockpitInterior.add(compassHousing, compassDial);

  // Overhead Eyebrow Switch Panel
  const overheadPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(R * 0.88, 0.07 * cockpitScale, cockpitScale * 0.62)),
    interiorWallMat
  );
  overheadPanel.position.set(0, cockpitScale * 0.62, -cockpitScale * 0.15);
  overheadPanel.rotation.x = 0.26;
  cockpitInterior.add(overheadPanel);

  // Animated 3D Landing Gear Lever (Right of Center MFD)
  const gearLeverGroup = new THREE.Group();
  gearLeverGroup.position.set(cockpitScale * 0.42, -cockpitScale * 0.06, -cockpitScale * 0.56);
  const gearArm = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.018 * cockpitScale, 0.018 * cockpitScale, cockpitScale * 0.19, 8)),
    chromeMat
  );
  gearArm.rotation.x = Math.PI / 2;
  gearArm.position.z = cockpitScale * 0.09;
  const gearWheelKnob = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.045 * cockpitScale, 0.045 * cockpitScale, 0.04 * cockpitScale, 12)),
    tireMat
  );
  gearWheelKnob.rotation.z = Math.PI / 2;
  gearWheelKnob.position.z = cockpitScale * 0.18;
  gearLeverGroup.add(gearArm, gearWheelKnob);
  cockpitInterior.add(gearLeverGroup);

  // Animated 3D Flaps Lever (Right Side of Center Pedestal)
  const flapsLeverGroup = new THREE.Group();
  flapsLeverGroup.position.set(cockpitScale * 0.14, -cockpitScale * 0.08, -cockpitScale * 0.12);
  const flapArm = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.024 * cockpitScale, cockpitScale * 0.17, 0.024 * cockpitScale)),
    chromeMat
  );
  flapArm.position.y = cockpitScale * 0.085;
  const flapHandle = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.075 * cockpitScale, 0.032 * cockpitScale, 0.055 * cockpitScale)),
    accentMat
  );
  flapHandle.position.y = cockpitScale * 0.17;
  flapsLeverGroup.add(flapArm, flapHandle);
  cockpitInterior.add(flapsLeverGroup);

  // Rudder Pedals (Captain & First Officer Wells)
  const pedalGeo = track(new THREE.BoxGeometry(cockpitScale * 0.14, cockpitScale * 0.11, 0.03 * cockpitScale));
  for (const px of [-seatSpacing - 0.1 * cockpitScale, -seatSpacing + 0.1 * cockpitScale, seatSpacing - 0.1 * cockpitScale, seatSpacing + 0.1 * cockpitScale]) {
    const pedal = new THREE.Mesh(pedalGeo, chromeMat);
    pedal.position.set(px, -cockpitScale * 0.28, -cockpitScale * 0.54);
    pedal.rotation.x = -0.35;
    cockpitInterior.add(pedal);
  }

  // Outer Faceted Cockpit Glass Windshield
  const windshieldGeo = track(
    new THREE.CylinderGeometry(R * 0.8, R * 0.94, noseLen * 0.42, 10, 1, false, -1.02, 2.04)
  );
  windshieldGeo.rotateX(Math.PI / 2);
  const windshield = new THREE.Mesh(windshieldGeo, cockpitGlassMat);
  windshield.position.set(0, cockpitY + R * 0.06, cockpitZ - cockpitScale * 0.25);
  windshield.scale.set(0.94, 0.72, 1);
  windshield.renderOrder = 5;
  bodyGroup.add(windshield);

  const cockpitEyeLocal = new THREE.Vector3(
    -seatSpacing * 0.14,
    gearHeightM + cockpitY + cockpitScale * 0.24,
    cockpitZ + cockpitScale * 0.16
  );

  // 3b. Passenger Cabin Port Window View Anchor (frames port wing, flaps, engine & terrain below)
  const cabinWinY = isCessna ? R * 0.18 : R * 0.24;
  const cabinWinZ = isCessna ? -L * 0.12 : -L * 0.16;
  const cabinEyeLocal = new THREE.Vector3(
    -(R * 1.07),
    gearHeightM + cabinWinY,
    cabinWinZ
  );

  // Sculpted Port Cabin Window Sill Reference Bezel along inner window edge
  const cabinSill = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.05, 0.05, R * 0.42)),
    interiorWallMat
  );
  cabinSill.position.set(-(R * 1.015), cabinWinY - R * 0.12, cabinWinZ + R * 0.12);
  bodyGroup.add(cabinSill);

  // 4. Main Wings, Dihedral, Winglets, Moving Spoilers & Hinged Moving Flaps
  const flapRigs: FlapRig[] = [];
  const spoilerGroups: THREE.Group[] = [];
  const rootWingY = isHighWing ? R * 0.74 : -R * 0.3;
  const wingMountZ = isCessna ? -L * 0.04 : L * 0.02;
  const dihedralDeg = isHighWing ? 1.8 : 4.5;
  const dihedralRad = THREE.MathUtils.degToRad(dihedralDeg);
  const sweepFactor = isCessna ? 0.04 : isRegional ? 0.1 : 0.44;
  const sweepZ = halfSpan * sweepFactor;
  const rootChord = isCessna ? L * 0.19 : L * 0.21;
  const tipChord = isCessna ? L * 0.13 : L * 0.058;

  const buildWingSide = (side: 1 | -1) => {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -rootChord * 0.5);
    wingShape.lineTo(side * halfSpan, sweepZ - tipChord * 0.5);
    wingShape.lineTo(side * halfSpan, sweepZ + tipChord * 0.5);
    wingShape.lineTo(0, rootChord * 0.65);
    wingShape.closePath();

    const wingGeo = track(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: R * 0.22,
        bevelEnabled: true,
        bevelThickness: R * 0.07,
        bevelSize: isCessna ? 0.06 : 0.18,
        bevelSegments: 2,
      })
    );
    wingGeo.rotateX(Math.PI / 2);

    const wing = new THREE.Mesh(wingGeo, wingMat);
    wing.position.set(0, rootWingY, wingMountZ);
    wing.rotation.z = side * dihedralRad;
    wing.castShadow = castShadow;
    wing.receiveShadow = true;
    bodyGroup.add(wing);

    // Cessna high-wing diagonal support strut
    if (isCessna) {
      const strutLen = halfSpan * 0.64;
      const strut = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.05, 0.055, strutLen, 8)),
        fuselageMat
      );
      strut.position.set(side * halfSpan * 0.34, rootWingY - R * 0.68, wingMountZ + 0.05);
      strut.rotation.z = -side * THREE.MathUtils.degToRad(58);
      bodyGroup.add(strut);
    }

    // Airframe-specific Wingtip Architecture
    if (!isCessna && !isRegional) {
      const tipX = side * (halfSpan - 0.12);
      const tipY = rootWingY + Math.sin(dihedralRad) * halfSpan;
      const tipZ = wingMountZ + sweepZ + tipChord * 0.38;

      const wingletShape = new THREE.Shape();
      wingletShape.moveTo(0, 0);
      wingletShape.lineTo(tipChord * 0.9, 0);
      wingletShape.lineTo(tipChord * 1.25, R * 1.15);
      wingletShape.lineTo(tipChord * 0.55, R * 1.15);
      wingletShape.closePath();
      const wingletGeo = track(
        new THREE.ExtrudeGeometry(wingletShape, {
          depth: 0.11,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.03,
          bevelSegments: 1,
        })
      );
      wingletGeo.rotateY(Math.PI / 2);
      const winglet = new THREE.Mesh(wingletGeo, accentMat);
      winglet.position.set(tipX, tipY, tipZ);
      winglet.rotation.z = -side * THREE.MathUtils.degToRad(14);
      winglet.castShadow = castShadow;
      bodyGroup.add(winglet);

      // Boeing-style lower Split-Scimitar downward strake
      if (isBoeing) {
        const lowerWinglet = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.11, R * 0.72, tipChord * 0.52)),
          accentMat
        );
        lowerWinglet.position.set(tipX + side * 0.06, tipY - R * 0.32, tipZ + 0.1);
        lowerWinglet.rotation.z = side * THREE.MathUtils.degToRad(18);
        bodyGroup.add(lowerWinglet);
      }
    }

    // Hinged Trailing-Edge Flaps (port & starboard)
    const flapLen = halfSpan * 0.44;
    const flapChord = Math.max(0.42, rootChord * 0.24);
    const midFrac = 0.38;
    const flapCenterX = side * halfSpan * midFrac;
    const flapCenterY = rootWingY - R * 0.08 + Math.sin(dihedralRad) * halfSpan * midFrac;
    const flapBaseZ = wingMountZ + rootChord * 0.62 + sweepZ * midFrac * 0.72;
    const flapSweep = side * Math.atan2(sweepZ * 0.58, halfSpan);

    const flapGroup = new THREE.Group();
    flapGroup.position.set(flapCenterX, flapCenterY, flapBaseZ);
    flapGroup.rotation.z = side * dihedralRad;
    flapGroup.rotation.y = -flapSweep;

    const flapPanel = new THREE.Mesh(
      track(new THREE.BoxGeometry(flapLen, Math.max(0.08, R * 0.11), flapChord)),
      flapMat
    );
    flapPanel.position.z = flapChord * 0.42; // Hinge at leading edge of flap
    flapPanel.castShadow = castShadow;
    flapGroup.add(flapPanel);
    bodyGroup.add(flapGroup);

    flapRigs.push({
      group: flapGroup,
      side,
      baseZ: flapBaseZ,
      baseY: flapCenterY,
      sweepAngleRad: -flapSweep,
    });

    // Upper-Wing Air Brake / Spoiler Panel (hinged ahead of trailing-edge flap)
    const spoilerChord = Math.max(0.28, rootChord * 0.16);
    const spoilerGroup = new THREE.Group();
    spoilerGroup.position.set(
      flapCenterX,
      rootWingY + R * 0.13 + Math.sin(dihedralRad) * halfSpan * midFrac,
      flapBaseZ - flapChord * 0.62
    );
    spoilerGroup.rotation.z = side * dihedralRad;
    spoilerGroup.rotation.y = -flapSweep;

    const spoilerPanel = new THREE.Mesh(
      track(new THREE.BoxGeometry(flapLen * 0.86, 0.055, spoilerChord)),
      accentMat
    );
    spoilerPanel.position.z = spoilerChord * 0.45;
    spoilerPanel.castShadow = castShadow;
    spoilerGroup.add(spoilerPanel);
    bodyGroup.add(spoilerGroup);
    spoilerGroups.push(spoilerGroup);
  };
  buildWingSide(1);
  buildWingSide(-1);

  // 5. Vertical Tail Fin + Hinged Moving Rudder + Horizontal Stabilizers
  const vTailH = isCessna ? R * 2.55 : R * 3.15;
  const vTailBaseZ = tailTipZ - tailLen * 0.82;
  const vTailFixedLen = L * 0.135;

  const vTailShape = new THREE.Shape();
  vTailShape.moveTo(0, 0);
  vTailShape.lineTo(vTailFixedLen, 0);
  vTailShape.lineTo(vTailFixedLen + L * 0.045, vTailH);
  vTailShape.lineTo(vTailFixedLen - L * 0.025, vTailH);
  vTailShape.closePath();

  const vTailGeo = track(
    new THREE.ExtrudeGeometry(vTailShape, {
      depth: isCessna ? 0.12 : 0.24,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    })
  );
  vTailGeo.rotateY(-Math.PI / 2);
  const vTail = new THREE.Mesh(vTailGeo, tailMat);
  vTail.position.set(isCessna ? 0.06 : 0.12, R * 0.45, vTailBaseZ);
  vTail.castShadow = castShadow;
  bodyGroup.add(vTail);

  // Hinged Moving Rudder Assembly on trailing edge of vertical stabilizer
  const rudderGroup = new THREE.Group();
  rudderGroup.position.set(0, R * 0.45, vTailBaseZ + vTailFixedLen);
  const rudderShape = new THREE.Shape();
  rudderShape.moveTo(0, 0);
  rudderShape.lineTo(L * 0.055, 0);
  rudderShape.lineTo(L * 0.09, vTailH * 0.96);
  rudderShape.lineTo(L * 0.045, vTailH * 0.96);
  rudderShape.closePath();
  const rudderGeo = track(
    new THREE.ExtrudeGeometry(rudderShape, {
      depth: isCessna ? 0.1 : 0.18,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 1,
    })
  );
  rudderGeo.rotateY(-Math.PI / 2);
  const rudderMesh = new THREE.Mesh(rudderGeo, accentMat);
  rudderMesh.position.x = isCessna ? 0.05 : 0.09;
  rudderMesh.castShadow = castShadow;
  rudderGroup.add(rudderMesh);
  bodyGroup.add(rudderGroup);

  // Horizontal Stabilizers (T-Tail on Private Jet / Regional ATR-72, Low Tail otherwise)
  const hSpan = halfSpan * (isCessna ? 0.34 : 0.37);
  const hStabY = isTTail ? R * 0.45 + vTailH * 0.96 : R * 0.22;
  const hStabZ = isTTail ? vTailBaseZ + vTailFixedLen + L * 0.03 : tailTipZ - tailLen * 0.32;

  const buildHStab = (side: 1 | -1) => {
    const hShape = new THREE.Shape();
    hShape.moveTo(0, -L * 0.055);
    hShape.lineTo(side * hSpan, L * 0.035);
    hShape.lineTo(side * hSpan, L * 0.075);
    hShape.lineTo(0, L * 0.06);
    hShape.closePath();

    const hGeo = track(
      new THREE.ExtrudeGeometry(hShape, {
        depth: R * 0.11,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
      })
    );
    hGeo.rotateX(Math.PI / 2);
    const hMesh = new THREE.Mesh(hGeo, wingMat);
    hMesh.position.set(0, hStabY, hStabZ);
    hMesh.rotation.z = side * THREE.MathUtils.degToRad(isTTail ? -2 : 4);
    hMesh.castShadow = castShadow;
    bodyGroup.add(hMesh);
  };
  buildHStab(1);
  buildHStab(-1);

  // 6. Animated Propellers OR Turbofan Engines (per Propulsion Type)
  const fanDisks: THREE.Object3D[] = [];
  const propBlurDisks: THREE.Mesh[] = [];

  const fanMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.82,
      roughness: 0.28,
    })
  );

  if (spec.propulsion === 'piston-prop') {
    // Small Cessna: Single Nose Propeller Assembly + Cooling Louvers
    const noseProp = new THREE.Group();
    noseProp.position.set(0, 0, noseTipZ - 0.14);

    const bladeGeo = track(new THREE.BoxGeometry(1.98, 0.16, 0.04));
    for (let b = 0; b < 2; b++) {
      const blade = new THREE.Mesh(bladeGeo, fanMat);
      blade.rotation.z = (b * Math.PI) / 2;
      noseProp.add(blade);
    }
    const spinner = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.22, 0.45, 16)),
      chromeMat
    );
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -0.18;
    noseProp.add(spinner);

    const blurDisc = new THREE.Mesh(
      track(new THREE.CircleGeometry(1.02, 24)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0xcbd5e1,
          transparent: true,
          opacity: 0.12,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    blurDisc.position.z = -0.02;
    noseProp.add(blurDisc);
    propBlurDisks.push(blurDisc);

    bodyGroup.add(noseProp);
    fanDisks.push(noseProp);
  } else if (spec.propulsion === 'turboprop') {
    // Regional ATR-72: Twin Wing-Mounted 6-Blade Turboprop Nacelles
    const nacRad = R * 0.36;
    const nacLen = L * 0.15;
    const nacGeo = track(new THREE.CylinderGeometry(nacRad * 0.86, nacRad * 0.6, nacLen, 16));
    nacGeo.rotateX(Math.PI / 2);
    const bladeGeo = track(new THREE.BoxGeometry(nacRad * 4.8, nacRad * 0.24, 0.05));
    const spinGeo = track(new THREE.ConeGeometry(nacRad * 0.48, nacLen * 0.26, 14));
    spinGeo.rotateX(-Math.PI / 2);
    const blurMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    for (const side of [-1, 1] as const) {
      const nacGroup = new THREE.Group();
      nacGroup.position.set(side * halfSpan * 0.3, rootWingY - R * 0.14, wingMountZ - L * 0.04);

      const nac = new THREE.Mesh(nacGeo, engineCowlingMat);
      nac.castShadow = castShadow;
      nacGroup.add(nac);

      const propGroup = new THREE.Group();
      propGroup.position.z = -nacLen * 0.56;
      for (let b = 0; b < 6; b++) {
        const blade = new THREE.Mesh(bladeGeo, fanMat);
        blade.rotation.z = (b * Math.PI) / 3;
        propGroup.add(blade);
      }
      const sp = new THREE.Mesh(spinGeo, chromeMat);
      sp.position.z = -nacLen * 0.14;
      propGroup.add(sp);

      const blur = new THREE.Mesh(track(new THREE.CircleGeometry(nacRad * 2.45, 24)), blurMat);
      blur.position.z = -0.04;
      propGroup.add(blur);
      propBlurDisks.push(blur);

      nacGroup.add(propGroup);
      fanDisks.push(propGroup);
      bodyGroup.add(nacGroup);
    }
  } else {
    // Turbofan Jets (Private Jet Aft-Mounted OR Wing-Mounted 2 or 4 Engines)
    const enginePositions =
      spec.propulsion === 'turbofan-aft'
        ? [
            { x: -R * 1.48, z: tailTipZ - tailLen * 1.05, y: R * 0.48, isAft: true },
            { x: R * 1.48, z: tailTipZ - tailLen * 1.05, y: R * 0.48, isAft: true },
          ]
        : spec.engines === 4
          ? [
              { x: -halfSpan * 0.34, z: -L * 0.04, y: -R * 0.62, isAft: false },
              { x: halfSpan * 0.34, z: -L * 0.04, y: -R * 0.62, isAft: false },
              { x: -halfSpan * 0.62, z: L * 0.06, y: -R * 0.48, isAft: false },
              { x: halfSpan * 0.62, z: L * 0.06, y: -R * 0.48, isAft: false },
            ]
          : [
              { x: -halfSpan * 0.34, z: -L * 0.04, y: -R * 0.62, isAft: false },
              { x: halfSpan * 0.34, z: -L * 0.04, y: -R * 0.62, isAft: false },
            ];

    const engRad = isPrivateJet ? R * 0.46 : R * 0.48;
    const engLen = isPrivateJet ? L * 0.145 : L * 0.125;
    const cowlingGeo = track(new THREE.CylinderGeometry(engRad, engRad * 0.88, engLen, 24, 1, true));
    cowlingGeo.rotateX(Math.PI / 2);

    const lipGeo = track(new THREE.TorusGeometry(engRad * 0.96, engRad * 0.09, 10, 24));
    const coreGeo = track(new THREE.ConeGeometry(engRad * 0.42, engLen * 0.45, 16));
    coreGeo.rotateX(Math.PI / 2);
    const pylonGeo = track(new THREE.BoxGeometry(engRad * 0.36, R * 0.55, engLen * 0.8));
    const bladeGeo = track(new THREE.BoxGeometry(engRad * 1.75, engRad * 0.14, 0.06));
    const spinnerGeo = track(new THREE.ConeGeometry(engRad * 0.25, engLen * 0.24, 16));
    spinnerGeo.rotateX(-Math.PI / 2);

    for (const pos of enginePositions) {
      const engGroup = new THREE.Group();
      engGroup.position.set(pos.x, pos.y, pos.z);

      const cowling = new THREE.Mesh(cowlingGeo, engineCowlingMat);
      cowling.castShadow = castShadow;
      engGroup.add(cowling);

      const lip = new THREE.Mesh(lipGeo, chromeMat);
      lip.position.z = -engLen * 0.5;
      engGroup.add(lip);

      const exhaust = new THREE.Mesh(coreGeo, bellyMat);
      exhaust.position.z = engLen * 0.52;
      engGroup.add(exhaust);

      const pylon = new THREE.Mesh(pylonGeo, wingMat);
      if (pos.isAft) {
        pylon.rotation.z = Math.PI / 2;
        pylon.position.set(pos.x > 0 ? -engRad * 0.95 : engRad * 0.95, 0, engLen * 0.05);
      } else {
        pylon.position.set(0, engRad * 0.9, engLen * 0.1);
      }
      engGroup.add(pylon);

      const fanAssembly = new THREE.Group();
      fanAssembly.position.z = -engLen * 0.34;
      for (let b = 0; b < 6; b++) {
        const blade = new THREE.Mesh(bladeGeo, fanMat);
        blade.rotation.z = (b * Math.PI) / 6;
        fanAssembly.add(blade);
      }
      const spinner = new THREE.Mesh(spinnerGeo, chromeMat);
      spinner.position.z = -0.18;
      fanAssembly.add(spinner);

      engGroup.add(fanAssembly);
      fanDisks.push(fanAssembly);
      bodyGroup.add(engGroup);
    }
  }

  // 7. Articulated Pivoting Landing Gear (True Retraction Animation into Wheel Wells)
  const gearGroups: THREE.Group[] = [];
  const gearPivots: GearPivotRig[] = [];
  const strutLen = gearHeightM - R * 0.46;
  const wheelRad = isCessna ? 0.24 : 0.46;
  const strutGeo = track(
    new THREE.CylinderGeometry(isCessna ? 0.045 : 0.11, isCessna ? 0.045 : 0.11, strutLen, 10)
  );
  const wheelGeo = track(
    new THREE.CylinderGeometry(wheelRad, wheelRad, isCessna ? 0.18 : 0.32, 18)
  );
  wheelGeo.rotateZ(Math.PI / 2);

  const addGearAssembly = (
    x: number,
    z: number,
    dualPairs: boolean,
    axis: 'x' | 'z',
    retractAngleRad: number
  ) => {
    const gGroup = new THREE.Group();
    gGroup.position.set(x, -R * 0.5, z);

    const strut = new THREE.Mesh(strutGeo, chromeMat);
    strut.position.y = -strutLen * 0.5;
    gGroup.add(strut);

    const wheelY = -strutLen + wheelRad * 0.94;
    if (isCessna) {
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(0, wheelY, 0);
      gGroup.add(wheel);
      const fairing = new THREE.Mesh(
        track(new THREE.SphereGeometry(wheelRad * 1.18, 12, 10)),
        fuselageMat
      );
      fairing.scale.set(0.65, 0.85, 1.45);
      fairing.position.set(0, wheelY + 0.02, 0.04);
      gGroup.add(fairing);
    } else {
      const zOffsets = dualPairs ? [-0.55, 0.55] : [0];
      for (const zo of zOffsets) {
        const wLeft = new THREE.Mesh(wheelGeo, tireMat);
        wLeft.position.set(-0.32, wheelY, zo);
        gGroup.add(wLeft);

        const wRight = new THREE.Mesh(wheelGeo, tireMat);
        wRight.position.set(0.32, wheelY, zo);
        gGroup.add(wRight);
      }
    }

    bodyGroup.add(gGroup);
    gearGroups.push(gGroup);
    gearPivots.push({ group: gGroup, axis, retractAngleRad });
  };

  const dualMain = isHeavy747 || isCargo || spec.category === 'Wide-Body';
  addGearAssembly(0, noseTipZ + noseLen * 0.95, false, 'x', Math.PI * 0.52); // Nose folds up forward
  addGearAssembly(-R * 1.45, L * 0.05, dualMain, 'z', Math.PI * 0.48); // Left main folds inward
  addGearAssembly(R * 1.45, L * 0.05, dualMain, 'z', -Math.PI * 0.48); // Right main folds inward

  // 8. Navigation Lights, Wingtip Strobes, Anti-Collision Beacon & Landing Light
  const navGeo = track(new THREE.SphereGeometry(isCessna ? 0.14 : 0.24, 10, 10));
  const portMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const stbdMat = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const whiteMat = track(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xff2a2a }));

  const wingTipY = rootWingY + Math.sin(dihedralRad) * halfSpan;
  const wingTipZ = wingMountZ + sweepZ;

  const portLight = new THREE.Mesh(navGeo, portMat);
  portLight.position.set(-halfSpan, wingTipY, wingTipZ);
  bodyGroup.add(portLight);

  const stbdLight = new THREE.Mesh(navGeo, stbdMat);
  stbdLight.position.set(halfSpan, wingTipY, wingTipZ);
  bodyGroup.add(stbdLight);

  const tailNav = new THREE.Mesh(navGeo, whiteMat);
  tailNav.position.set(0, R * 0.35, tailTipZ);
  bodyGroup.add(tailNav);

  const beaconLight = new THREE.Mesh(navGeo, beaconMat);
  beaconLight.position.set(0, isHeavy747 ? R * 1.18 : R * 1.03, -L * 0.08);
  bodyGroup.add(beaconLight);

  const beamGeo = track(
    new THREE.ConeGeometry(isCessna ? 2.4 : 5.5, isCessna ? 15 : 28, 16, 1, true)
  );
  beamGeo.rotateX(Math.PI / 2);
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const landingBeam = new THREE.Mesh(beamGeo, beamMat);
  landingBeam.position.set(0, -R * 0.6, noseTipZ - (isCessna ? 7 : 13));
  bodyGroup.add(landingBeam);

  // 9. Soft Radial Contact Shadow Grounding Plane
  const shadowGeo = track(new THREE.PlaneGeometry(spec.wingspanM * 1.15, L * 1.18));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.06, 0);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    fanDisks,
    propBlurDisks,
    gearGroups,
    gearPivots,
    flapRigs,
    spoilerGroups,
    rudderGroup,
    yokeGroup,
    throttleGroup,
    gearLeverGroup,
    flapsLeverGroup,
    avionicsCanvas: avionicsBundle.canvas,
    avionicsCtx: avionicsBundle.ctx,
    avionicsTex,
    beaconLight,
    strobeLights: [portLight, stbdLight],
    navLights: [portLight, stbdLight, tailNav],
    landingBeam,
    contactShadow,
    gearHeightM,
    cockpitEyeLocal,
    cabinEyeLocal,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
