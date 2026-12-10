import { AirportSpec, CityRouteSpec, GateSpec } from '../types/simulator';

function buildWestApronGates(zs: number[], x = -168, prefix = 'A'): GateSpec[] {
  return zs.map((z, idx) => ({
    id: `${prefix}${idx + 1}`,
    x,
    z,
    headingDeg: 270, // Nose pointing West (-X) into terminal concourse
    jetwaySide: 'port',
  }));
}

export const AIRPORTS_CATALOG: AirportSpec[] = [
  {
    icao: 'VIAR',
    iata: 'ATQ',
    name: 'Amritsar International Airport',
    city: 'Amritsar',
    country: 'India',
    region: 'South Asia',
    biome: 'amritsar',
    layoutType: 'single-crosswind',
    featuredPrimary: true,
    lat: 31.7096,
    lon: 74.7973,
    mapX: 68.5,
    mapY: 41.5,
    elevationFt: 756,
    coastal: false,
    cityDensity: 'medium',
    runways: [
      { id: '34/16', headingDeg: 340, lengthFt: 12005, widthFt: 150, ilsFreq: '109.50' },
      { id: '07/25', headingDeg: 70, lengthFt: 9150, widthFt: 148, ilsFreq: '110.10' },
    ],
    gateCount: 4,
    gates: buildWestApronGates([-106, -42, 22, 86]),
    towerPos: [-235, -240],
    hangarPos: [220, 420],
    fuelFarmPos: [230, -340],
    weatherDefault: 'sunny',
    unlockCost: 0,
    minPilotLevel: 1,
    description:
      'Crosswind dual-runway Punjab international gateway set amid golden mustard and wheat fields, canal waterways, and distant snow-dusted Himalayan ridges.',
  },
  {
    icao: 'VILH',
    iata: 'IXL',
    name: 'Leh Himalayan Mountain Airport',
    city: 'Leh (Himalayas)',
    country: 'India',
    region: 'South Asia',
    biome: 'mountain',
    layoutType: 'single-crosswind',
    featuredPrimary: false,
    lat: 34.1359,
    lon: 77.5465,
    mapX: 70.2,
    mapY: 38.6,
    elevationFt: 10682,
    coastal: false,
    cityDensity: 'scenic',
    runways: [
      { id: '07/25', headingDeg: 72, lengthFt: 9035, widthFt: 148, ilsFreq: '108.50' },
    ],
    gateCount: 3,
    gates: buildWestApronGates([-75, -15, 45]),
    towerPos: [-210, -210],
    hangarPos: [200, 390],
    fuelFarmPos: [210, -300],
    weatherDefault: 'snow',
    unlockCost: 48000,
    minPilotLevel: 5,
    description:
      'High-altitude Himalayan mountain airfield carved inside a narrow alpine valley walled by 18,000-foot snow-covered granite peaks.',
  },
  {
    icao: 'VIDP',
    iata: 'DEL',
    name: 'Delhi International Airport',
    city: 'New Delhi',
    country: 'India',
    region: 'South Asia',
    biome: 'delhi',
    layoutType: 'midfield-twin',
    featuredPrimary: true,
    lat: 28.5562,
    lon: 77.1,
    mapX: 70.5,
    mapY: 44,
    elevationFt: 777,
    coastal: false,
    cityDensity: 'high',
    runways: [
      { id: '29L/11R', headingDeg: 292, lengthFt: 14534, widthFt: 197, ilsFreq: '110.90' },
      { id: '29R/11L', headingDeg: 292, lengthFt: 14534, widthFt: 197, ilsFreq: '111.30' },
      { id: '28/10', headingDeg: 282, lengthFt: 12500, widthFt: 150, ilsFreq: '110.30' },
    ],
    gateCount: 8,
    gates: [
      ...buildWestApronGates([-170, -102, -34, 34, 102, 170]),
      { id: 'B1', x: 215, z: -60, headingDeg: 90, jetwaySide: 'port' },
      { id: 'B2', x: 215, z: 60, headingDeg: 90, jetwaySide: 'port' },
    ],
    towerPos: [-230, -300],
    hangarPos: [210, 680],
    fuelFarmPos: [240, -760],
    weatherDefault: 'sunny',
    unlockCost: 0,
    minPilotLevel: 1,
    description:
      'South Asia’s triple-runway T3 midfield mega-hub flanked by the Yamuna river, New Delhi monumental skyline, and towering northern Himalayas.',
  },
  {
    icao: 'VABB',
    iata: 'BOM',
    name: 'Mumbai International Airport',
    city: 'Mumbai',
    country: 'India',
    region: 'South Asia',
    biome: 'mumbai',
    layoutType: 'crossing-x',
    featuredPrimary: true,
    lat: 19.0896,
    lon: 72.8656,
    mapX: 68.2,
    mapY: 50,
    elevationFt: 37,
    coastal: true,
    cityDensity: 'high',
    runways: [
      { id: '27/09', headingDeg: 270, lengthFt: 11302, widthFt: 197, ilsFreq: '110.30' },
      { id: '32/14', headingDeg: 318, lengthFt: 9419, widthFt: 150, ilsFreq: '109.90' },
    ],
    gateCount: 5,
    gates: buildWestApronGates([-40, 30, 100, 170, 240]),
    towerPos: [-225, -240],
    hangarPos: [-260, -480],
    fuelFarmPos: [290, 560],
    weatherDefault: 'cloudy',
    unlockCost: 22000,
    minPilotLevel: 2,
    description:
      'Iconic intersecting X-runway coastal hub bordered by Arabian Sea bays, sea-link suspension bridges, financial high-rises, and emerald northern hills.',
  },
  {
    icao: 'VOGO',
    iata: 'GOI',
    name: 'Goa International Airport',
    city: 'Goa',
    country: 'India',
    region: 'South Asia',
    biome: 'mumbai',
    layoutType: 'single-crosswind',
    featuredPrimary: true,
    lat: 15.3808,
    lon: 73.8314,
    mapX: 68.7,
    mapY: 52.3,
    elevationFt: 184,
    coastal: true,
    cityDensity: 'scenic',
    runways: [
      { id: '08/26', headingDeg: 81, lengthFt: 11250, widthFt: 150, ilsFreq: '109.10' },
    ],
    gateCount: 4,
    gates: buildWestApronGates([-96, -32, 32, 96]),
    towerPos: [-225, -240],
    hangarPos: [220, 420],
    fuelFarmPos: [230, -340],
    weatherDefault: 'cloudy',
    unlockCost: 28000,
    minPilotLevel: 3,
    description:
      'Tropical Konkan coast headland runway overlooking Zuari Bay beaches, palm-lined hills, and Arabian Sea coastal approaches.',
  },
  {
    icao: 'OMDB',
    iata: 'DXB',
    name: 'Dubai International Airport',
    city: 'Dubai',
    country: 'United Arab Emirates',
    region: 'Middle East',
    biome: 'dubai',
    layoutType: 'parallel-concourse',
    featuredPrimary: true,
    lat: 25.2532,
    lon: 55.3657,
    mapX: 63,
    mapY: 46,
    elevationFt: 62,
    coastal: true,
    cityDensity: 'high',
    runways: [
      { id: '30R/12L', headingDeg: 300, lengthFt: 14600, widthFt: 197, ilsFreq: '110.10' },
      { id: '30L/12R', headingDeg: 300, lengthFt: 14108, widthFt: 197, ilsFreq: '109.50' },
    ],
    gateCount: 6,
    gates: buildWestApronGates([-190, -114, -38, 38, 114, 190], -164),
    towerPos: [245, -280],
    hangarPos: [240, 540],
    fuelFarmPos: [-255, -520],
    weatherDefault: 'sunny',
    unlockCost: 36000,
    minPilotLevel: 3,
    description:
      'Twin parallel widebody concourse hub framed by golden Arabian sand dunes, Persian Gulf islands, expressways, and supertall glass spires.',
  },
  {
    icao: 'EGLL',
    iata: 'LHR',
    name: 'London Heathrow Airport',
    city: 'London',
    country: 'United Kingdom',
    region: 'Europe',
    biome: 'london',
    layoutType: 'central-island',
    featuredPrimary: true,
    lat: 51.47,
    lon: -0.4543,
    mapX: 47,
    mapY: 29,
    elevationFt: 83,
    coastal: false,
    cityDensity: 'high',
    runways: [
      { id: '27R/09L', headingDeg: 270, lengthFt: 12799, widthFt: 164, ilsFreq: '110.30' },
      { id: '27L/09R', headingDeg: 270, lengthFt: 12008, widthFt: 164, ilsFreq: '109.50' },
    ],
    gateCount: 6,
    gates: buildWestApronGates([-175, -105, -35, 35, 105, 175]),
    towerPos: [265, -40],
    hangarPos: [240, 620],
    fuelFarmPos: [-250, 480],
    weatherDefault: 'cloudy',
    unlockCost: 42000,
    minPilotLevel: 4,
    description:
      'Europe’s premier twin-runway island hub flanked by green British hills, the winding Thames river, historic bridges, and central London towers.',
  },
  {
    icao: 'KJFK',
    iata: 'JFK',
    name: 'John F. Kennedy International',
    city: 'New York',
    country: 'United States',
    region: 'North America',
    biome: 'newyork',
    layoutType: 'crossing-x',
    lat: 40.6413,
    lon: -73.7781,
    mapX: 26,
    mapY: 36,
    elevationFt: 13,
    coastal: true,
    cityDensity: 'high',
    runways: [
      { id: '31L/13R', headingDeg: 314, lengthFt: 14511, widthFt: 200, ilsFreq: '111.50' },
      { id: '04R/22L', headingDeg: 44, lengthFt: 8400, widthFt: 200, ilsFreq: '109.50' },
    ],
    gateCount: 6,
    gates: buildWestApronGates([-154, -94, -34, 26, 86, 146]),
    towerPos: [-218, -255],
    hangarPos: [-235, -420],
    fuelFarmPos: [240, -380],
    weatherDefault: 'cloudy',
    unlockCost: 52000,
    minPilotLevel: 5,
    description:
      'Major North Atlantic gateway surrounded by bays, islands, suspension bridges, and dense Manhattan skyscrapers.',
  },
  {
    icao: 'KSFO',
    iata: 'SFO',
    name: 'San Francisco International',
    city: 'San Francisco',
    country: 'United States',
    region: 'North America',
    biome: 'newyork',
    layoutType: 'parallel-concourse',
    lat: 37.6213,
    lon: -122.379,
    mapX: 15,
    mapY: 39,
    elevationFt: 13,
    coastal: true,
    cityDensity: 'high',
    runways: [
      { id: '28R/10L', headingDeg: 284, lengthFt: 11870, widthFt: 200, ilsFreq: '111.70' },
      { id: '01R/19L', headingDeg: 14, lengthFt: 8650, widthFt: 200, ilsFreq: '110.30' },
    ],
    gateCount: 6,
    gates: buildWestApronGates([-154, -94, -34, 26, 86, 146]),
    towerPos: [-218, -255],
    hangarPos: [220, 480],
    fuelFarmPos: [-240, 440],
    weatherDefault: 'strong-winds',
    unlockCost: 46000,
    minPilotLevel: 4,
    description:
      'Bay-surrounded peninsula runways famous for coastal mountain ridges, suspension bridges, and marine layer winds.',
  },
  {
    icao: 'LFPG',
    iata: 'CDG',
    name: 'Paris Charles de Gaulle',
    city: 'Paris',
    country: 'France',
    region: 'Europe',
    biome: 'paris',
    layoutType: 'central-island',
    lat: 49.0097,
    lon: 2.5479,
    mapX: 50,
    mapY: 32,
    elevationFt: 392,
    coastal: false,
    cityDensity: 'medium',
    runways: [
      { id: '26R/08L', headingDeg: 266, lengthFt: 13829, widthFt: 148, ilsFreq: '110.55' },
      { id: '27L/09R', headingDeg: 266, lengthFt: 13780, widthFt: 148, ilsFreq: '111.15' },
    ],
    gateCount: 6,
    gates: buildWestApronGates([-154, -94, -34, 26, 86, 146]),
    towerPos: [240, -120],
    hangarPos: [230, 560],
    fuelFarmPos: [-240, -450],
    weatherDefault: 'sunny',
    unlockCost: 38000,
    minPilotLevel: 4,
    description:
      'Seine river valley hub surrounded by agricultural plains, boulevard residential districts, and Paris skyline landmarks.',
  },
  {
    icao: 'WSSS',
    iata: 'SIN',
    name: 'Singapore Changi',
    city: 'Singapore',
    country: 'Singapore',
    region: 'Asia-Pacific',
    biome: 'singapore',
    layoutType: 'parallel-concourse',
    lat: 1.3644,
    lon: 103.9915,
    mapX: 77,
    mapY: 59,
    elevationFt: 22,
    coastal: true,
    cityDensity: 'high',
    runways: [
      { id: '02L/20R', headingDeg: 23, lengthFt: 13123, widthFt: 197, ilsFreq: '110.90' },
      { id: '02C/20C', headingDeg: 23, lengthFt: 13123, widthFt: 197, ilsFreq: '109.70' },
    ],
    gateCount: 6,
    gates: buildWestApronGates([-154, -94, -34, 26, 86, 146]),
    towerPos: [-218, -255],
    hangarPos: [230, 520],
    fuelFarmPos: [-240, 460],
    weatherDefault: 'cloudy',
    unlockCost: 45000,
    minPilotLevel: 4,
    description:
      'Tropical island aviation hub flanked by shipping straits, rainforest reserves, sea bridges, and futuristic waterfront towers.',
  },
  {
    icao: 'RJTT',
    iata: 'HND',
    name: 'Tokyo Haneda International',
    city: 'Tokyo',
    country: 'Japan',
    region: 'Asia-Pacific',
    biome: 'delhi',
    layoutType: 'single-crosswind',
    lat: 35.5494,
    lon: 139.7798,
    mapX: 85,
    mapY: 39,
    elevationFt: 21,
    coastal: true,
    cityDensity: 'high',
    runways: [
      { id: '34R/16L', headingDeg: 337, lengthFt: 9843, widthFt: 197, ilsFreq: '108.90' },
      { id: '05/23', headingDeg: 52, lengthFt: 8202, widthFt: 197, ilsFreq: '111.75' },
    ],
    gateCount: 4,
    gates: buildWestApronGates([-106, -42, 22, 86]),
    towerPos: [-235, -240],
    hangarPos: [220, 420],
    fuelFarmPos: [230, -340],
    weatherDefault: 'sunny',
    unlockCost: 55000,
    minPilotLevel: 5,
    description:
      'Reclaimed Tokyo Bay runways offering sweeping metropolitan bay bridges and snow-capped volcanic mountain horizons.',
  },
  {
    icao: 'YSSY',
    iata: 'SYD',
    name: 'Sydney Kingsford Smith',
    city: 'Sydney',
    country: 'Australia',
    region: 'Asia-Pacific',
    biome: 'singapore',
    layoutType: 'crossing-x',
    lat: -33.9399,
    lon: 151.1753,
    mapX: 89,
    mapY: 77,
    elevationFt: 21,
    coastal: true,
    cityDensity: 'scenic',
    runways: [
      { id: '34L/16R', headingDeg: 335, lengthFt: 12999, widthFt: 148, ilsFreq: '110.10' },
      { id: '07/25', headingDeg: 64, lengthFt: 8297, widthFt: 148, ilsFreq: '109.90' },
    ],
    gateCount: 5,
    gates: buildWestApronGates([-40, 30, 100, 170, 240]),
    towerPos: [-225, -240],
    hangarPos: [-260, -480],
    fuelFarmPos: [290, 560],
    weatherDefault: 'sunny',
    unlockCost: 60000,
    minPilotLevel: 6,
    description:
      'Harbor-edge Botany Bay runways extending directly over coastal waters, harbor bridges, and emerald hills.',
  },
];

