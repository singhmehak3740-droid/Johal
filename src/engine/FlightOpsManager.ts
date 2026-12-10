import * as THREE from 'three';
import {
  AircraftSpec,
  AirportSpec,
  FlightOpsPhase,
  FlightOpsState,
  FlightStartMode,
  LandingEvaluation,
  OpsStepItem,
} from '../types/simulator';

export interface GuidanceTarget {
  visible: boolean;
  x: number;
  z: number;
  label: string;
  colorHex: number;
}

export interface OpsTelemetryInput {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  onGround: boolean;
  enginesRunning: boolean;
  brakesOn: boolean;
  brakingInput: boolean;
  gearDown: boolean;
  flapsIndex: number;
  throttlePct: number;
  airspeedKts: number;
  groundSpeedKts: number;
  aglFt: number;
  headingDeg: number;
  rollDeg: number;
  lastTouchdownFpm: number;
}

export class FlightOpsManager {
  private departure!: AirportSpec;
  private arrival!: AirportSpec;
  private aircraft!: AircraftSpec;
  private startMode: FlightStartMode = 'runway';
  private arrivalOffsetZ = -18000;
  private assignedArrivalGateId = 'A4';
  private assignedGateLocalX = -168;
  private assignedGateLocalZ = -34;

  private atcTakeoffCleared = false;
  private atcLandingCleared = false;
  private atcMessage = 'GROUND: Start engines and release parking brakes for push & taxi.';
  private opsPhase: FlightOpsPhase = 'PREFLIGHT';

  private stepDone = new Set<string>();
  private brakesAppliedAfterTouchdown = false;
  private lastTouchdownRecorded = false;
  private landingEval: LandingEvaluation | null = null;
  private stepJustCompletedCallback?: () => void;

  public setOnStepComplete(cb: () => void): void {
    this.stepJustCompletedCallback = cb;
  }

  public configure(
    aircraft: AircraftSpec,
    departure: AirportSpec,
    arrival: AirportSpec,
    startMode: FlightStartMode,
    arrivalOffsetZ: number
  ): void {
    this.aircraft = aircraft;
    this.departure = departure;
    this.arrival = arrival;
    this.startMode = startMode;
    this.arrivalOffsetZ = arrivalOffsetZ;
    this.stepDone.clear();
    this.brakesAppliedAfterTouchdown = false;
    this.lastTouchdownRecorded = false;
    this.landingEval = null;

    const arrGate =
      arrival.gates.find((g) => g.id === 'A4') ||
      arrival.gates[0] || { id: 'A1', x: -168, z: -34, headingDeg: 270, jetwaySide: 'port' };
    this.assignedArrivalGateId = arrGate.id;
    this.assignedGateLocalX = arrGate.x;
    this.assignedGateLocalZ = arrGate.z;

    const depRwy = departure.runways[0]?.id ?? '36/18';
    const arrRwy = arrival.runways[0]?.id ?? '36/18';

    if (startMode === 'gate') {
      this.atcTakeoffCleared = false;
      this.atcLandingCleared = false;
      this.opsPhase = 'PREFLIGHT';
      this.atcMessage = `${departure.iata} GROUND: Start engines & release parking brakes to taxi Runway ${depRwy}.`;
    } else if (startMode === 'runway') {
      this.stepDone.add('t1_engines');
      this.stepDone.add('t2_brakes');
      this.stepDone.add('t3_taxi');
      this.atcTakeoffCleared = false;
      this.atcLandingCleared = false;
      this.opsPhase = 'TAKEOFF';
      this.atcMessage = `${departure.iata} TOWER: Holding on Runway ${depRwy}. Request ATC takeoff clearance.`;
    } else {
      // Airborne Final Approach
      [
        't1_engines',
        't2_brakes',
        't3_taxi',
        't4_atc',
        't5_align',
        't6_throttle',
        't7_accelerate',
        't8_liftoff',
      ].forEach((id) => this.stepDone.add(id));
      this.atcTakeoffCleared = true;
      this.atcLandingCleared = false;
      this.opsPhase = 'APPROACH';
      this.atcMessage = `${arrival.iata} APPROACH: Established 2.1 NM final RWY ${arrRwy}. Request landing clearance.`;
    }
  }

