import { TimeOfDay, WeatherPreset } from '../types/simulator';

export interface WeatherOptionMeta {
  id: WeatherPreset;
  label: string;
  shortLabel: string;
  windRange: string;
  visibilityText: string;
  handlingEffect: string;
  precipitation: 'none' | 'rain' | 'heavy-rain' | 'snow';
  hasLightning: boolean;
}

export interface TimeOptionMeta {
  id: TimeOfDay;
  label: string;
  clockHint: string;
}

export const TIME_PRESETS: TimeOptionMeta[] = [
  { id: 'morning', label: 'Morning', clockHint: '06:45 Golden Dawn' },
  { id: 'afternoon', label: 'Afternoon', clockHint: '13:30 High Sun' },
  { id: 'sunset', label: 'Sunset', clockHint: '18:15 Dusk Horizon' },
  { id: 'night', label: 'Night', clockHint: '22:40 Runway Lights' },
];

export const WEATHER_PRESETS: WeatherOptionMeta[] = [
  {
    id: 'sunny',
    label: 'Sunny',
    shortLabel: 'SUNNY',
    windRange: '5 KT Calm',
    visibilityText: '25+ KM CAVOK',
    handlingEffect: 'Smooth lift & crisp responsiveness',
    precipitation: 'none',
    hasLightning: false,
  },
  {
    id: 'cloudy',
    label: 'Cloudy',
    shortLabel: 'CLOUDY',
    windRange: '10 KT Light',
    visibilityText: '16 KM Overcast',
    handlingEffect: 'Mild thermal bumps under cloud base',
    precipitation: 'none',
    hasLightning: false,
  },
  {
    id: 'rain',
    label: 'Rain',
    shortLabel: 'RAIN',
    windRange: '16 KT Gusts',
    visibilityText: '7 KM Moderate Haze',
    handlingEffect: 'Wet runway braking & light chop',
    precipitation: 'rain',
    hasLightning: false,
  },
  {
    id: 'heavy-rain',
    label: 'Heavy Rain',
    shortLabel: 'HVY RAIN',
    windRange: '24 KT Gusts',
    visibilityText: '3.2 KM Low Vis',
    handlingEffect: 'Strong downdrafts, wet drag & slippery runway',
    precipitation: 'heavy-rain',
    hasLightning: false,
  },
  {
    id: 'thunderstorm',
    label: 'Thunderstorms',
    shortLabel: 'T-STORM',
    windRange: '34 KT Squalls',
    visibilityText: '2.0 KM Storm Cell',
    handlingEffect: 'Severe turbulence, crosswind shear & thunderclaps',
    precipitation: 'heavy-rain',
    hasLightning: true,
  },
  {
    id: 'lightning',
    label: 'Lightning',
    shortLabel: 'LIGHTNING',
    windRange: '30 KT Cell',
    visibilityText: '3.5 KM Charged Sky',
    handlingEffect: 'Frequent cloud-to-ground flashes & storm gusts',
    precipitation: 'rain',
    hasLightning: true,
  },
  {
    id: 'fog',
    label: 'Fog',
    shortLabel: 'FOG',
    windRange: '6 KT Still',
    visibilityText: '0.8 KM IFR Ceiling',
    handlingEffect: 'Heavy horizon obscurity — rely on ILS & cockpit PFD',
    precipitation: 'none',
    hasLightning: false,
  },
  {
    id: 'snow',
    label: 'Snow',
    shortLabel: 'SNOW',
    windRange: '18 KT Cold',
    visibilityText: '2.8 KM Winterfall',
    handlingEffect: 'Reduced icy runway friction & cold-air gusts',
    precipitation: 'snow',
    hasLightning: false,
  },
  {
    id: 'strong-winds',
    label: 'Strong Winds',
    shortLabel: 'HI WIND',
    windRange: '38 KT Crosswind',
    visibilityText: '14 KM Wind Shear',
    handlingEffect: 'Heavy lateral crabbing angle required on takeoff & final',
    precipitation: 'none',
    hasLightning: false,
  },
];

export function getWeatherMeta(id: WeatherPreset): WeatherOptionMeta {
  return WEATHER_PRESETS.find((w) => w.id === id) ?? WEATHER_PRESETS[0];
}

export function getTimeMeta(id: TimeOfDay): TimeOptionMeta {
  return TIME_PRESETS.find((t) => t.id === id) ?? TIME_PRESETS[1];
}

export function normalizeWeatherPreset(raw: unknown): WeatherPreset {
  if (typeof raw !== 'string') return 'cloudy';
  switch (raw) {
    case 'clear':
      return 'sunny';
    case 'scattered':
      return 'cloudy';
    case 'crosswind':
      return 'strong-winds';
    case 'storm':
      return 'thunderstorm';
    default:
      return WEATHER_PRESETS.some((w) => w.id === raw) ? (raw as WeatherPreset) : 'cloudy';
  }
}

export function normalizeTimeOfDay(raw: unknown): TimeOfDay {
  if (typeof raw !== 'string') return 'afternoon';
  if (raw === 'day') return 'afternoon';
  return TIME_PRESETS.some((t) => t.id === raw) ? (raw as TimeOfDay) : 'afternoon';
}
