import { CareerProfile, SimulatorSettings } from '../types/simulator';
import { normalizeTimeOfDay, normalizeWeatherPreset } from '../data/weatherCatalog';

const SETTINGS_KEY = 'wafs3d_settings_v1';
const CAREER_KEY = 'wafs3d_career_v1';

export const DEFAULT_SETTINGS: SimulatorSettings = {
  masterVolume: 0.65,
  muted: false,
  graphicsQuality: 'high',
  cloudsEnabled: true,
  invertPitch: false,
  sensitivity: 1.0,
  showTouchControls: 'always',
  unitSystem: 'aviation',
  timeOfDay: 'afternoon',
  weather: 'cloudy',
};

export const DEFAULT_CAREER: CareerProfile = {
  pilotName: 'Capt. A. Vance',
  flightHours: 0,
  flightsCompleted: 0,
  credits: 25000,
  xp: 0,
  reputation: 94,
  unlockedAircraftIds: ['cessna-172', 'skyliner-a320'],
  unlockedAirportIds: ['VIAR', 'VIDP'],
  completedMissionIds: [],
  completedContractIds: [],
  completedRoutes: [],
  flightHistory: [],
  missionLandingScores: {},
};

export function loadSettings(): SimulatorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    return {
      ...merged,
      timeOfDay: normalizeTimeOfDay(merged.timeOfDay),
      weather: normalizeWeatherPreset(merged.weather),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: SimulatorSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCareer(): CareerProfile {
  try {
    const raw = localStorage.getItem(CAREER_KEY);
    if (!raw) return DEFAULT_CAREER;
    const parsed = { ...DEFAULT_CAREER, ...JSON.parse(raw) } as CareerProfile;
    const unlockedAircraft = new Set(parsed.unlockedAircraftIds ?? []);
    unlockedAircraft.add('cessna-172');
    unlockedAircraft.add('skyliner-a320');

    const unlockedAirports = new Set(parsed.unlockedAirportIds ?? []);
    unlockedAirports.add('VIAR');
    unlockedAirports.add('VIDP');

    return {
      ...parsed,
      unlockedAircraftIds: Array.from(unlockedAircraft),
      unlockedAirportIds: Array.from(unlockedAirports),
      completedMissionIds: Array.isArray(parsed.completedMissionIds)
        ? parsed.completedMissionIds
        : [],
      completedContractIds: Array.isArray(parsed.completedContractIds)
        ? parsed.completedContractIds
        : [],
      completedRoutes: Array.isArray(parsed.completedRoutes) ? parsed.completedRoutes : [],
      flightHistory: Array.isArray(parsed.flightHistory) ? parsed.flightHistory : [],
      missionLandingScores:
        parsed.missionLandingScores && typeof parsed.missionLandingScores === 'object'
          ? parsed.missionLandingScores
          : {},
    };
  } catch {
    return DEFAULT_CAREER;
  }
}

export function saveCareer(profile: CareerProfile): void {
  try {
    localStorage.setItem(CAREER_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}