  public requestTakeoffClearance(): boolean {
    if (this.atcTakeoffCleared) return false;
    const rwy = this.departure?.runways[0]?.id ?? '36/18';
    this.atcTakeoffCleared = true;
    this.stepDone.add('t4_atc');
    this.atcMessage = `${this.departure?.iata ?? 'TWR'} TOWER: Cleared for takeoff Runway ${rwy}, wind calm. Fly runway heading.`;
    return true;
  }

  public requestLandingClearance(): boolean {
    if (this.atcLandingCleared) return false;
    const rwy = this.arrival?.runways[0]?.id ?? '36/18';
    this.atcLandingCleared = true;
    this.stepDone.add('l2_atc');
    this.atcMessage = `${this.arrival?.iata ?? 'TWR'} TOWER: Cleared to land Runway ${rwy}, vacate left to Gate ${this.assignedArrivalGateId}.`;
    return true;
  }

  public onVectoredToFinal(): void {
    const arrRwy = this.arrival?.runways[0]?.id ?? '36/18';
    [
      't1_engines',
      't2_brakes',
      't3_taxi',
      't4_atc',
      't5_align',
      't6_throttle',
      't7_accelerate',
      't8_liftoff',
      'l1_navigate',
    ].forEach((id) => this.stepDone.add(id));
    this.opsPhase = 'APPROACH';
    this.atcMessage = `${this.arrival?.iata ?? 'APP'} APPROACH: Vectored to ILS final RWY ${arrRwy}. Request clearance, extend gear & flaps.`;
  }

  private markDone(stepId: string): void {
    if (!this.stepDone.has(stepId)) {
      this.stepDone.add(stepId);
      this.stepJustCompletedCallback?.();
    }
  }

