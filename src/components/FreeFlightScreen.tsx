import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Compass, PlaneTakeoff, Route } from 'lucide-react';
import { AIRCRAFT_CATALOG, getAircraftById } from '../data/aircraftCatalog';
import {
  calculateRouteDistanceNm,
  estimateFlightDurationMin,
  formatEtaClock,
  formatFlightDuration,
  getAirportsByCity,
  getAirportByIcao,
  getDistinctCities,
  INITIAL_CITY_ROUTES,
} from '../data/worldCatalog';
import {
  getWeatherMeta,
  TIME_PRESETS,
  WEATHER_PRESETS,
} from '../data/weatherCatalog';
import {
  CompletedRouteRecord,
  FlightLaunchConfig,
  FlightStartMode,
  TimeOfDay,
  WeatherPreset,
} from '../types/simulator';

interface FreeFlightScreenProps {
  initialAircraftId: string;
  initialDepartureIcao: string;
  initialArrivalIcao: string;
  initialGateId: string;
  initialTimeOfDay: TimeOfDay;
  initialWeather: WeatherPreset;
  completedRoutes: CompletedRouteRecord[];
  onBack: () => void;
  onLaunch: (config: FlightLaunchConfig) => void;
}

export const FreeFlightScreen: React.FC<FreeFlightScreenProps> = ({
  initialAircraftId,
  initialDepartureIcao,
  initialArrivalIcao,
  initialGateId,
  initialTimeOfDay,
  initialWeather,
  completedRoutes,
  onBack,
  onLaunch,
}) => {
  const [aircraftId, setAircraftId] = useState(initialAircraftId);
  const [departureIcao, setDepartureIcao] = useState(initialDepartureIcao);
  const [arrivalIcao, setArrivalIcao] = useState(initialArrivalIcao);
  const [gateId, setGateId] = useState(initialGateId);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(initialTimeOfDay);
  const [weather, setWeather] = useState<WeatherPreset>(initialWeather);
  const [startMode, setStartMode] = useState<FlightStartMode>('gate');

  const departureAirport = getAirportByIcao(departureIcao);
  const arrivalAirport = getAirportByIcao(arrivalIcao);
  const selectedAircraft = getAircraftById(aircraftId);

  const cities = useMemo(() => getDistinctCities(), []);
  const depCityAirports = useMemo(
    () => getAirportsByCity(departureAirport.city),
    [departureAirport.city]
  );
  const arrCityAirports = useMemo(
    () => getAirportsByCity(arrivalAirport.city),
    [arrivalAirport.city]
  );

  const validGateId = departureAirport.gates.some((g) => g.id === gateId)
    ? gateId
    : departureAirport.gates[0]?.id ?? 'A1';

  const routeDistance = calculateRouteDistanceNm(departureIcao, arrivalIcao);
  const estDurationMin = estimateFlightDurationMin(
    departureIcao,
    arrivalIcao,
    selectedAircraft.cruiseSpeedKts
  );
  const etaClock = formatEtaClock(estDurationMin);

  const handleChangeDeparture = (nextIcao: string) => {
    setDepartureIcao(nextIcao);
    const nextAirport = getAirportByIcao(nextIcao);
    const preferred =
      nextAirport.gates.find((g) => g.id === 'A4') ?? nextAirport.gates[0];
    if (preferred) setGateId(preferred.id);
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#060b14]/92 flex flex-col p-3 sm:p-6 overflow-hidden">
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
              CITY-TO-CITY FLIGHT PLANNER
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Select Departure &amp; Destination City/Airport — aircraft always spawns at Departure
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onLaunch({
              mode: 'free',
              departureIcao,
              arrivalIcao,
              aircraftId,
              timeOfDay,
              weather,
              startMode,
              gateId: validGateId,
            })
          }
          className="min-h-[44px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-lg font-bold tracking-wide flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <PlaneTakeoff className="w-5 h-5" />
          LAUNCH FLIGHT
        </button>
      </div>

      {/* Quick Scheduled City Routes Bar */}
      <div className="pt-3 shrink-0">
        <div className="flex items-center gap-1.5 text-[11px] font-telemetry text-sky-400 font-semibold mb-1.5">
          <Route className="w-3.5 h-3.5" />
          <span>INITIAL FLIGHT ROUTES</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
          {INITIAL_CITY_ROUTES.map((r) => {
            const active = r.fromIcao === departureIcao && r.toIcao === arrivalIcao;
            const done = completedRoutes.some(
              (c) => c.fromIcao === r.fromIcao && c.toIcao === r.toIcao
            );
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  handleChangeDeparture(r.fromIcao);
                  setArrivalIcao(r.toIcao);
                }}
                className={`px-2.5 py-2 rounded-lg border text-left cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-500/20 border-sky-400 text-white'
                    : 'bg-slate-900/90 border-slate-800 hover:border-slate-600 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="truncate">
                    {r.fromCity} → {r.toCity}
                  </span>
                  {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </div>
                <div className="text-[10px] font-telemetry text-slate-400 mt-0.5">
                  {calculateRouteDistanceNm(r.fromIcao, r.toIcao)} NM ·{' '}
                  {formatFlightDuration(
                    estimateFlightDurationMin(r.fromIcao, r.toIcao, selectedAircraft.cruiseSpeedKts)
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Planner Controls */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-3 overflow-y-auto sim-scroll">
        {/* City & Airport Pairs */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Compass className="w-4 h-4 text-sky-400" />
            <span>Departure &amp; Destination Cities</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              <span className="text-emerald-400 font-telemetry text-[10px]">DEPARTURE CITY</span>
              <select
                value={departureAirport.city}
                onChange={(e) => {
                  const list = getAirportsByCity(e.target.value);
                  if (list[0]) handleChangeDeparture(list[0].icao);
                }}
                className="min-h-[40px] px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs"
              >
                {cities.map((city) => (
                  <option key={`dep-${city}`} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-slate-300">
              <span className="text-emerald-400 font-telemetry text-[10px]">DEPARTURE AIRPORT</span>
              <select
                value={departureIcao}
                onChange={(e) => handleChangeDeparture(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs"
              >
                {depCityAirports.map((ap) => (
                  <option key={ap.icao} value={ap.icao}>
                    {ap.icao} ({ap.iata}) · {ap.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              <span className="text-amber-400 font-telemetry text-[10px]">DESTINATION CITY</span>
              <select
                value={arrivalAirport.city}
                onChange={(e) => {
                  const list = getAirportsByCity(e.target.value);
                  if (list[0]) setArrivalIcao(list[0].icao);
                }}
                className="min-h-[40px] px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs"
              >
                {cities.map((city) => (
                  <option key={`arr-${city}`} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-slate-300">
              <span className="text-amber-400 font-telemetry text-[10px]">DESTINATION AIRPORT</span>
              <select
                value={arrivalIcao}
                onChange={(e) => setArrivalIcao(e.target.value)}
                className="min-h-[40px] px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs"
              >
                {arrCityAirports.map((ap) => (
                  <option key={ap.icao} value={ap.icao}>
                    {ap.icao} ({ap.iata}) · {ap.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-auto pt-3 border-t border-slate-800 grid grid-cols-3 gap-2 text-center font-telemetry">
            <div className="bg-slate-950/70 rounded p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">DISTANCE</div>
              <div className="text-xs font-bold text-white mt-0.5">
                {routeDistance.toLocaleString()} NM
              </div>
            </div>
            <div className="bg-slate-950/70 rounded p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">DURATION</div>
              <div className="text-xs font-bold text-sky-400 mt-0.5">
                {formatFlightDuration(estDurationMin)}
              </div>
            </div>
            <div className="bg-slate-950/70 rounded p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">EST. ETA</div>
              <div className="text-xs font-bold text-amber-300 mt-0.5">{etaClock}</div>
            </div>
          </div>
        </div>

        {/* Aircraft, Departure Spawn & Gate Parking Assignment */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
          <div className="text-sm font-semibold text-white">Aircraft &amp; Departure Stand</div>

          <label className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>Select Airliner</span>
            <select
              value={aircraftId}
              onChange={(e) => setAircraftId(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-sm"
            >
              {AIRCRAFT_CATALOG.map((ac) => (
                <option key={ac.id} value={ac.id}>
                  {ac.name} ({ac.category})
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>Departure Airport Spawn Position</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'gate', label: `Gate ${validGateId} (Full Preflight)` },
                  { id: 'runway', label: `Runway (${departureAirport.iata})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStartMode(opt.id)}
                  className={`min-h-[44px] px-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                    startMode === opt.id
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>Assigned Departure Gate ({departureAirport.iata})</span>
            <div className="flex flex-wrap gap-1.5">
              {departureAirport.gates.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGateId(g.id)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-telemetry font-semibold border cursor-pointer transition-colors ${
                    validGateId === g.id
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {g.id}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Atmosphere & Weather */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col gap-3 md:col-span-2 lg:col-span-1">
          <div className="text-sm font-semibold text-white">Dynamic Weather &amp; Time</div>

          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>Time of Day</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {TIME_PRESETS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTimeOfDay(t.id)}
                  className={`min-h-[38px] px-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                    timeOfDay === t.id
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>Weather Condition</span>
            <div className="grid grid-cols-3 gap-1.5">
              {WEATHER_PRESETS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setWeather(w.id)}
                  className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                    weather === w.id
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Visibility & Handling Impact Briefing */}
          <div className="mt-auto bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 font-telemetry text-[10px]">
            <div className="flex items-center justify-between text-sky-400 font-semibold">
              <span>{getWeatherMeta(weather).label.toUpperCase()} BRIEFING</span>
              <span className="text-amber-300">{getWeatherMeta(weather).windRange}</span>
            </div>
            <div className="text-slate-300 mt-1">
              Visibility: <span className="text-white">{getWeatherMeta(weather).visibilityText}</span>
            </div>
            <div className="text-slate-400 mt-0.5">
              {getWeatherMeta(weather).handlingEffect}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
