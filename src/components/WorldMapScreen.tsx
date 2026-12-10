import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Fuel,
  MapPin,
  Navigation,
  PlaneTakeoff,
  Route,
} from 'lucide-react';
import {
  AIRPORTS_CATALOG,
  calculateRouteBearingDeg,
  calculateRouteDistanceNm,
  estimateFlightDurationMin,
  formatEtaClock,
  formatFlightDuration,
  getAirportsByCity,
  getAirportByIcao,
  getDistinctCities,
  INITIAL_CITY_ROUTES,
} from '../data/worldCatalog';
import { AircraftSpec, AirportSpec, CompletedRouteRecord } from '../types/simulator';

interface WorldMapScreenProps {
  departureIcao: string;
  arrivalIcao: string;
  selectedAircraft: AircraftSpec;
  completedRoutes: CompletedRouteRecord[];
  unlockedAirportIds: string[];
  onSelectDeparture: (icao: string) => void;
  onSelectArrival: (icao: string) => void;
  onLaunchRoute: () => void;
  onBack: () => void;
}

export const WorldMapScreen: React.FC<WorldMapScreenProps> = ({
  departureIcao,
  arrivalIcao,
  selectedAircraft,
  completedRoutes,
  unlockedAirportIds,
  onSelectDeparture,
  onSelectArrival,
  onLaunchRoute,
  onBack,
}) => {
  const [focusedIcao, setFocusedIcao] = useState(departureIcao);
  const focused: AirportSpec = getAirportByIcao(focusedIcao);
  const dep = getAirportByIcao(departureIcao);
  const arr = getAirportByIcao(arrivalIcao);

  const cities = useMemo(() => getDistinctCities(), []);
  const depCityAirports = useMemo(() => getAirportsByCity(dep.city), [dep.city]);
  const arrCityAirports = useMemo(() => getAirportsByCity(arr.city), [arr.city]);

  const distNm = calculateRouteDistanceNm(departureIcao, arrivalIcao);
  const distKm = Math.round(distNm * 1.852);
  const bearingDeg = calculateRouteBearingDeg(departureIcao, arrivalIcao);
  const estMin = estimateFlightDurationMin(departureIcao, arrivalIcao, selectedAircraft.cruiseSpeedKts);
  const etaStr = formatEtaClock(estMin);

  const fuelCapacityLiters = selectedAircraft.fuelCapacityLiters;
  const estFuelUsedLiters = Math.min(
    fuelCapacityLiters,
    Math.round(selectedAircraft.fuelBurnKgPerSec * (estMin * 60) * 1.25)
  );
  const remainingFuelPctEst = Math.max(
    12,
    Math.round(((fuelCapacityLiters - estFuelUsedLiters * 0.45) / fuelCapacityLiters) * 100)
  );

  // Midpoint for curved SVG great-circle arc
  const buildArcPath = (a: AirportSpec, b: AirportSpec) => {
    const mx = (a.mapX + b.mapX) / 2;
    const my = Math.min(a.mapY, b.mapY) - Math.abs(a.mapX - b.mapX) * 0.16 - 4;
    return `M ${a.mapX} ${a.mapY} Q ${mx} ${my} ${b.mapX} ${b.mapY}`;
  };

  const completedMap = useMemo(() => {
    const map = new Map<string, CompletedRouteRecord>();
    for (const r of completedRoutes) {
      map.set(`${r.fromIcao}-${r.toIcao}`, r);
    }
    return map;
  }, [completedRoutes]);

  const handleCitySelect = (type: 'dep' | 'arr', city: string) => {
    const list = getAirportsByCity(city);
    if (list.length === 0) return;
    setFocusedIcao(list[0].icao);
    if (type === 'dep') {
      onSelectDeparture(list[0].icao);
    } else {
      onSelectArrival(list[0].icao);
    }
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#060b14]/94 flex flex-col p-3 sm:p-5 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Main Menu
          </button>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white leading-none">
              CITY-TO-CITY WORLD ROUTE MAP
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {AIRPORTS_CATALOG.length} International Hubs · Select City &amp; Airport Route ·{' '}
              <span className="text-emerald-400 font-telemetry">
                {completedRoutes.length} Completed Routes Saved
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLaunchRoute}
          className="min-h-[44px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-lg font-bold tracking-wide flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <PlaneTakeoff className="w-5 h-5" />
          START FLIGHT ({dep.iata})
        </button>
      </div>

      {/* Main Content Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 pt-3 overflow-hidden">
        {/* Left: Interactive Vector World Map + 6 Scheduled Route Network */}
        <div className="lg:col-span-7 flex flex-col gap-3 min-h-0">
          <div className="flex-1 min-h-0 bg-[#081220] border border-slate-800 rounded-xl relative overflow-hidden flex items-center justify-center">
            <svg
              viewBox="0 0 100 90"
              className="w-full h-full max-h-full"
              preserveAspectRatio="xMidYMid meet"
            >
              {/* Graticule Grid */}
              {[15, 30, 45, 60, 75].map((y) => (
                <line
                  key={`lat-${y}`}
                  x1="0"
                  y1={y}
                  x2="100"
                  y2={y}
                  stroke="rgba(148,163,184,0.1)"
                  strokeWidth="0.2"
                />
              ))}
              {[20, 40, 60, 80].map((x) => (
                <line
                  key={`lon-${x}`}
                  x1={x}
                  y1="0"
                  x2={x}
                  y2="90"
                  stroke="rgba(148,163,184,0.1)"
                  strokeWidth="0.2"
                />
              ))}

              {/* Stylized Continental Silhouettes */}
              <g fill="#16253b" stroke="#243a59" strokeWidth="0.35">
                <path d="M8,22 L28,16 L34,27 L27,42 L19,48 L11,36 Z" />
                <path d="M24,52 L35,54 L38,68 L30,83 L25,74 L22,60 Z" />
                <path d="M43,20 L57,18 L60,33 L49,36 L42,31 Z" />
                <path d="M43,40 L57,41 L61,58 L52,76 L45,65 L40,49 Z" />
                <path d="M58,18 L88,20 L91,42 L80,58 L74,50 L70,56 L66,46 L60,40 Z" />
                <path d="M78,67 L92,66 L94,79 L82,81 L77,74 Z" />
              </g>

              {/* Initial City-to-City Scheduled Route Network Lines */}
              {INITIAL_CITY_ROUTES.map((route) => {
                const ra = getAirportByIcao(route.fromIcao);
                const rb = getAirportByIcao(route.toIcao);
                const isSelected = route.fromIcao === departureIcao && route.toIcao === arrivalIcao;
                const isDone = completedMap.has(`${route.fromIcao}-${route.toIcao}`);
                if (isSelected) return null;
                return (
                  <path
                    key={route.id}
                    d={buildArcPath(ra, rb)}
                    fill="none"
                    stroke={isDone ? 'rgba(52, 211, 153, 0.55)' : 'rgba(148, 163, 184, 0.35)'}
                    strokeWidth="0.45"
                    strokeDasharray="1.2 1.0"
                    className="cursor-pointer"
                    onClick={() => {
                      onSelectDeparture(route.fromIcao);
                      onSelectArrival(route.toIcao);
                      setFocusedIcao(route.toIcao);
                    }}
                  />
                );
              })}

              {/* Active Great-Circle Selected Flight Route */}
              {dep.icao !== arr.icao && (
                <path
                  d={buildArcPath(dep, arr)}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="0.9"
                  strokeDasharray="2.0 1.0"
                />
              )}

              {/* Airport Markers */}
              {AIRPORTS_CATALOG.map((ap) => {
                const isDep = ap.icao === departureIcao;
                const isArr = ap.icao === arrivalIcao;
                const isFocus = ap.icao === focusedIcao;
                const fill = isDep
                  ? '#22c55e'
                  : isArr
                    ? '#f59e0b'
                    : isFocus
                      ? '#38bdf8'
                      : '#94a3b8';

                return (
                  <g
                    key={ap.icao}
                    className="cursor-pointer"
                    onClick={() => setFocusedIcao(ap.icao)}
                  >
                    {(isDep || isArr) && (
                      <circle
                        cx={ap.mapX}
                        cy={ap.mapY}
                        r={2.8}
                        fill={fill}
                        opacity={0.22}
                      />
                    )}
                    <circle
                      cx={ap.mapX}
                      cy={ap.mapY}
                      r={isFocus || isDep || isArr ? 1.85 : 1.35}
                      fill={fill}
                      stroke="#060b14"
                      strokeWidth="0.4"
                    />
                    <text
                      x={ap.mapX}
                      y={ap.mapY - 2.4}
                      textAnchor="middle"
                      fill={isDep ? '#86efac' : isArr ? '#fde68a' : '#e2e8f0'}
                      fontSize="2.2"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="600"
                    >
                      {ap.iata}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Bottom Active Route Telemetry Ribbon */}
            <div className="absolute bottom-2.5 left-2.5 right-2.5 bg-[#09111e]/92 border border-slate-700/75 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-telemetry">
              <div className="flex items-center gap-2 text-slate-100">
                <span className="text-emerald-400 font-semibold">
                  {dep.city} ({dep.iata})
                </span>
                <span aria-hidden="true">→</span>
                <span className="text-amber-400 font-semibold">
                  {arr.city} ({arr.iata})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-slate-300 text-[11px]">
                <span>{distNm.toLocaleString()} NM ({distKm.toLocaleString()} km)</span>
                <span>ETE {formatFlightDuration(estMin)}</span>
                <span>ETA {etaStr}</span>
                <span>HDG {bearingDeg.toString().padStart(3, '0')}°</span>
              </div>
            </div>
          </div>

          {/* 6 Initial Flight Routes Quick-Select Bar */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 shrink-0">
            <div className="flex items-center justify-between text-[11px] font-telemetry text-slate-400 mb-2 px-1">
              <span className="flex items-center gap-1.5 text-sky-400 font-semibold">
                <Route className="w-3.5 h-3.5" />
                SCHEDULED CITY-TO-CITY ROUTES
              </span>
              <span>Tap any route to load departure &amp; destination</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {INITIAL_CITY_ROUTES.map((route) => {
                const active = route.fromIcao === departureIcao && route.toIcao === arrivalIcao;
                const rDist = calculateRouteDistanceNm(route.fromIcao, route.toIcao);
                const rDur = estimateFlightDurationMin(
                  route.fromIcao,
                  route.toIcao,
                  selectedAircraft.cruiseSpeedKts
                );
                const done = completedMap.get(`${route.fromIcao}-${route.toIcao}`);

                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => {
                      onSelectDeparture(route.fromIcao);
                      onSelectArrival(route.toIcao);
                      setFocusedIcao(route.fromIcao);
                    }}
                    className={`text-left px-2.5 py-2 rounded-lg border cursor-pointer transition-colors ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-slate-950/80 border-slate-800 hover:border-slate-600 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                      <span className="truncate">
                        {route.fromCity} → {route.toCity}
                      </span>
                      {done && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-[10px] font-telemetry text-slate-400 mt-0.5 flex items-center justify-between">
                      <span>{rDist.toLocaleString()} NM</span>
                      <span>{formatFlightDuration(rDur)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: City & Airport Selectors + Flight Plan Briefing + Airport Inspector */}
        <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col gap-3 overflow-y-auto sim-scroll">
          {/* Departure City -> Airport & Destination City -> Airport */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-slate-950/75 border border-emerald-500/30 rounded-lg p-2.5 flex flex-col gap-1.5">
              <div className="text-[10px] font-telemetry text-emerald-400 font-semibold">
                DEPARTURE CITY
              </div>
              <select
                value={dep.city}
                onChange={(e) => handleCitySelect('dep', e.target.value)}
                className="min-h-[36px] px-2 rounded bg-slate-900 border border-slate-700 text-slate-100 text-xs"
              >
                {cities.map((c) => (
                  <option key={`dep-c-${c}`} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="text-[10px] font-telemetry text-slate-400 mt-0.5">
                DEPARTURE AIRPORT
              </div>
              <select
                value={departureIcao}
                onChange={(e) => {
                  onSelectDeparture(e.target.value);
                  setFocusedIcao(e.target.value);
                }}
                className="min-h-[36px] px-2 rounded bg-slate-900 border border-slate-700 text-white text-xs font-medium"
              >
                {depCityAirports.map((ap) => (
                  <option key={`dep-ap-${ap.icao}`} value={ap.icao}>
                    {ap.icao} ({ap.iata}) · {ap.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-slate-950/75 border border-amber-500/30 rounded-lg p-2.5 flex flex-col gap-1.5">
              <div className="text-[10px] font-telemetry text-amber-400 font-semibold">
                DESTINATION CITY
              </div>
              <select
                value={arr.city}
                onChange={(e) => handleCitySelect('arr', e.target.value)}
                className="min-h-[36px] px-2 rounded bg-slate-900 border border-slate-700 text-slate-100 text-xs"
              >
                {cities.map((c) => (
                  <option key={`arr-c-${c}`} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="text-[10px] font-telemetry text-slate-400 mt-0.5">
                DESTINATION AIRPORT
              </div>
              <select
                value={arrivalIcao}
                onChange={(e) => {
                  onSelectArrival(e.target.value);
                  setFocusedIcao(e.target.value);
                }}
                className="min-h-[36px] px-2 rounded bg-slate-900 border border-slate-700 text-white text-xs font-medium"
              >
                {arrCityAirports.map((ap) => (
                  <option key={`arr-ap-${ap.icao}`} value={ap.icao}>
                    {ap.icao} ({ap.iata}) · {ap.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Flight Dispatch Summary (Route, Distance, Est. Duration, Fuel, ETA) */}
          <div className="bg-[#081220] border border-slate-800 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 font-telemetry text-center">
            <div>
              <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                <MapPin className="w-3 h-3 text-sky-400" />
                DISTANCE
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                {distNm.toLocaleString()} NM
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                <Clock className="w-3 h-3 text-sky-400" />
                DURATION
              </div>
              <div className="text-sm font-bold text-sky-400 mt-0.5">
                {formatFlightDuration(estMin)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                <Clock className="w-3 h-3 text-amber-400" />
                EST. ARRIVAL
              </div>
              <div className="text-sm font-bold text-amber-300 mt-0.5">{etaStr}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
                <Fuel className="w-3 h-3 text-emerald-400" />
                EST. FUEL REM
              </div>
              <div className="text-sm font-bold text-emerald-400 mt-0.5">
                {remainingFuelPctEst}%
              </div>
            </div>
          </div>

          {/* Focused Airport Marker Inspection */}
          <div className="pt-2 border-t border-slate-800 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-xs font-telemetry text-sky-400">
                <span>
                  {focused.icao} / {focused.iata}
                </span>
                <span
                  className={
                    unlockedAirportIds.includes(focused.icao)
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }
                >
                  {unlockedAirportIds.includes(focused.icao)
                    ? `${focused.region} · Career Unlocked`
                    : `${focused.region} · Sandbox Open`}
                </span>
              </div>
              <h3 className="font-display text-xl font-bold text-white mt-0.5">
                {focused.name}
              </h3>
              <div className="text-xs text-slate-400">
                {focused.city}, {focused.country} · Elev {focused.elevationFt.toLocaleString()} ft
              </div>

              <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                {focused.description}
              </p>

              <div className="mt-3 flex flex-col gap-1">
                {focused.runways.map((rwy) => (
                  <div
                    key={rwy.id}
                    className="flex items-center justify-between text-xs font-telemetry bg-slate-950/70 px-3 py-1.5 rounded border border-slate-800"
                  >
                    <span className="text-white font-semibold">RWY {rwy.id}</span>
                    <span className="text-slate-400">
                      {rwy.lengthFt.toLocaleString()} ft · ILS {rwy.ilsFreq}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-800 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSelectDeparture(focused.icao)}
                className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer border ${
                  departureIcao === focused.icao
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-slate-950 border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                Set Departure
              </button>
              <button
                type="button"
                onClick={() => onSelectArrival(focused.icao)}
                className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer border ${
                  arrivalIcao === focused.icao
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-slate-950 border-slate-700 text-slate-200 hover:border-slate-500'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                Set Destination
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