  public update(input: OpsTelemetryInput): void {
    if (!this.aircraft || !this.arrival || !this.departure) return;

    const { x, y, z } = input.position;
    const hdgErr = Math.min(input.headingDeg, 360 - input.headingDeg);
    const arrThresholdZ = this.arrivalOffsetZ + 1400;
    const distToArrThresholdM = Math.hypot(x, z - arrThresholdZ);
    const rotateMinKts = Math.max(42, this.aircraft.stallSpeedKts * 0.65);

    // Track Takeoff Sequence Steps 1..8
    const takeoffComplete = this.stepDone.has('t8_liftoff');
    if (!takeoffComplete) {
      if (input.enginesRunning) {
        this.markDone('t1_engines');
      }
      if (this.stepDone.has('t1_engines') && !input.brakesOn) {
        this.markDone('t2_brakes');
      }
      if (
        this.stepDone.has('t2_brakes') &&
        input.onGround &&
        (x > -72 || Math.abs(x) < 35) &&
        z > 500
      ) {
        this.markDone('t3_taxi');
      }
      if (this.atcTakeoffCleared) {
        this.markDone('t4_atc');
      }
      if (
        input.onGround &&
        Math.abs(x) < 16 &&
        z >= -200 &&
        z <= 1420 &&
        hdgErr <= 18
      ) {
        this.markDone('t5_align');
      }
      if (
        (this.stepDone.has('t5_align') || Math.abs(x) < 28) &&
        input.throttlePct >= 62
      ) {
        this.markDone('t6_throttle');
      }
      if (
        this.stepDone.has('t6_throttle') &&
        input.onGround &&
        input.groundSpeedKts >= rotateMinKts
      ) {
        this.markDone('t7_accelerate');
      }
      if (!input.onGround && input.aglFt >= 18) {
        this.markDone('t8_liftoff');
        // Ensure earlier prerequisite steps close cleanly if pilot rotated early
        this.markDone('t1_engines');
        this.markDone('t2_brakes');
        this.markDone('t3_taxi');
        this.markDone('t5_align');
        this.markDone('t6_throttle');
        this.markDone('t7_accelerate');
      }
    }

    // Track Landing Sequence Steps 1..10 once airborne (or vectored)
    const airborneOrApproach = this.stepDone.has('t8_liftoff') || !input.onGround;
    if (airborneOrApproach) {
      if (distToArrThresholdM <= 9500 || z <= this.arrivalOffsetZ + 11500) {
        this.markDone('l1_navigate');
      }
      if (this.atcLandingCleared) {
        this.markDone('l2_atc');
      }
      if (
        !input.onGround &&
        distToArrThresholdM <= 7500 &&
        Math.abs(x) <= 135 &&
        hdgErr <= 24
      ) {
        this.markDone('l3_align');
      }
      const maxApproachKts = Math.max(this.aircraft.stallSpeedKts + 68, 175);
      if (
        (this.stepDone.has('l1_navigate') || distToArrThresholdM <= 7500) &&
        input.airspeedKts <= maxApproachKts
      ) {
        this.markDone('l4_speed');
      }
      if (this.stepDone.has('l1_navigate') && input.gearDown) {
        this.markDone('l5_gear');
      }
      if (this.stepDone.has('l1_navigate') && input.flapsIndex >= 2) {
        this.markDone('l6_flaps');
      }

      // L7 Touchdown at Arrival Airport Corridor
      const insideArrivalAirfield =
        Math.abs(x) <= 85 &&
        z >= this.arrivalOffsetZ - 2100 &&
        z <= this.arrivalOffsetZ + 1600;

      if (
        input.onGround &&
        insideArrivalAirfield &&
        !this.lastTouchdownRecorded &&
        (this.stepDone.has('l1_navigate') || y < 2)
      ) {
        this.lastTouchdownRecorded = true;
        this.markDone('l1_navigate');
        this.markDone('l3_align');
        this.markDone('l4_speed');
        if (input.gearDown) this.markDone('l5_gear');
        this.markDone('l7_touchdown');
        this.landingEval = this.computeLandingEvaluation(
          x,
          z,
          input.lastTouchdownFpm || -160,
          input.headingDeg,
          input.rollDeg
        );
        this.atcMessage = `${this.arrival.iata} TOWER: Touchdown confirmed (${Math.abs(
          this.landingEval.touchdownFpm
        )} FPM · Grade ${this.landingEval.grade}). Apply brakes & exit left.`;
      }

      // L8 Apply Brakes
      if (this.stepDone.has('l7_touchdown') && input.onGround) {
        if (input.brakesOn || input.brakingInput || input.groundSpeedKts < 28) {
          this.brakesAppliedAfterTouchdown = true;
        }
        if (this.brakesAppliedAfterTouchdown && input.groundSpeedKts <= 36) {
          this.markDone('l8_brakes');
        }
      }

      // L9 Exit Runway onto West Apron Taxiways
      if (
        this.stepDone.has('l8_brakes') &&
        input.onGround &&
        (x <= -42 || x >= 42)
      ) {
        this.markDone('l9_exit');
        this.atcMessage = `${this.arrival.iata} GROUND: Runway vacated. Taxi to Gate ${this.assignedArrivalGateId} and set Parking Brake.`;
      }

      // L10 Taxi to Parking Gate
      const gateDistM = Math.hypot(
        x - this.assignedGateLocalX,
        z - (this.assignedGateLocalZ + this.arrivalOffsetZ)
      );
      if (
        this.stepDone.has('l9_exit') &&
        input.onGround &&
        gateDistM <= 28 &&
        input.groundSpeedKts <= 6
      ) {
        this.markDone('l10_gate');
        this.atcMessage = `${this.arrival.iata} RAMP: Welcome to Gate ${this.assignedArrivalGateId}. Chocks inserted — flight complete!`;
      }
    }

    // Update high-level phase & radio messages dynamically
    if (this.stepDone.has('l10_gate')) {
      this.opsPhase = 'ARRIVED';
    } else if (this.stepDone.has('l8_brakes')) {
      this.opsPhase = 'TAXI_IN';
    } else if (this.stepDone.has('l7_touchdown')) {
      this.opsPhase = 'LANDING_ROLL';
    } else if (this.stepDone.has('t8_liftoff')) {
      if (distToArrThresholdM <= 9500 || z <= this.arrivalOffsetZ + 11500) {
        this.opsPhase = 'APPROACH';
        if (!this.atcLandingCleared && this.stepDone.has('l1_navigate')) {
          this.atcMessage = `${this.arrival.iata} APPROACH: Entering final corridor — request ATC landing clearance.`;
        }
      } else {
        this.opsPhase = 'ENROUTE';
        if (this.atcTakeoffCleared) {
          this.atcMessage = `ENROUTE ${this.departure.iata} → ${this.arrival.iata}: Fly heading 360° toward ${this.arrival.city} (${(
            distToArrThresholdM / 1852
          ).toFixed(1)} NM to threshold).`;
        }
      }
    } else if (this.stepDone.has('t3_taxi')) {
      this.opsPhase = 'TAKEOFF';
    } else if (this.stepDone.has('t2_brakes')) {
      this.opsPhase = 'TAXI_OUT';
      if (!this.stepDone.has('t3_taxi')) {
        this.atcMessage = `${this.departure.iata} GROUND: Follow Taxiway Alpha South to Runway threshold marker.`;
      }
    } else {
      this.opsPhase = 'PREFLIGHT';
    }
  }

