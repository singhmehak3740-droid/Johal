import * as THREE from 'three';
import {
  AircraftSpec,
  BiomeProfileId,
  FlightLaunchConfig,
  FlightPhase,
  FlightTelemetry,
  GateSpec,
  MissionEmergencyType,
  WeatherPreset,
} from '../types/simulator';
import { describeWorldZone, sampleTerrain } from './world/TerrainBiomes';

export interface ControlInputs {
  pitch: number; // -1 (nose down) to +1 (nose up)
  roll: number; // -1 (bank left) to +1 (bank right)
  yaw: number; // -1 (left) to +1 (right)
  throttleDelta: number; // -1 to +1 continuous rate
  brakes: boolean;
}

const FLAPS_ANGLES = [0, 10, 20, 30];
const MPS_TO_KTS = 1.94384;
const KTS_TO_MPS = 1 / MPS_TO_KTS;
const M_TO_FT = 3.28084;
const MPS_TO_FPM = 196.8504;
const GRAVITY = 9.80665;
const SEA_LEVEL_DENSITY = 1.225;
const FUEL_KG_PER_LITER = 0.8;

// Pre-allocated scratch math objects (zero GC in 60fps loop)
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _windVec = new THREE.Vector3();
const _airVel = new THREE.Vector3();
const _airDir = new THREE.Vector3();
const _liftDir = new THREE.Vector3();

export class FlightPhysicsEngine {
  public position = new THREE.Vector3();
  public velocity = new THREE.Vector3();
  public attitude = new THREE.Quaternion();

  public headingRad = 0;
  public pitchRad = 0;
  public rollRad = 0;

  // 6-DOF body angular velocities (rad/s) for inertia & aerodynamic damping
  public pitchRateRad = 0;
  public rollRateRad = 0;
  public yawRateRad = 0;

  public throttle = 0; // 0..1 target lever
  public actualThrustRatio = 0; // 0..1 spooled turbine N1 / prop RPM
  public flapsIndex = 0; // 0..3
  public flapsProgress = 0; // 0..1 smooth animation
  public rudderDeflectionRad = 0; // -0.45..+0.45 smoothed rudder
  public gearDown = true;
  public gearProgress = 1; // 0..1 animation
  public brakesOn = false;
  public airBrakesOn = false;
  public airBrakesProgress = 0; // 0..1 wing spoiler animation
  public enginesRunning = true;
  public autopilotHold = false;
  public onGround = true;

  public fuelRatio = 0.94;
  public totalMassKg = 68000;
  public flightTimeSec = 0;
  public lastTouchdownFpm = 0;
  public landingRecorded = false;
  public groundHeightM = 0;

  // Live aerodynamic state exposed to telemetry
  public aoaRad = 0;
  public iasKts = 0;
  public ambientWindSpeedMps = 0;
  public ambientCrosswindMps = 0;
  public stallSeverity = 0; // 0..1
  public gForceLoad = 1.0;

  private aircraft: AircraftSpec;
  private biome: BiomeProfileId = 'amritsar';
  private activeGates: GateSpec[] = [
    { id: 'A4', x: -168, z: -34, headingDeg: 270, jetwaySide: 'port' },
  ];
  private activeGateId = 'A4';
  private weather: WeatherPreset = 'sunny';
  private emergencyType: MissionEmergencyType | null = null;
  private runwayHeadingRad = 0;
  private arrivalOffsetZ = -18000;
  private gatesOffsetZ = 0;
  private destOffset = new THREE.Vector3(0, 0, -16600);
  private depLat = 31.7096;
  private depLon = 74.7973;
  private arrLat = 28.5562;
  private arrLon = 77.1;
  private realRouteDistNm = 225;
  private simClock = 0;
  private wingDropBias = 1;

  constructor(aircraft: AircraftSpec) {
    this.aircraft = aircraft;
    this.resetParkedAtGate(aircraft);
  }

  public setAircraft(aircraft: AircraftSpec): void {
    this.aircraft = aircraft;
    this.recomputeMass();
  }

  public setBiome(biome: BiomeProfileId): void {
    this.biome = biome;
  }

  public setAirportGates(gates: GateSpec[], selectedGateId?: string, offsetZ = 0): void {
    this.gatesOffsetZ = offsetZ;
    if (gates.length > 0) {
      this.activeGates = gates;
      const found =
        (selectedGateId && gates.find((g) => g.id === selectedGateId)) ||
        gates.find((g) => g.id === 'A4') ||
        gates[0];
      this.activeGateId = found.id;
    }
  }

  public setWeather(weather: WeatherPreset): void {
    this.weather = weather;
  }

  public setEmergencyType(emergencyType: MissionEmergencyType | null): void {
    this.emergencyType = emergencyType;
  }

  public getArrivalOffsetZ(): number {
    return this.arrivalOffsetZ;
  }

  public setRouteEndpoints(
    depLat: number,
    depLon: number,
    arrLat: number,
    arrLon: number,
    realRouteNm: number
  ): void {
    this.depLat = depLat;
    this.depLon = depLon;
    this.arrLat = arrLat;
    this.arrLon = arrLon;
    this.realRouteDistNm = Math.max(0, realRouteNm);
  }

  private recomputeMass(): void {
    const fullFuelKg = this.aircraft.fuelCapacityLiters * FUEL_KG_PER_LITER;
    const referenceLoadFuelKg = fullFuelKg * 0.6;
    const emptyStructKg = Math.max(this.aircraft.massKg * 0.52, this.aircraft.massKg - referenceLoadFuelKg);
    this.totalMassKg = emptyStructKg + fullFuelKg * this.fuelRatio;
  }

  private resolveSelectedGate(gateId?: string): GateSpec {
    const id = gateId ?? this.activeGateId;
    return (
      this.activeGates.find((g) => g.id === id) ??
      this.activeGates.find((g) => g.id === 'A4') ??
      this.activeGates[0] ?? {
        id: 'A4',
        x: -168,
        z: -34,
        headingDeg: 270,
        jetwaySide: 'port',
      }
    );
  }

