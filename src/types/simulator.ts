export type MenuScreen =
  | 'loading'
  | 'main'
  | 'career'
  | 'free-flight'
  | 'missions'
  | 'aircraft'
  | 'world-map'
  | 'settings'
  | 'in-flight';

export type TimeOfDay = 'morning' | 'afternoon' | 'sunset' | 'night';

export type WeatherPreset =
  | 'sunny'
  | 'cloudy'
  | 'rain'
  | 'heavy-rain'
  | 'thunderstorm'
  | 'lightning'
  | 'fog'
  | 'snow'
  | 'strong-winds';

export type CameraMode =
  | 'gate'
  | 'chase'
  | 'cockpit'
  | 'left-wing'
  | 'right-wing'
  | 'passenger'
  | 'tower';

export type FlightStartMode = 'gate' | 'runway' | 'airborne';

export type FlightPhase =
  | 'PARKED_GATE'
  | 'TAXI'
  | 'TAKEOFF_ROLL'
  | 'CLIMB'
  | 'CRUISE'
  | 'APPROACH'
  | 'LANDED';

export type AircraftAirframeType =
  | 'cessna'
  | 'private-jet'
  | 'regional-prop'
  | 'airbus'
  | 'boeing'
  | 'heavy-longhaul'
  | 'cargo';

export type AircraftPropulsionType =
  | 'piston-prop'
  | 'turboprop'
  | 'turbofan-wing'
  | 'turbofan-aft';

export interface AircraftLivery {
  id: string;
  name: string;
  fuselage: string;
  belly: string;
  accent: string;
  tail: string;
  engine: string;
}

export interface AircraftSpec {
  id: string;
  name: string;
  manufacturer: string;
  icaoCode: string;
  category:
    | 'Light Prop'
    | 'Private Jet'
    | 'Regional Prop'
    | 'Narrow-Body'
    | 'Wide-Body'
    | 'Long-Haul Heavy'
    | 'Cargo Freighter';
  airframeType: AircraftAirframeType;
  propulsion: AircraftPropulsionType;
  engines: 1 | 2 | 4;
  fuselageLengthM: number;
  wingspanM: number;
  fuselageRadiusM: number;
  maxThrustN: number;
  massKg: number;
  wingAreaM2: number;
  cruiseSpeedKts: number;
  maxSpeedKts: number;
  stallSpeedKts: number;
  handlingRating: number;
  fuelCapacityLiters: number;
  fuelBurnKgPerSec: number;
  maxRangeNm: number;
  passengerCapacity: number;
  cargoCapacityTons: number;
  climbRateFpm: number;
  unlockCost: number;
  livery: AircraftLivery;
  description: string;
}

export interface RunwaySpec {
  id: string;
  headingDeg: number;
  lengthFt: number;
  widthFt: number;
  ilsFreq: string;
}

export type BiomeProfileId =
  | 'amritsar'
  | 'delhi'
  | 'mumbai'
  | 'dubai'
  | 'london'
  | 'paris'
  | 'newyork'
  | 'singapore'
  | 'mountain'
  | 'india';

export type AirportLayoutType =
  | 'single-crosswind'
  | 'midfield-twin'
  | 'crossing-x'
  | 'parallel-concourse'
  | 'central-island';

export interface GateSpec {
  id: string;
  x: number;
  z: number;
  headingDeg: number;
  jetwaySide: 'port' | 'starboard';
}

export interface AirportSpec {
  icao: string;
  iata: string;
  name: string;
  city: string;
  country: string;
  region: 'North America' | 'Europe' | 'Middle East' | 'South Asia' | 'Asia-Pacific';
  biome: BiomeProfileId;
  layoutType: AirportLayoutType;
  featuredPrimary?: boolean;
  lat: number;
  lon: number;
  /** Normalized 0-100 coordinates for the interactive World Route Map */
  mapX: number;
  mapY: number;
  elevationFt: number;
  coastal: boolean;
  cityDensity: 'high' | 'medium' | 'scenic';
  runways: RunwaySpec[];
  gateCount: number;
  gates: GateSpec[];
  towerPos: [number, number];
  hangarPos: [number, number];
  fuelFarmPos: [number, number];
  weatherDefault: WeatherPreset;
  unlockCost?: number;
  minPilotLevel?: number;
  description: string;
}

export type MissionEvaluationType =
  | 'training-maneuver'
  | 'takeoff-ops'
  | 'landing-challenge'
  | 'route-flight';

export type MissionEmergencyType = 'engine-failure';

export interface MissionSpec {
  id: string;
  order: number;
  title: string;
  category: 'Training' | 'Commercial' | 'Weather Ops' | 'Cargo' | 'Night Ops' | 'Mountain Ops' | 'Emergency';
  difficulty: 'Cadet' | 'Captain' | 'Ace';
  evaluationType: MissionEvaluationType;
  emergencyType?: MissionEmergencyType;
  departureIcao: string;
  arrivalIcao: string;
  recommendedAircraftId: string;
  timeOfDay: TimeOfDay;
  weather: WeatherPreset;
  startMode: FlightStartMode;
  targetAltitudeFt: number;
  rewardCredits: number;
  xpReward: number;
  requiredMissionId?: string;
  unlocksAirportIcao?: string;
  unlocksAircraftId?: string;
  briefing: string;
  objectives: string[];
}

export interface CareerContract {
  id: string;
  airline: string;
  flightNumber: string;
  departureIcao: string;
  arrivalIcao: string;
  aircraftId: string;
  passengers: number;
  payoutCredits: number;
  minRankLevel: number;
  weather: WeatherPreset;
  timeOfDay: TimeOfDay;
}