  private computeLandingEvaluation(
    x: number,
    z: number,
    touchdownFpm: number,
    headingDeg: number,
    rollDeg: number
  ): LandingEvaluation {
    const absCenterM = Math.abs(x);
    const idealZoneZ = this.arrivalOffsetZ + 1050;
    const zoneOffsetM = Math.round(z - idealZoneZ);
    const absZoneM = Math.abs(zoneOffsetM);
    const headingErrorDeg = Number(Math.min(headingDeg, 360 - headingDeg).toFixed(1));
    const absRollDeg = Math.abs(rollDeg);
    const absFpm = Math.abs(touchdownFpm);

    // 1. Accuracy score: Centerline + Touchdown Zone Aimpoint
    const centerlineScore = THREE.MathUtils.clamp(100 - absCenterM * 2.8, 12, 100);
    const zoneScore = THREE.MathUtils.clamp(100 - Math.max(0, absZoneM - 120) * 0.11, 20, 100);
    const accuracyScore = Math.round(centerlineScore * 0.62 + zoneScore * 0.38);

    // 2. Smoothness score: Touchdown vertical sink rate
    let smoothnessScore = 100;
    if (absFpm <= 140) {
      smoothnessScore = Math.round(100 - absFpm * 0.04);
    } else if (absFpm <= 320) {
      smoothnessScore = Math.round(94 - (absFpm - 140) * 0.11);
    } else if (absFpm <= 560) {
      smoothnessScore = Math.round(74 - (absFpm - 320) * 0.1);
    } else {
      smoothnessScore = Math.round(Math.max(18, 50 - (absFpm - 560) * 0.08));
    }

    // 3. Alignment score: Heading & Wing Level alignment with runway 000°
    const alignmentScore = Math.round(
      THREE.MathUtils.clamp(100 - headingErrorDeg * 4.5 - absRollDeg * 2.4, 15, 100)
    );

    const overallScore = Math.round(
      accuracyScore * 0.36 + smoothnessScore * 0.34 + alignmentScore * 0.30
    );
    const grade: 'S' | 'A' | 'B' | 'C' =
      overallScore >= 90 ? 'S' : overallScore >= 78 ? 'A' : overallScore >= 62 ? 'B' : 'C';

    return {
      accuracyScore,
      smoothnessScore,
      alignmentScore,
      overallScore,
      grade,
      touchdownFpm: Math.round(touchdownFpm),
      centerlineOffsetM: Number(absCenterM.toFixed(1)),
      headingErrorDeg,
      zoneOffsetM,
    };
  }