export function getAirportByIcao(icao: string): AirportSpec {
  return AIRPORTS_CATALOG.find((a) => a.icao === icao) ?? AIRPORTS_CATALOG[0];
}

export function getGateSpec(airport: AirportSpec, gateId?: string): GateSpec {
  if (gateId) {
    const match = airport.gates.find((g) => g.id === gateId);
    if (match) return match;
  }
  return airport.gates.find((g) => g.id === 'A4') ?? airport.gates[0];
}

export function calculateRouteDistanceNm(fromIcao: string, toIcao: string): number {
  const a = getAirportByIcao(fromIcao);
  const b = getAirportByIcao(toIcao);
  if (a.icao === b.icao) return 0;

  const R = 3440.065;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c);
}

export function calculateRouteBearingDeg(fromIcao: string, toIcao: string): number {
  const a = getAirportByIcao(fromIcao);
  const b = getAirportByIcao(toIcao);
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return Math.round((brng + 360) % 360);
}

export const INITIAL_CITY_ROUTES: CityRouteSpec[] = [
  {
    id: 'atq-del',
    fromCity: 'Amritsar',
    fromIcao: 'VIAR',
    toCity: 'New Delhi',
    toIcao: 'VIDP',
    tagline: 'Northern India Trunk',
  },
  {
    id: 'del-bom',
    fromCity: 'New Delhi',
    fromIcao: 'VIDP',
    toCity: 'Mumbai',
    toIcao: 'VABB',
    tagline: 'Capital to Financial Hub',
  },
  {
    id: 'bom-goi',
    fromCity: 'Mumbai',
    fromIcao: 'VABB',
    toCity: 'Goa',
    toIcao: 'VOGO',
    tagline: 'Konkan Coastal Run',
  },
  {
    id: 'del-dxb',
    fromCity: 'New Delhi',
    fromIcao: 'VIDP',
    toCity: 'Dubai',
    toIcao: 'OMDB',
    tagline: 'Gulf Express Corridor',
  },
  {
    id: 'dxb-lhr',
    fromCity: 'Dubai',
    fromIcao: 'OMDB',
    toCity: 'London',
    toIcao: 'EGLL',
    tagline: 'Long-Haul Intercontinental',
  },
  {
    id: 'lhr-cdg',
    fromCity: 'London',
    fromIcao: 'EGLL',
    toCity: 'Paris',
    toIcao: 'LFPG',
    tagline: 'Cross-Channel Shuttle',
  },
];

export function getDistinctCities(): string[] {
  return Array.from(new Set(AIRPORTS_CATALOG.map((a) => a.city)));
}

export function getAirportsByCity(city: string): AirportSpec[] {
  return AIRPORTS_CATALOG.filter((a) => a.city === city);
}

export function estimateFlightDurationMin(
  fromIcao: string,
  toIcao: string,
  cruiseSpeedKts: number
): number {
  const distNm = calculateRouteDistanceNm(fromIcao, toIcao);
  if (distNm <= 0) return 15;
  const effectiveSpeed = Math.max(110, cruiseSpeedKts * 0.88);
  return Math.max(18, Math.round((distNm / effectiveSpeed) * 60 + 14));
}

export function formatFlightDuration(totalMin: number): string {
  const mins = Math.max(1, Math.round(totalMin));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m.toString().padStart(2, '0')}m` : `${m}m`;
}

export function formatEtaClock(minutesRemaining: number): string {
  const arrivalMs = Date.now() + Math.max(0, minutesRemaining) * 60_000;
  const d = new Date(arrivalMs);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export function formatLatLon(lat: number, lon: number): string {
  const latStr = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
  return `${latStr}, ${lonStr}`;
}