export interface CityRouteSpec {
  id: string;
  fromCity: string;
  fromIcao: string;
  toCity: string;
  toIcao: string;
  tagline: string;
}

export interface CompletedRouteRecord {
  routeKey: string;
  fromIcao: string;
  toIcao: string;
  fromCity: string;
  toCity: string;
  aircraftName: string;
  completedAtIso: string;
  landingGrade: 'S' | 'A' | 'B' | 'C';
  landingScore: number;
  distanceNm: number;
  durationSec: number;
}

export interface FlightHistoryEntry {
  id: string;
  flightTitle: string;
  mode: 'mission' | 'career' | 'free';
  fromIcao: string;
  toIcao: string;
  fromCity: string;
  toCity: string;
  aircraftId: string;
  aircraftName: string;
  weather: WeatherPreset;
  timeOfDay: TimeOfDay;
  completedAtIso: string;
  durationSec: number;
  distanceNm: number;
  landingScore: number | null;
  landingGrade: 'S' | 'A' | 'B' | 'C' | null;
  touchdownFpm: number | null;
  creditsEarned: number;
  xpEarned: number;
}

export interface CareerProfile {
  pilotName: string;
  flightHours: number;
  flightsCompleted: number;
  credits: number;
  xp: number;
  reputation: number;
  unlockedAircraftIds: string[];
  unlockedAirportIds: string[];
  completedMissionIds: string[];
  completedContractIds: string[];
  completedRoutes: CompletedRouteRecord[];
  flightHistory: FlightHistoryEntry[];
  missionLandingScores: Record<string, number>;
}

export interface SimulatorSettings {
  masterVolume: number;
  muted: boolean;
  graphicsQuality: 'high' | 'medium';
  cloudsEnabled: boolean;
  invertPitch: boolean;
  sensitivity: number;
  showTouchControls: 'auto' | 'always' | 'off';
  unitSystem: 'aviation' | 'metric';
  timeOfDay: TimeOfDay;
  weather: WeatherPreset;
}

export interface FlightLaunchConfig {
  mode: 'free' | 'career' | 'mission';
  departureIcao: string;
  arrivalIcao: string;
  aircraftId: string;
  timeOfDay: TimeOfDay;
  weather: WeatherPreset;
  startMode: FlightStartMode;
  gateId?: string;
  missionId?: string;
  contractId?: string;
}

export type FlightOpsPhase =
  | 'PREFLIGHT'
  | 'TAXI_OUT'
  | 'TAKEOFF'
  | 'ENROUTE'
  | 'APPROACH'
  | 'LANDING_ROLL'
  | 'TAXI_IN'
  | 'ARRIVED';

export interface OpsStepItem {
  id: string;
  phaseGroup: 'TAKEOFF' | 'LANDING';
  label: string;
  hint: string;
  done: boolean;
  active: boolean;
}

export interface LandingEvaluation {
  accuracyScore: number;
  smoothnessScore: number;
  alignmentScore: number;
  overallScore: number;
  grade: 'S' | 'A' | 'B' | 'C';
  touchdownFpm: number;
  centerlineOffsetM: number;
  headingErrorDeg: number;
  zoneOffsetM: number;
}

export interface FlightOpsState {
  opsPhase: FlightOpsPhase;
  atcTakeoffCleared: boolean;
  atcLandingCleared: boolean;
  atcMessage: string;
  canRequestTakeoff: boolean;
  canRequestLanding: boolean;
  canVectorFinal: boolean;
  localizerDeviationM: number;
  glideslopeDeviationFt: number;
  distToArrivalThresholdNm: number;
  distToArrivalThresholdM: number;
  arrivalRunwayId: string;
  assignedArrivalGateId: string;
  takeoffSteps: OpsStepItem[];
  landingSteps: OpsStepItem[];
  landingEval: LandingEvaluation | null;
}

export interface MissionObjectiveProgress {
  id: string;
  label: string;
  done: boolean;
  active: boolean;
}

export interface LiveMissionStatus {
  missionId: string;
  objectives: MissionObjectiveProgress[];
  completed: boolean;
  emergencyActive: boolean;
  emergencyLabel?: string;
}

export interface FlightTelemetry {
  airspeedKts: number;
  groundSpeedKts: number;
  altitudeFt: number;
  aglFt: number;
  verticalSpeedFpm: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  throttlePct: number;
  flapsIndex: number;
  flapsDeg: number;
  gearDown: boolean;
  brakesOn: boolean;
  airBrakesOn: boolean;
  enginesRunning: boolean;
  onGround: boolean;
  fuelPct: number;
  totalMassKg: number;
  aoaDeg: number;
  windSpeedKts: number;
  windCrossKts: number;
  gForce: number;
  stallWarning: boolean;
  overspeedWarning: boolean;
  distanceToDestNm: number;
  bearingToDestDeg: number;
  phase: FlightPhase;
  flightTimeSec: number;
  autopilotHold: boolean;
  worldZone: string;
  activeGateId: string;
  nearestGateId: string;
  nearestGateDistM: number;
  dockedAtGate: boolean;
  currentLat: number;
  currentLon: number;
  fuelRemainingLiters: number;
  estimatedRemainingMin: number;
  routeProgressPct: number;
  realRouteDistNm: number;
  realDistRemainingNm: number;
  flightOps?: FlightOpsState;
  missionStatus?: LiveMissionStatus;
}