  public getGuidanceTarget(position: THREE.Vector3): GuidanceTarget {
    if (this.opsPhase === 'TAXI_OUT' && !this.stepDone.has('t3_taxi')) {
      // Guide down Taxiway Alpha (x = -95) toward South Connector (z = 1150) then onto Runway (0, 1150)
      if (position.x < -75 && position.z < 1050) {
        return {
          visible: true,
          x: -95,
          z: 1150,
          label: 'TAXIWAY ALPHA SOUTH',
          colorHex: 0xf59e0b,
        };
      }
      return {
        visible: true,
        x: -36,
        z: 1150,
        label: 'RUNWAY HOLD SHORT',
        colorHex: 0xf59e0b,
      };
    }

    if (
      (this.opsPhase === 'TAKEOFF' || this.opsPhase === 'TAXI_OUT') &&
      !this.stepDone.has('t5_align')
    ) {
      return {
        visible: true,
        x: 0,
        z: 1150,
        label: 'LINE UP RWY CENTERLINE',
        colorHex: 0x38bdf8,
      };
    }

    if (this.opsPhase === 'TAXI_IN') {
      if (!this.stepDone.has('l9_exit')) {
        // Choose nearest exit taxiway west (-X): z = -440 or -1180 relative to arrivalOffsetZ
        const localZ = position.z - this.arrivalOffsetZ;
        const exitLocalZ = localZ > -760 ? -440 : -1180;
        return {
          visible: true,
          x: -95,
          z: this.arrivalOffsetZ + exitLocalZ,
          label: 'EXIT LEFT TO TAXIWAY',
          colorHex: 0xf59e0b,
        };
      }
      return {
        visible: true,
        x: this.assignedGateLocalX,
        z: this.assignedGateLocalZ + this.arrivalOffsetZ,
        label: `PARK GATE ${this.assignedArrivalGateId}`,
        colorHex: 0x10b981,
      };
    }

    if (this.opsPhase === 'LANDING_ROLL') {
      return {
        visible: true,
        x: 0,
        z: this.arrivalOffsetZ - 440,
        label: 'BRAKE FOR MIDFIELD EXIT',
        colorHex: 0x38bdf8,
      };
    }

    return {
      visible: false,
      x: 0,
      z: 0,
      label: '',
      colorHex: 0x38bdf8,
    };
  }