  public resetParkedAtGate(aircraft: AircraftSpec, gateId?: string): void {
    this.aircraft = aircraft;
    const gate = this.resolveSelectedGate(gateId);
    this.activeGateId = gate.id;
    this.groundHeightM = 0;

    this.position.set(gate.x, 0, gate.z);
    this.velocity.set(0, 0, 0);
    this.headingRad = THREE.MathUtils.degToRad(gate.headingDeg);
    this.pitchRad = 0;
    this.rollRad = 0;
    this.pitchRateRad = 0;
    this.rollRateRad = 0;
    this.yawRateRad = 0;
    this.syncQuaternion();

    this.throttle = 0.04;
    this.actualThrustRatio = 0.04;
    this.flapsIndex = 0;
    this.flapsProgress = 0;
    this.rudderDeflectionRad = 0;
    this.gearDown = true;
    this.gearProgress = 1;
    this.brakesOn = true;
    this.airBrakesOn = false;
    this.airBrakesProgress = 0;
    this.enginesRunning = true;
    this.autopilotHold = false;
    this.onGround = true;
    this.fuelRatio = 0.94;
    this.flightTimeSec = 0;
    this.landingRecorded = false;
    this.aoaRad = 0;
    this.iasKts = 0;
    this.stallSeverity = 0;
    this.gForceLoad = 1.0;
    this.recomputeMass();
  }

  public configureLaunch(
    aircraft: AircraftSpec,
    config: FlightLaunchConfig,
    runwayHeadingDeg: number,
    _routeDistanceNm: number,
    arrivalOffsetZ = -18000
  ): void {
    this.aircraft = aircraft;
    this.weather = config.weather;
    this.runwayHeadingRad = THREE.MathUtils.degToRad(runwayHeadingDeg);
    this.arrivalOffsetZ = arrivalOffsetZ;
    this.flightTimeSec = 0;
    this.landingRecorded = false;
    this.autopilotHold = false;
    this.fuelRatio = 0.94;
    this.groundHeightM = 0;
    this.pitchRateRad = 0;
    this.rollRateRad = 0;
    this.yawRateRad = 0;
    this.aoaRad = 0;
    this.stallSeverity = 0;
    this.gForceLoad = 1.0;
    this.recomputeMass();

    // Arrival runway threshold sits at (0, 0, arrivalOffsetZ + 1400)
    this.destOffset.set(0, 0, this.arrivalOffsetZ + 1400);

    if (config.startMode === 'gate') {
      const gate = this.resolveSelectedGate(config.gateId);
      this.activeGateId = gate.id;
      this.gatesOffsetZ = 0;
      const pushX = gate.headingDeg === 90 ? gate.x - 18 : gate.x + 18;
      this.position.set(pushX, 0, gate.z);
      this.velocity.set(0, 0, 0);
      this.headingRad = THREE.MathUtils.degToRad(180);
      this.pitchRad = 0;
      this.rollRad = 0;
      this.throttle = 0;
      this.actualThrustRatio = 0;
      this.flapsIndex = 0;
      this.flapsProgress = 0;
      this.rudderDeflectionRad = 0;
      this.gearDown = true;
      this.gearProgress = 1;
      this.brakesOn = true;
      this.enginesRunning = false;
      this.onGround = true;
      this.iasKts = 0;
    } else if (config.startMode === 'runway') {
      this.gatesOffsetZ = 0;
      this.position.set(0, 0, 1150);
      this.velocity.set(0, 0, 0);
      this.headingRad = 0;
      this.pitchRad = 0;
      this.rollRad = 0;
      this.throttle = 0.08;
      this.actualThrustRatio = 0.08;
      this.flapsIndex = 1;
      this.flapsProgress = 1 / 3;
      this.rudderDeflectionRad = 0;
      this.gearDown = true;
      this.gearProgress = 1;
      this.brakesOn = false;
      this.enginesRunning = true;
      this.onGround = true;
      this.iasKts = 0;
    } else {
      const isEmergency = this.emergencyType === 'engine-failure';
      const approachSpeedKts = aircraft.stallSpeedKts + (isEmergency ? 44 : 36);
      const approachSpeedMps = approachSpeedKts * KTS_TO_MPS;
      // 3-degree final glideslope south of Arrival Runway Threshold (higher altitude on emergency glide)
      const thresholdZ = this.arrivalOffsetZ + 1400;
      this.position.set(isEmergency ? -35 : 0, isEmergency ? 385 : 295, thresholdZ + 3800);
      this.headingRad = 0;
      this.pitchRad = THREE.MathUtils.degToRad(-1.5);
      this.rollRad = 0;
      this.velocity.set(0, -approachSpeedMps * 0.052, -approachSpeedMps);
      this.throttle = isEmergency ? 0.48 : 0.44;
      this.actualThrustRatio = isEmergency ? 0.48 : 0.44;
      this.flapsIndex = 1;
      this.flapsProgress = 1 / 3;
      this.rudderDeflectionRad = 0;
      this.gearDown = false;
      this.gearProgress = 0;
      this.brakesOn = false;
      this.enginesRunning = true;
      this.onGround = false;
      this.iasKts = approachSpeedKts;
    }

    this.airBrakesOn = false;
    this.airBrakesProgress = 0;
    this.syncQuaternion();
  }

  public vectorToFinal(): void {
    const approachSpeedKts = this.aircraft.stallSpeedKts + 36;
    const approachSpeedMps = approachSpeedKts * KTS_TO_MPS;
    const thresholdZ = this.arrivalOffsetZ + 1400;
    this.position.set(0, 295, thresholdZ + 3800);
    this.headingRad = 0;
    this.pitchRad = THREE.MathUtils.degToRad(-1.5);
    this.rollRad = 0;
    this.pitchRateRad = 0;
    this.rollRateRad = 0;
    this.yawRateRad = 0;
    this.velocity.set(0, -approachSpeedMps * 0.052, -approachSpeedMps);
    this.throttle = 0.44;
    this.actualThrustRatio = 0.44;
    this.enginesRunning = true;
    this.brakesOn = false;
    this.onGround = false;
    this.autopilotHold = false;
    this.iasKts = approachSpeedKts;
    this.syncQuaternion();
  }

  public setThrottle(value: number): void {
    this.throttle = THREE.MathUtils.clamp(value, 0, 1);
  }

  public cycleFlaps(): number {
    this.flapsIndex = (this.flapsIndex + 1) % FLAPS_ANGLES.length;
    return FLAPS_ANGLES[this.flapsIndex];
  }

  public toggleGear(): boolean {
    if (this.onGround && this.gearDown) return this.gearDown;
    this.gearDown = !this.gearDown;
    return this.gearDown;
  }

  public toggleBrakes(): boolean {
    this.brakesOn = !this.brakesOn;
    return this.brakesOn;
  }

  public toggleAirBrakes(): boolean {
    this.airBrakesOn = !this.airBrakesOn;
    return this.airBrakesOn;
  }

  public toggleEngines(): boolean {
    if (!this.enginesRunning && this.fuelRatio <= 0.005) {
      return false; // Fuel exhausted
    }
    this.enginesRunning = !this.enginesRunning;
    if (!this.enginesRunning) {
      this.throttle = 0;
    } else if (this.throttle < 0.04) {
      this.throttle = 0.04;
    }
    return this.enginesRunning;
  }

  public toggleAutopilot(): boolean {
    this.autopilotHold = !this.autopilotHold;
    return this.autopilotHold;
  }

  private syncQuaternion(): void {
    _euler.set(this.pitchRad, -this.headingRad, -this.rollRad, 'YXZ');
    this.attitude.setFromEuler(_euler);
  }

  private sampleAtmosphereWind(altitudeM: number): {
    windVec: THREE.Vector3;
    turbPitch: number;
    turbRoll: number;
    turbYaw: number;
    turbVertAccel: number;
  } {
    // Wind profile by weather preset (kts -> m/s) + smooth altitude gradient
    const baseKts =
      this.weather === 'strong-winds'
        ? 38
        : this.weather === 'thunderstorm'
          ? 34
          : this.weather === 'lightning'
            ? 30
            : this.weather === 'heavy-rain'
              ? 24
              : this.weather === 'snow'
                ? 18
                : this.weather === 'rain'
                  ? 16
                  : this.weather === 'cloudy'
                    ? 10
                    : this.weather === 'fog'
                      ? 6
                      : 5;
    const altScale = 0.65 + THREE.MathUtils.clamp(altitudeM / 1800, 0, 1) * 0.65;
    const gustIntensity =
      this.weather === 'thunderstorm' || this.weather === 'strong-winds'
        ? 0.28
        : this.weather === 'heavy-rain' || this.weather === 'lightning'
          ? 0.22
          : 0.14;
    const gustPulse =
      1 +
      Math.sin(this.simClock * 0.43) * gustIntensity +
      Math.sin(this.simClock * 1.17) * (gustIntensity * 0.55);

    const windSpeedMps = baseKts * KTS_TO_MPS * altScale * gustPulse;
    // Crosswind angle relative to runway north (-Z): strong-winds/storms hit laterally across runway
    const windDirRad =
      this.weather === 'strong-winds'
        ? THREE.MathUtils.degToRad(92 + Math.sin(this.simClock * 0.26) * 16)
        : this.weather === 'thunderstorm' || this.weather === 'lightning'
          ? THREE.MathUtils.degToRad(74 + Math.sin(this.simClock * 0.39) * 32)
          : this.weather === 'heavy-rain' || this.weather === 'snow'
            ? THREE.MathUtils.degToRad(66 + Math.sin(this.simClock * 0.24) * 20)
            : THREE.MathUtils.degToRad(58 + Math.sin(this.simClock * 0.14) * 14);

    _windVec.set(
      Math.sin(windDirRad) * windSpeedMps,
      0,
      -Math.cos(windDirRad) * windSpeedMps
    );

    const turbBase =
      this.weather === 'thunderstorm'
        ? 1.15
        : this.weather === 'lightning'
          ? 1.02
          : this.weather === 'strong-winds'
            ? 0.9
            : this.weather === 'heavy-rain'
              ? 0.78
              : this.weather === 'snow'
                ? 0.48
                : this.weather === 'rain'
                  ? 0.42
                  : this.weather === 'cloudy'
                    ? 0.18
                    : this.weather === 'fog'
                      ? 0.12
                      : 0.05;
    const lowAltShear = altitudeM < 350 ? 1.25 : 0.85;
    const turbAmp = turbBase * lowAltShear * (this.onGround ? 0.16 : 1.0);

    const t1 = Math.sin(this.simClock * 2.7) * Math.cos(this.simClock * 1.9);
    const t2 = Math.sin(this.simClock * 3.9 + 1.4) * Math.cos(this.simClock * 2.3);
    const t3 = Math.cos(this.simClock * 3.1 + 0.7);

    // Turbulence scales inversely with wing loading / aircraft mass (light Cessna feels gusts more!)
    const massBuffer = THREE.MathUtils.clamp(Math.sqrt(35000 / Math.max(1000, this.totalMassKg)), 0.45, 2.2);
    const downdraftOffset =
      this.weather === 'thunderstorm' || this.weather === 'heavy-rain'
        ? -0.85 * turbAmp
        : 0;

    return {
      windVec: _windVec,
      turbPitch: t1 * 0.16 * turbAmp * massBuffer,
      turbRoll: t2 * 0.28 * turbAmp * massBuffer,
      turbYaw: t3 * 0.11 * turbAmp * massBuffer,
      turbVertAccel: (t2 * 2.4 * turbAmp + downdraftOffset) * massBuffer,
    };
  }