  public getState(input: OpsTelemetryInput): FlightOpsState {
    const { x, y, z } = input.position;
    const arrThresholdZ = this.arrivalOffsetZ + 1400;
    const distToArrThresholdM = Math.hypot(x, z - arrThresholdZ);
    const distToArrThresholdNm = Number((distToArrThresholdM / 1852).toFixed(1));

    // Localizer (+ right of centerline, - left of centerline)
    const localizerDeviationM = Number(x.toFixed(1));
    // 3° ILS Glideslope height along Z toward aimpoint (arrThresholdZ - 300)
    const idealAimZ = arrThresholdZ - 300;
    const distFromAimZ = Math.max(0, z - idealAimZ);
    const idealSlopeHeightM = distFromAimZ * Math.tan(THREE.MathUtils.degToRad(3.1));
    const glideslopeDeviationFt = Math.round((y - idealSlopeHeightM) * 3.28084);

    const takeoffDefs: Array<Omit<OpsStepItem, 'done' | 'active'>> = [
      { id: 't1_engines', phaseGroup: 'TAKEOFF', label: 'Start engines', hint: 'Press ENG START (or M)' },
      { id: 't2_brakes', phaseGroup: 'TAKEOFF', label: 'Release parking brakes', hint: 'Tap PARK OFF (or B)' },
      { id: 't3_taxi', phaseGroup: 'TAKEOFF', label: 'Taxi to runway', hint: 'Steer South on Taxiway Alpha' },
      { id: 't4_atc', phaseGroup: 'TAKEOFF', label: 'Request ATC clearance', hint: 'Tap ATC TAKEOFF CLEARANCE' },
      { id: 't5_align', phaseGroup: 'TAKEOFF', label: 'Align airplane with runway', hint: 'Center on 360° heading' },
      { id: 't6_throttle', phaseGroup: 'TAKEOFF', label: 'Increase throttle', hint: 'Advance THR above 65%' },
      { id: 't7_accelerate', phaseGroup: 'TAKEOFF', label: 'Accelerate', hint: 'Reach rotation airspeed' },
      { id: 't8_liftoff', phaseGroup: 'TAKEOFF', label: 'Rotate and lift off', hint: 'Pull stick UP to climb' },
    ];

    const landingDefs: Array<Omit<OpsStepItem, 'done' | 'active'>> = [
      { id: 'l1_navigate', phaseGroup: 'LANDING', label: 'Navigate toward destination', hint: 'Fly North 360° toward destination' },
      { id: 'l2_atc', phaseGroup: 'LANDING', label: 'Request landing clearance', hint: 'Tap ATC LANDING CLEARANCE' },
      { id: 'l3_align', phaseGroup: 'LANDING', label: 'Align with runway', hint: 'Center ILS localizer & 360° HDG' },
      { id: 'l4_speed', phaseGroup: 'LANDING', label: 'Reduce speed', hint: 'Throttle back & use Air Brakes' },
      { id: 'l5_gear', phaseGroup: 'LANDING', label: 'Extend landing gear', hint: 'Tap GEAR DN (or G)' },
      { id: 'l6_flaps', phaseGroup: 'LANDING', label: 'Adjust flaps', hint: 'Set FLAPS 20° / 30° (or F)' },
      { id: 'l7_touchdown', phaseGroup: 'LANDING', label: 'Perform smooth touchdown', hint: 'Flare gently over aimpoint' },
      { id: 'l8_brakes', phaseGroup: 'LANDING', label: 'Apply brakes', hint: 'Tap PARK / hold B under 35 kts' },
      { id: 'l9_exit', phaseGroup: 'LANDING', label: 'Exit runway', hint: 'Turn left off runway strip' },
      { id: 'l10_gate', phaseGroup: 'LANDING', label: `Taxi to gate ${this.assignedArrivalGateId}`, hint: 'Park at green beacon & set PARK' },
    ];

    let foundFirstActiveTakeoff = false;
    const takeoffSteps: OpsStepItem[] = takeoffDefs.map((def) => {
      const done = this.stepDone.has(def.id);
      const active = !done && !foundFirstActiveTakeoff;
      if (active) foundFirstActiveTakeoff = true;
      return { ...def, done, active };
    });

    const takeoffFinished = this.stepDone.has('t8_liftoff');
    let foundFirstActiveLanding = false;
    const landingSteps: OpsStepItem[] = landingDefs.map((def) => {
      const done = this.stepDone.has(def.id);
      const active = takeoffFinished && !done && !foundFirstActiveLanding;
      if (active) foundFirstActiveLanding = true;
      return { ...def, done, active };
    });

    return {
      opsPhase: this.opsPhase,
      atcTakeoffCleared: this.atcTakeoffCleared,
      atcLandingCleared: this.atcLandingCleared,
      atcMessage: this.atcMessage,
      canRequestTakeoff: !takeoffFinished && !this.atcTakeoffCleared,
      canRequestLanding: takeoffFinished && !this.atcLandingCleared && !this.stepDone.has('l7_touchdown'),
      canVectorFinal: false,
      localizerDeviationM,
      glideslopeDeviationFt,
      distToArrivalThresholdNm: distToArrThresholdNm,
      distToArrivalThresholdM: Math.round(distToArrThresholdM),
      arrivalRunwayId: this.arrival?.runways[0]?.id ?? '36/18',
      assignedArrivalGateId: this.assignedArrivalGateId,
      takeoffSteps,
      landingSteps,
      landingEval: this.landingEval,
    };
  }
}