  private computeEngineThrustN(airDensity: number, speedMps: number): number {
    if (!this.enginesRunning || this.fuelRatio <= 0.002) {
      return 0;
    }
    const emergencyCap = this.emergencyType === 'engine-failure' ? 0.48 : 1.0;

    const densityRatio = airDensity / SEA_LEVEL_DENSITY;
    const maxSpeedMps = Math.max(50, this.aircraft.maxSpeedKts * KTS_TO_MPS);
    const speedRatio = THREE.MathUtils.clamp(speedMps / maxSpeedMps, 0, 1.3);

    if (this.aircraft.propulsion === 'piston-prop') {
      // Piston propeller: calibrated static thrust (~0.32 T/W on Cessna 172) dropping with airspeed (P/V lapse)
      const calibratedStatic = this.aircraft.maxThrustN * 0.36;
      const propSpeedLapse = 1 / (1 + 0.82 * speedRatio);
      return (
        this.actualThrustRatio *
        emergencyCap *
        calibratedStatic *
        propSpeedLapse *
        Math.pow(densityRatio, 0.75)
      );
    }

    if (this.aircraft.propulsion === 'turboprop') {
      // Turboprop: strong low-speed torque, drops gently toward Vmo
      const propLapse = 1 / (1 + 0.46 * speedRatio);
      return (
        this.actualThrustRatio *
        emergencyCap *
        this.aircraft.maxThrustN *
        propLapse *
        Math.pow(densityRatio, 0.65)
      );
    }

    // High-bypass turbofans: flat-rated takeoff thrust + ram drag lapse with speed + altitude density lapse
    const turbofanSpeedLapse = 1 - 0.32 * speedRatio;
    return (
      this.actualThrustRatio *
      emergencyCap *
      this.aircraft.maxThrustN *
      Math.max(0.45, turbofanSpeedLapse) *
      Math.pow(densityRatio, 0.68)
    );
  }

  public step(dt: number, inputs: ControlInputs, activeFlight: boolean): void {
    this.simClock += dt;

    // Smooth actuator movements (landing gear, trailing flaps, upper-wing air brake spoilers, rudder)
    const gearTarget = this.gearDown ? 1 : 0;
    this.gearProgress = THREE.MathUtils.damp(this.gearProgress, gearTarget, 4.2, dt);
    this.flapsProgress = THREE.MathUtils.damp(this.flapsProgress, this.flapsIndex / 3, 4.8, dt);
    this.airBrakesProgress = THREE.MathUtils.damp(
      this.airBrakesProgress,
      this.airBrakesOn ? 1 : 0,
      6.0,
      dt
    );

    const rudderTarget = inputs.yaw * 0.42;
    this.rudderDeflectionRad = THREE.MathUtils.damp(this.rudderDeflectionRad, rudderTarget, 8, dt);

    if (!activeFlight) {
      this.actualThrustRatio = THREE.MathUtils.damp(
        this.actualThrustRatio,
        this.enginesRunning ? 0.06 : 0,
        2.0,
        dt
      );
      return;
    }

    this.flightTimeSec += dt;

    // Fuel starvation auto-cutoff
    if (this.fuelRatio <= 0.002 && this.enginesRunning) {
      this.enginesRunning = false;
      this.throttle = 0;
    }

    // Throttle adjustments & spool inertia (heavier high-bypass engines spool slightly slower than light props)
    if (this.enginesRunning && Math.abs(inputs.throttleDelta) > 0.001) {
      this.throttle = THREE.MathUtils.clamp(
        this.throttle + inputs.throttleDelta * 0.45 * dt,
        0,
        1
      );
    }
    const targetThrust = this.enginesRunning ? this.throttle : 0;
    const spoolLambda =
      this.aircraft.propulsion === 'piston-prop'
        ? 3.8
        : this.aircraft.propulsion === 'turboprop'
          ? 2.6
          : 1.75;
    this.actualThrustRatio = THREE.MathUtils.damp(
      this.actualThrustRatio,
      targetThrust,
      this.enginesRunning ? spoolLambda : 2.5,
      dt
    );

    // Fuel consumption & dynamic aircraft mass loss
    const fullFuelKg = Math.max(80, this.aircraft.fuelCapacityLiters * FUEL_KG_PER_LITER);
    const fuelBurnKgSec = this.enginesRunning
      ? this.aircraft.fuelBurnKgPerSec * (0.12 + this.actualThrustRatio * 0.88) * 3.0
      : 0;
    const fuelRemainingKg = Math.max(0, fullFuelKg * this.fuelRatio - fuelBurnKgSec * dt);
    this.fuelRatio = fuelRemainingKg / fullFuelKg;
    this.recomputeMass();

    // Update body orientation axes
    this.syncQuaternion();
    _forward.set(0, 0, -1).applyQuaternion(this.attitude).normalize();
    _right.set(1, 0, 0).applyQuaternion(this.attitude).normalize();
    _up.set(0, 1, 0).applyQuaternion(this.attitude).normalize();

    // Atmospheric conditions & 3D relative wind velocity (wind resistance + crosswind + turbulence)
    const altitudeM = Math.max(0, this.position.y);
    const airDensity = SEA_LEVEL_DENSITY * Math.exp(-altitudeM / 8500);
    const atm = this.sampleAtmosphereWind(altitudeM);

    // Relative velocity of aircraft through the moving air mass: V_air = V_ground - V_wind
    _airVel.copy(this.velocity).sub(atm.windVec);
    const tasMps = _airVel.length();
    const tasKts = tasMps * MPS_TO_KTS;

    const vFwd = _airVel.dot(_forward);
    const vRight = _airVel.dot(_right);
    const vUp = _airVel.dot(_up);

    // Ambient crosswind telemetry component relative to aircraft right wing
    this.ambientWindSpeedMps = atm.windVec.length();
    this.ambientCrosswindMps = atm.windVec.dot(_right);

    // True indicated pitot airspeed (forward chord airflow scaled by air density sqrt)
    const densitySqrt = Math.sqrt(airDensity / SEA_LEVEL_DENSITY);
    const chordSpeedMps = Math.hypot(Math.max(0, vFwd), vUp);
    this.iasKts = Math.max(0, vFwd) * densitySqrt * MPS_TO_KTS;

    // Angle of Attack (alpha) & Sideslip (beta) from true relative airflow
    const minRefSpeed = 4.0;
    this.aoaRad = tasMps > 2.5 ? Math.atan2(-vUp, Math.max(minRefSpeed, vFwd)) : 0;
    const betaRad = tasMps > 2.5 ? Math.atan2(vRight, Math.max(minRefSpeed, Math.abs(vFwd))) : 0;

    // Calibrated Aerodynamic Lift Coefficient (calibrated per aircraft stallSpeed & wingArea)
    const flapFrac = this.flapsProgress;
    // Required CL at aircraft nominal stallSpeedKts
    const vStallRefMps = Math.max(20, this.aircraft.stallSpeedKts * KTS_TO_MPS);
    const qStallClean = 0.5 * SEA_LEVEL_DENSITY * vStallRefMps * vStallRefMps;
    const nominalWeight = this.aircraft.massKg * GRAVITY;
    const targetClMaxClean = THREE.MathUtils.clamp(
      nominalWeight / Math.max(100, qStallClean * this.aircraft.wingAreaM2),
      1.35,
      2.35
    );

    const clSlope = 4.9;
    const clZero = 0.22 + flapFrac * 0.56;
    const stallAoaRad = THREE.MathUtils.clamp(
      (targetClMaxClean - 0.22) / clSlope - flapFrac * THREE.MathUtils.degToRad(1.6),
      THREE.MathUtils.degToRad(13.0),
      THREE.MathUtils.degToRad(18.5)
    );

    // Stall onset & post-stall lift collapse
    const absAoa = Math.abs(this.aoaRad);
    let clRaw: number;
    if (absAoa <= stallAoaRad) {
      clRaw = clZero + this.aoaRad * clSlope;
      this.stallSeverity = THREE.MathUtils.clamp(
        (absAoa - stallAoaRad * 0.88) / THREE.MathUtils.degToRad(3.2),
        0,
        0.35
      );
    } else {
      const overshoot = absAoa - stallAoaRad;
      const clPeak = clZero + Math.sign(this.aoaRad) * stallAoaRad * clSlope;
      clRaw = clPeak * Math.exp(-overshoot * 3.6) + Math.sin(2 * this.aoaRad) * 0.52;
      this.stallSeverity = THREE.MathUtils.clamp(
        0.35 + overshoot / THREE.MathUtils.degToRad(7.5),
        0.35,
        1.0
      );
    }

    // Low-speed airborne buffet even if AoA has not yet exceeded critical peak
    const effectiveStallKts = this.aircraft.stallSpeedKts * (1 - flapFrac * 0.22);
    if (!this.onGround && this.iasKts < effectiveStallKts * 0.98 && this.iasKts > 8) {
      const speedDeficit = (effectiveStallKts - this.iasKts) / Math.max(12, effectiveStallKts * 0.3);
      this.stallSeverity = Math.max(this.stallSeverity, THREE.MathUtils.clamp(speedDeficit, 0, 1));
    }
    if (this.onGround || tasKts < 12) {
      this.stallSeverity = 0;
    }

    // Alternate wing-drop roll asymmetry direction slowly on prolonged stalls
    if (this.stallSeverity > 0.45 && Math.sin(this.simClock * 0.6) > 0.92) {
      this.wingDropBias = -this.wingDropBias;
    }

    // Ground Effect (compresses wingtip vortices within 1.2 * wingspan of terrain/runway)
    const aglM = Math.max(0, this.position.y - this.groundHeightM);
    const groundSpanRatio = THREE.MathUtils.clamp(aglM / Math.max(8, this.aircraft.wingspanM * 1.1), 0, 1);
    const groundEffectLift = 1 + (1 - groundSpanRatio) * 0.16;
    const groundEffectInducedDrag = 0.72 + groundSpanRatio * 0.28;

    // Aerodynamic Pressures & Forces
    const qWing = 0.5 * airDensity * chordSpeedMps * chordSpeedMps;
    const qTotal = 0.5 * airDensity * tasMps * tasMps;
    const liftDump = 1 - this.airBrakesProgress * 0.22;
    const liftN = qWing * this.aircraft.wingAreaM2 * Math.max(-0.6, clRaw) * groundEffectLift * liftDump;

    // Aerodynamic Drag Components
    const baseCd0 =
      this.aircraft.airframeType === 'cessna' || this.aircraft.airframeType === 'cargo'
        ? 0.028
        : this.aircraft.airframeType === 'private-jet'
          ? 0.02
          : 0.023;
    const inducedCd = clRaw * clRaw * 0.041 * groundEffectInducedDrag;
    const flapDrag = flapFrac * 0.048;
    const gearDrag = this.gearProgress * 0.028;
    const airBrakeDrag = this.airBrakesProgress * 0.115;
    const stallDrag = this.stallSeverity * 0.26;
    const sideAreaDrag = Math.sin(betaRad) * Math.sin(betaRad) * 0.22;

    const maxEnvelopeRatio = tasKts / Math.max(120, this.aircraft.maxSpeedKts);
    const waveDrag =
      maxEnvelopeRatio > 0.85 ? Math.pow(maxEnvelopeRatio - 0.85, 2) * 0.55 : 0;
    const precipDrag =
      this.weather === 'heavy-rain' || this.weather === 'thunderstorm'
        ? 0.011
        : this.weather === 'snow' || this.weather === 'rain' || this.weather === 'lightning'
          ? 0.006
          : 0;

    const cdTotal =
      baseCd0 +
      inducedCd +
      flapDrag +
      gearDrag +
      airBrakeDrag +
      stallDrag +
      sideAreaDrag +
      waveDrag +
      precipDrag;
    const dragN = qTotal * this.aircraft.wingAreaM2 * cdTotal;

    // Engine Thrust & Gravity
    const thrustN = this.computeEngineThrustN(airDensity, tasMps);
    const weightN = this.totalMassKg * GRAVITY;

    // Net Force Vector Summation (World Space: Thrust + Lift + Drag + Side Slip Force + Gravity + Turbulence)
    let fx = _forward.x * thrustN;
    let fy = _forward.y * thrustN - weightN;
    let fz = _forward.z * thrustN;

    if (tasMps > 0.25) {
      _airDir.copy(_airVel).divideScalar(tasMps);

      // Drag opposes relative airflow (-_airDir) -> applies headwind/tailwind/crosswind resistance
      fx -= _airDir.x * dragN;
      fy -= _airDir.y * dragN;
      fz -= _airDir.z * dragN;

      // Lift acts perpendicular to relative airflow inside aircraft pitch/bank plane -> turns aircraft cleanly!
      const upDotAir = _up.dot(_airDir);
      _liftDir.copy(_up).addScaledVector(_airDir, -upDotAir);
      if (_liftDir.lengthSq() > 1e-5) {
        _liftDir.normalize();
        fx += _liftDir.x * liftN;
        fy += _liftDir.y * liftN;
        fz += _liftDir.z * liftN;
      }

      // Fuselage sideslip lateral restoring force + rudder side force
      const sideForceN =
        qTotal * this.aircraft.wingAreaM2 * (-0.38 * Math.sin(betaRad) + inputs.yaw * 0.06);
      fx += _right.x * sideForceN;
      fy += _right.y * sideForceN;
      fz += _right.z * sideForceN;
    }

    // Update G-Force meter (normal wing load factor n = L / W)
    this.gForceLoad = THREE.MathUtils.damp(
      this.gForceLoad,
      this.onGround ? 1.0 : THREE.MathUtils.clamp(liftN / Math.max(1, weightN), -1.5, 4.5),
      8,
      dt
    );

    // Apply Linear Accelerations (a = F / m)
    let ax = fx / this.totalMassKg;
    let ay = (fy / this.totalMassKg) + (this.onGround ? 0 : atm.turbVertAccel);
    let az = fz / this.totalMassKg;

    this.velocity.x += ax * dt;
    this.velocity.y += ay * dt;
    this.velocity.z += az * dt;

    // Rotational Dynamics: Pitch, Roll & Yaw Angular Velocity with Per-Aircraft Inertia & Stability
    const handlingNorm = THREE.MathUtils.clamp(this.aircraft.handlingRating / 76, 0.54, 1.48);
    const controlQ = THREE.MathUtils.clamp(
      (this.iasKts * this.iasKts) / Math.max(900, Math.pow(this.aircraft.stallSpeedKts * 0.78, 2)),
      0.04,
      1.35
    );
    const aeroAuthority = Math.sqrt(controlQ);

    if (this.autopilotHold && !this.onGround) {
      // Autopilot wings-level & gentle climb/cruise pitch trim using angular rates (respects stall protection!)
      const rollErr = -this.rollRad;
      const targetPitch = this.stallSeverity > 0.3 ? THREE.MathUtils.degToRad(-2.5) : THREE.MathUtils.degToRad(2.2);
      const pitchErr = targetPitch - this.pitchRad;
      this.rollRateRad = THREE.MathUtils.damp(this.rollRateRad, THREE.MathUtils.clamp(rollErr * 1.4, -0.5, 0.5), 4.5, dt);
      this.pitchRateRad = THREE.MathUtils.damp(this.pitchRateRad, THREE.MathUtils.clamp(pitchErr * 1.1, -0.35, 0.35), 4.5, dt);
      const coordYaw = (Math.sin(this.rollRad) * GRAVITY) / Math.max(tasMps, 32);
      this.yawRateRad = THREE.MathUtils.damp(this.yawRateRad, coordYaw * 0.9, 5, dt);
    } else if (this.onGround) {
      // Ground Taxi & Runway Rotation Physics
      const groundSpeedMps = Math.hypot(this.velocity.x, this.velocity.z);
      const groundSpeedKts = groundSpeedMps * MPS_TO_KTS;

      // Wings held level by landing gear oleo struts on ground
      this.rollRad = THREE.MathUtils.damp(this.rollRad, 0, 10, dt);
      this.rollRateRad = 0;

      // Nosewheel steering + rudder steering at runway speed
      const steerInput = Math.abs(inputs.yaw) > 0.05 ? inputs.yaw : inputs.roll * 0.85;
      const noseAuthority = THREE.MathUtils.clamp(groundSpeedMps / 4.0, 0, 1);
      this.yawRateRad = THREE.MathUtils.damp(
        this.yawRateRad,
        steerInput * 0.92 * noseAuthority * Math.max(0.8, handlingNorm * 0.92),
        8,
        dt
      );

      // Elevator rotation torque: nose wheel stays on runway until airspeed gives real elevator authority
      const rotateMinKts = this.aircraft.stallSpeedKts * 0.72;
      const elevatorLiftAuthority = THREE.MathUtils.clamp(
        (this.iasKts - rotateMinKts) / Math.max(15, this.aircraft.stallSpeedKts * 0.35),
        0,
        1.1
      );
      const targetPitchRate =
        inputs.pitch > 0
          ? inputs.pitch * 0.48 * elevatorLiftAuthority * handlingNorm
          : -this.pitchRad * 5.0;
      this.pitchRateRad = THREE.MathUtils.damp(this.pitchRateRad, targetPitchRate, 6.5, dt);
      this.pitchRad += this.pitchRateRad * dt;
      this.pitchRad = THREE.MathUtils.clamp(
        this.pitchRad,
        THREE.MathUtils.degToRad(-1.5),
        THREE.MathUtils.degToRad(16.5)
      );
      this.headingRad += this.yawRateRad * dt;

      // Check subtle runway crosswind weathercock nudge on tall tail at speed
      if (groundSpeedKts > 35 && Math.abs(betaRad) > 0.05) {
        this.headingRad += betaRad * 0.08 * dt;
      }
    } else {
      // Airborne 6-DOF Aerodynamic Moments
      // 1. Pitch Moment: elevator input + longitudinal static weathercock stability + stall nose drop + flap nose moment
      const trimAoa = THREE.MathUtils.degToRad(2.2 - flapFrac * 1.4);
      const aoaError = this.aoaRad - trimAoa;
      const staticStability = -aoaError * 0.42 * aeroAuthority;
      const stallNoseDrop = -this.stallSeverity * 0.68;
      const elevatorTorque = inputs.pitch * 0.78 * aeroAuthority * handlingNorm;
      const pitchResponseDamp = 3.2 + handlingNorm * 2.4;

      const targetPitchRate =
        elevatorTorque + staticStability + stallNoseDrop + atm.turbPitch;
      this.pitchRateRad = THREE.MathUtils.damp(
        this.pitchRateRad,
        targetPitchRate,
        pitchResponseDamp,
        dt
      );

      // 2. Roll Moment: ailerons + dihedral stability + yaw-roll coupling + stall wing drop + turbulence + engine failure asymmetry
      const dihedralCoeff =
        this.aircraft.airframeType === 'cessna' || this.aircraft.airframeType === 'regional-prop'
          ? 0.24
          : 0.14;
      const dihedralRestoring = -this.rollRad * dihedralCoeff * aeroAuthority;
      const yawRollCoupling = -betaRad * 0.42 * aeroAuthority;
      const stallWingDrop =
        this.stallSeverity > 0.4
          ? this.wingDropBias * (this.stallSeverity - 0.4) * 0.95
          : 0;
      const emergencyRollPull =
        this.emergencyType === 'engine-failure' ? -0.045 * this.actualThrustRatio : 0;
      const aileronTorque = inputs.roll * 1.25 * aeroAuthority * handlingNorm;
      const rollResponseDamp = 3.4 + handlingNorm * 2.8;

      const targetRollRate =
        aileronTorque + dihedralRestoring + yawRollCoupling + stallWingDrop + emergencyRollPull + atm.turbRoll;
      this.rollRateRad = THREE.MathUtils.damp(
        this.rollRateRad,
        targetRollRate,
        rollResponseDamp,
        dt
      );

      // 3. Yaw Moment: rudder pedal + strong vertical-fin weathercock alignment into relative wind + turn rate
      const weathercockYaw = betaRad * 1.55 * aeroAuthority;
      const rudderTorque = inputs.yaw * 0.52 * aeroAuthority * handlingNorm;
      const emergencyYawPull =
        this.emergencyType === 'engine-failure' ? -0.055 * this.actualThrustRatio : 0;
      const bankTurnAssist = (Math.sin(this.rollRad) * GRAVITY) / Math.max(tasMps, 28);
      const targetYawRate =
        weathercockYaw + rudderTorque + bankTurnAssist * 0.55 + emergencyYawPull + atm.turbYaw;
      this.yawRateRad = THREE.MathUtils.damp(this.yawRateRad, targetYawRate, 4.8, dt);

      this.pitchRad = THREE.MathUtils.clamp(
        this.pitchRad + this.pitchRateRad * dt,
        THREE.MathUtils.degToRad(-55),
        THREE.MathUtils.degToRad(55)
      );
      this.rollRad = THREE.MathUtils.clamp(
        this.rollRad + this.rollRateRad * dt,
        THREE.MathUtils.degToRad(-68),
        THREE.MathUtils.degToRad(68)
      );
      this.headingRad += this.yawRateRad * dt;
    }

    this.headingRad = ((this.headingRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    this.syncQuaternion();
    _forward.set(0, 0, -1).applyQuaternion(this.attitude).normalize();

    // Ground Wheel Contact, Unloading Friction, Brakes & Natural Liftoff
    if (this.onGround) {
      // Wheels align rolling track with nose direction (tire cornering grip), resisting lateral skid
      const forwardGroundSpeed = this.velocity.x * _forward.x + this.velocity.z * _forward.z;
      const clampedFwd = Math.max(0, forwardGroundSpeed);
      this.velocity.x = _forward.x * clampedFwd;
      this.velocity.z = _forward.z * clampedFwd;

      // Wheel normal force decreases smoothly as wing lift builds!
      const wheelLoadRatio = THREE.MathUtils.clamp(1 - liftN / Math.max(1, weightN), 0, 1);
      const runwayFrictionFactor =
        this.weather === 'snow'
          ? 0.62
          : this.weather === 'heavy-rain' || this.weather === 'thunderstorm'
            ? 0.72
            : this.weather === 'rain' || this.weather === 'lightning'
              ? 0.84
              : 1.0;
      const rollingMu = (inputs.brakes || this.brakesOn ? 0.58 : 0.018) * runwayFrictionFactor;
      const spoilerGroundBrake = this.airBrakesProgress * 5.6;
      const decel = GRAVITY * rollingMu * wheelLoadRatio + spoilerGroundBrake;

      const nextFwd = Math.max(0, clampedFwd - decel * dt);
      if (clampedFwd > 0.01) {
        const ratio = nextFwd / clampedFwd;
        this.velocity.x *= ratio;
        this.velocity.z *= ratio;
      }

      // Natural Liftoff: wing lift strictly exceeds aircraft weight (plus slight nose-up ground clearance)
      if (liftN > weightN * 1.005 && this.iasKts > effectiveStallKts * 0.88) {
        this.onGround = false;
        this.velocity.y = Math.max(this.velocity.y, (liftN - weightN) / this.totalMassKg * dt + 1.4);
      } else {
        this.velocity.y = 0;
        this.position.y = this.groundHeightM;
      }
    }

    // Integrate Position
    this.position.addScaledVector(this.velocity, dt);

    // Open-World Terrain Elevation Sampling
    const groundSample = sampleTerrain(this.position.x, this.position.z, this.biome);
    this.groundHeightM = Math.max(0, groundSample.height);

    // Touchdown & Terrain Contact Clamp
    if (this.position.y <= this.groundHeightM) {
      if (!this.onGround && this.velocity.y < -0.5) {
        this.lastTouchdownFpm = Math.round(this.velocity.y * MPS_TO_FPM);
        this.landingRecorded = true;
      }
      this.position.y = this.groundHeightM;
      this.velocity.y = 0;
      this.onGround = true;
      this.pitchRad = THREE.MathUtils.clamp(this.pitchRad, -0.02, THREE.MathUtils.degToRad(3.5));
      this.rollRad = 0;
      this.pitchRateRad = 0;
      this.rollRateRad = 0;
      this.syncQuaternion();
    }

    // Service ceiling boundary (42,000 ft)
    if (this.position.y > 12800) {
      this.position.y = 12800;
      this.velocity.y = Math.min(0, this.velocity.y);
    }
  }

  public getTelemetry(): FlightTelemetry {
    const airspeedKts = Math.round(this.iasKts);
    const groundSpeedKts = Math.round(
      Math.hypot(this.velocity.x, this.velocity.z) * MPS_TO_KTS
    );
    const altitudeFt = Math.max(0, Math.round(this.position.y * M_TO_FT));
    const verticalSpeedFpm = Math.round(this.velocity.y * MPS_TO_FPM);
    const headingDeg = Math.round(THREE.MathUtils.radToDeg(this.headingRad)) % 360;
    const pitchDeg = Number(THREE.MathUtils.radToDeg(this.pitchRad).toFixed(1));
    const rollDeg = Number(THREE.MathUtils.radToDeg(this.rollRad).toFixed(1));
    const aoaDeg = Number(THREE.MathUtils.radToDeg(this.aoaRad).toFixed(1));
    const windSpeedKts = Math.round(this.ambientWindSpeedMps * MPS_TO_KTS);
    const windCrossKts = Math.round(this.ambientCrosswindMps * MPS_TO_KTS);

    const dx = this.destOffset.x - this.position.x;
    const dz = this.destOffset.z - this.position.z;
    const distMeters = Math.hypot(dx, dz);
    const distanceToDestNm = Number((distMeters / 1852).toFixed(1));
    const bearingToDestDeg = Math.round(
      ((THREE.MathUtils.radToDeg(Math.atan2(dx, -dz)) % 360) + 360) % 360
    );

    const stallWarning = !this.onGround && this.stallSeverity > 0.25;
    const overspeedWarning = airspeedKts > this.aircraft.maxSpeedKts;

    let nearestGate = this.resolveSelectedGate();
    let nearestGateDistM = 9999;
    for (const g of this.activeGates) {
      const gd = Math.hypot(this.position.x - g.x, this.position.z - (g.z + this.gatesOffsetZ));
      if (gd < nearestGateDistM) {
        nearestGateDistM = gd;
        nearestGate = g;
      }
    }
    const dockedAtGate =
      this.onGround && groundSpeedKts < 2.5 && nearestGateDistM < 26 && this.brakesOn;

    let phase: FlightPhase = 'CRUISE';
    if (this.onGround) {
      if (dockedAtGate) phase = 'PARKED_GATE';
      else if (groundSpeedKts < 42) phase = this.landingRecorded ? 'LANDED' : 'TAXI';
      else phase = 'TAKEOFF_ROLL';
    } else if (altitudeFt < 2800 && verticalSpeedFpm > 250) {
      phase = 'CLIMB';
    } else if (altitudeFt < 2400 && verticalSpeedFpm < -250) {
      phase = 'APPROACH';
    }

    const totalSpanZ = Math.abs(1150 - this.destOffset.z);
    const flownZ = Math.max(0, 1150 - this.position.z);
    const routeProgressFrac =
      this.arrivalOffsetZ === 0 || totalSpanZ < 100
        ? this.landingRecorded
          ? 1
          : 0
        : THREE.MathUtils.clamp(flownZ / totalSpanZ, 0, 1);

    const currentLat = Number((this.depLat + (this.arrLat - this.depLat) * routeProgressFrac).toFixed(4));
    const currentLon = Number((this.depLon + (this.arrLon - this.depLon) * routeProgressFrac).toFixed(4));
    const realDistRemainingNm = Math.max(0, Math.round(this.realRouteDistNm * (1 - routeProgressFrac)));
    const fuelRemainingLiters = Math.round(this.aircraft.fuelCapacityLiters * this.fuelRatio);

    const effectiveCruiseKts = Math.max(
      this.aircraft.cruiseSpeedKts * 0.85,
      groundSpeedKts > 60 ? groundSpeedKts : 0
    );
    const estimatedRemainingMin =
      this.landingRecorded || routeProgressFrac >= 0.99
        ? 0
        : this.realRouteDistNm > 0
          ? Math.max(1, Math.round((realDistRemainingNm / Math.max(110, effectiveCruiseKts)) * 60 + 8 * (1 - routeProgressFrac)))
          : Math.max(1, Math.round((distMeters / Math.max(40, groundSpeedKts * KTS_TO_MPS)) / 60));

    return {
      airspeedKts,
      groundSpeedKts,
      altitudeFt,
      aglFt: Math.max(0, Math.round((this.position.y - this.groundHeightM) * M_TO_FT)),
      verticalSpeedFpm,
      headingDeg,
      pitchDeg,
      rollDeg,
      throttlePct: Math.round(this.throttle * 100),
      flapsIndex: this.flapsIndex,
      flapsDeg: FLAPS_ANGLES[this.flapsIndex],
      gearDown: this.gearDown,
      brakesOn: this.brakesOn,
      airBrakesOn: this.airBrakesOn,
      enginesRunning: this.enginesRunning,
      onGround: this.onGround,
      fuelPct: Math.round(this.fuelRatio * 100),
      totalMassKg: Math.round(this.totalMassKg),
      aoaDeg,
      windSpeedKts,
      windCrossKts,
      gForce: Number(this.gForceLoad.toFixed(2)),
      stallWarning,
      overspeedWarning,
      distanceToDestNm,
      bearingToDestDeg,
      phase,
      flightTimeSec: Math.floor(this.flightTimeSec),
      autopilotHold: this.autopilotHold,
      worldZone: describeWorldZone(this.position.x, this.position.z, this.biome),
      activeGateId: this.activeGateId,
      nearestGateId: nearestGate.id,
      nearestGateDistM: Math.round(nearestGateDistM),
      dockedAtGate,
      currentLat,
      currentLon,
      fuelRemainingLiters,
      estimatedRemainingMin,
      routeProgressPct: Math.round(routeProgressFrac * 100),
      realRouteDistNm: this.realRouteDistNm,
      realDistRemainingNm,
    };
  }
}
