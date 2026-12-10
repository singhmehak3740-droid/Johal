import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Fuel,
  Gauge,
  MapPin,
  Navigation,
  Power,
  Radio,
  Route,
} from 'lucide-react';
import {
  formatEtaClock,
  formatFlightDuration,
  formatLatLon,
} from '../data/worldCatalog';
import { AircraftSpec, AirportSpec, FlightTelemetry } from '../types/simulator';

interface CockpitInstrumentPanelProps {
  telemetry: FlightTelemetry;
  aircraft: AircraftSpec;
  departure: AirportSpec;
  arrival: AirportSpec;
  unitSystem: 'aviation' | 'metric';
  onToggleEngines: () => void;
  onToggleGear: () => void;
  onCycleFlaps: () => void;
  onToggleBrakes: () => void;
  onToggleAirBrakes: () => void;
  onToggleAutopilot: () => void;
  onOpenFlightMap: () => void;
}

export const CockpitInstrumentPanel: React.FC<CockpitInstrumentPanelProps> = ({
  telemetry,
  aircraft,
  departure,
  arrival,
  unitSystem,
  onToggleEngines,
  onToggleGear,
  onCycleFlaps,
  onToggleBrakes,
  onToggleAirBrakes,
  onToggleAutopilot,
  onOpenFlightMap,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const ops = telemetry.flightOps;

  // Derived instrument angles directly from real physics telemetry
  const maxDialKts = Math.max(200, Math.ceil(aircraft.maxSpeedKts / 50) * 50);
  const iasFrac = Math.max(0, Math.min(1, telemetry.airspeedKts / maxDialKts));
  const iasNeedleDeg = -130 + iasFrac * 260;

  const altThousandsHandDeg = ((telemetry.altitudeFt % 10000) / 10000) * 360;
  const altHundredsHandDeg = ((telemetry.altitudeFt % 1000) / 1000) * 360;

  const vsClamped = Math.max(-3000, Math.min(3000, telemetry.verticalSpeedFpm));
  const vsNeedleDeg = (vsClamped / 3000) * 115; // 0 deg points right (vertical zero line rotated -90 so 0 FPM = 9 o'clock)

  const hdgDelta = ((telemetry.bearingToDestDeg - telemetry.headingDeg + 540) % 360) - 180;
  const n1RpmPct = telemetry.enginesRunning
    ? Math.round(24 + (telemetry.throttlePct / 100) * 76)
    : 0;
  const rpmNeedleDeg = -120 + (n1RpmPct / 100) * 240;

  const fuelNeedleDeg = -120 + (telemetry.fuelPct / 100) * 240;

  const speedDisplay =
    unitSystem === 'metric'
      ? `${Math.round(telemetry.airspeedKts * 1.852)} KM/H`
      : `${telemetry.airspeedKts} KTS`;

  const altDisplay =
    unitSystem === 'metric'
      ? `${Math.round(telemetry.altitudeFt * 0.3048).toLocaleString()} M`
      : `${telemetry.altitudeFt.toLocaleString()} FT`;

  if (collapsed) {
    return (
      <div className="pointer-events-auto fixed bottom-40 sm:bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-[#060e1a]/92 border border-sky-500/50 rounded-lg px-3 py-1.5 shadow-xl font-telemetry text-[10px]">
        <span className="text-sky-400 font-bold">COCKPIT DECK</span>
        <span className="text-slate-200">{speedDisplay}</span>
        <span className="text-emerald-300">{altDisplay}</span>
        <span className="text-slate-300">HDG {String(telemetry.headingDeg).padStart(3, '0')}°</span>
        <span className="text-amber-300">N1 {n1RpmPct}%</span>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400 text-sky-200 hover:bg-sky-500/35 flex items-center gap-1 cursor-pointer"
        >
          <span>EXPAND</span>
          <ChevronUp className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto fixed bottom-44 sm:bottom-2 left-1/2 -translate-x-1/2 z-20 flex flex-col w-[calc(100vw-16px)] sm:w-[min(600px,calc(100vw-308px))] md:w-[min(660px,calc(100vw-340px))] bg-[#060d18]/94 border border-slate-700/90 rounded-xl shadow-2xl overflow-hidden">
      {/* Compact Glare-Shield Annunciator & Master Caution Header */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-1 bg-[#0b1526] border-b border-slate-800 font-telemetry text-[10px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-sky-400 font-bold tracking-wider truncate">
            {aircraft.icaoCode} FLIGHT DECK
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
              telemetry.stallWarning || telemetry.overspeedWarning
                ? 'bg-rose-600 text-white'
                : !telemetry.enginesRunning
                  ? 'bg-amber-600 text-slate-950'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
            }`}
          >
            {telemetry.stallWarning
              ? 'STALL'
              : telemetry.overspeedWarning
                ? 'OVSPD'
                : !telemetry.enginesRunning
                  ? 'ENG OFF'
                  : telemetry.phase.replace('_', ' ')}
          </span>
        </div>

        {/* Interactive Glare-Shield Quick Switches */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleAutopilot}
            className={`px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
              telemetry.autopilotHold
                ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            A/P {telemetry.autopilotHold ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={onToggleBrakes}
            className={`px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
              telemetry.brakesOn
                ? 'bg-rose-500/30 border-rose-400 text-rose-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            PRK {telemetry.brakesOn ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={onToggleAirBrakes}
            className={`px-1.5 py-0.5 rounded border text-[9px] font-bold cursor-pointer ${
              telemetry.airBrakesOn
                ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            SPDBRK
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center gap-0.5 cursor-pointer"
            title="Collapse Cockpit Panel"
          >
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Main 6-Column Interactive Instrument Deck (All 12 Live Simulation Gauges) */}
      <div className="grid grid-cols-6 gap-1.5 p-2 font-telemetry">
        {/* 1. Airspeed Indicator */}
        <div className="bg-[#091220] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center justify-between">
          <span className="text-[8px] text-slate-400 tracking-wider">AIRSPEED</span>
          <svg viewBox="0 0 64 64" className="w-11 h-11">
            <circle cx="32" cy="32" r="27" fill="#040812" stroke="#334155" strokeWidth="2" />
            {/* Operating Arc */}
            <circle
              cx="32"
              cy="32"
              r="22"
              fill="none"
              stroke="#22c55e"
              strokeWidth="3"
              strokeDasharray="78 140"
              transform="rotate(140 32 32)"
            />
            <circle
              cx="32"
              cy="32"
              r="22"
              fill="none"
              stroke="#ef4444"
              strokeWidth="3"
              strokeDasharray="18 140"
              transform="rotate(42 32 32)"
            />
            {/* Airspeed Needle */}
            <g transform={`rotate(${iasNeedleDeg} 32 32)`}>
              <line x1="32" y1="34" x2="32" y2="10" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
            </g>
            <circle cx="32" cy="32" r="3" fill="#38bdf8" />
          </svg>
          <div className="text-center leading-tight">
            <div className="text-[10px] font-bold text-white">{speedDisplay}</div>
            <div className="text-[8px] text-slate-400">GS {telemetry.groundSpeedKts} KT</div>
          </div>
        </div>

        {/* 2. Artificial Horizon (Attitude Indicator) */}
        <div className="bg-[#091220] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center justify-between">
          <span className="text-[8px] text-slate-400 tracking-wider">HORIZON</span>
          <div className="relative w-12 h-11 rounded-md border border-slate-700 overflow-hidden bg-sky-700">
            <div
              className="absolute -inset-6 flex flex-col items-center justify-center"
              style={{
                transform: `rotate(${-telemetry.rollDeg}deg) translateY(${Math.max(
                  -14,
                  Math.min(14, telemetry.pitchDeg * 0.65)
                )}px)`,
              }}
            >
              <div className="w-full h-1/2 bg-sky-600" />
              <div className="w-full h-0.5 bg-white" />
              <div className="w-full h-1/2 bg-amber-900" />
            </div>
            {/* Pitch Reference Bars */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-7 h-0.5 flex justify-between">
                <span className="w-2.5 h-0.5 bg-amber-300" />
                <span className="w-2.5 h-0.5 bg-amber-300" />
              </div>
              <div className="absolute w-1.5 h-1.5 rounded-full bg-amber-400" />
            </div>
          </div>
          <div className="text-center leading-tight">
            <div className="text-[9px] font-bold text-sky-300">
              P {telemetry.pitchDeg > 0 ? `+${telemetry.pitchDeg}` : telemetry.pitchDeg}°
            </div>
            <div className="text-[8px] text-slate-400">R {telemetry.rollDeg}°</div>
          </div>
        </div>

        {/* 3. Altimeter */}
        <div className="bg-[#091220] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center justify-between">
          <span className="text-[8px] text-slate-400 tracking-wider">ALTIMETER</span>
          <svg viewBox="0 0 64 64" className="w-11 h-11">
            <circle cx="32" cy="32" r="27" fill="#040812" stroke="#334155" strokeWidth="2" />
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <line
                key={n}
                x1="32"
                y1="7"
                x2="32"
                y2="11"
                stroke="#64748b"
                strokeWidth="1.2"
                transform={`rotate(${n * 36} 32 32)`}
              />
            ))}
            {/* Thousands Hand */}
            <g transform={`rotate(${altThousandsHandDeg} 32 32)`}>
              <line x1="32" y1="32" x2="32" y2="17" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
            </g>
            {/* Hundreds Hand */}
            <g transform={`rotate(${altHundredsHandDeg} 32 32)`}>
              <line x1="32" y1="34" x2="32" y2="10" stroke="#f8fafc" strokeWidth="1.6" strokeLinecap="round" />
            </g>
            <circle cx="32" cy="32" r="2.8" fill="#f8fafc" />
          </svg>
          <div className="text-center leading-tight">
            <div className="text-[10px] font-bold text-white">{altDisplay}</div>
            <div className="text-[8px] text-emerald-400">AGL {telemetry.aglFt} FT</div>
          </div>
        </div>

        {/* 4 & 5. Rotating Magnetic Compass + Heading Indicator */}
        <div className="bg-[#091220] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center justify-between">
          <span className="text-[8px] text-slate-400 tracking-wider">COMPASS / HDG</span>
          <svg viewBox="0 0 64 64" className="w-11 h-11">
            <circle cx="32" cy="32" r="27" fill="#040812" stroke="#334155" strokeWidth="2" />
            {/* Rotating Rose Card */}
            <g transform={`rotate(${-telemetry.headingDeg} 32 32)`}>
              <text x="32" y="13" fill="#ef4444" fontSize="7" fontWeight="bold" textAnchor="middle">
                N
              </text>
              <text x="53" y="34" fill="#94a3b8" fontSize="6" textAnchor="middle">
                E
              </text>
              <text x="32" y="57" fill="#94a3b8" fontSize="6" textAnchor="middle">
                S
              </text>
              <text x="11" y="34" fill="#94a3b8" fontSize="6" textAnchor="middle">
                W
              </text>
              {/* Destination Bearing Bug on Rose */}
              <g transform={`rotate(${telemetry.bearingToDestDeg} 32 32)`}>
                <polygon points="32,6 29,11 35,11" fill="#e879f9" />
              </g>
            </g>
            {/* Fixed Nose Symbol */}
            <polygon points="32,24 28,36 36,36" fill="#facc15" />
          </svg>
          <div className="text-center leading-tight">
            <div className="text-[10px] font-bold text-white">
              HDG {String(telemetry.headingDeg).padStart(3, '0')}°
            </div>
            <div className="text-[8px] text-fuchsia-300">
              BRG {String(telemetry.bearingToDestDeg).padStart(3, '0')}° ({hdgDelta > 0 ? `+${Math.round(hdgDelta)}` : Math.round(hdgDelta)}°)
            </div>
          </div>
        </div>

        {/* 6. Vertical Speed Indicator (VSI) */}
        <div className="bg-[#091220] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center justify-between">
          <span className="text-[8px] text-slate-400 tracking-wider">VERT SPEED</span>
          <svg viewBox="0 0 64 64" className="w-11 h-11">
            <circle cx="32" cy="32" r="27" fill="#040812" stroke="#334155" strokeWidth="2" />
            <text x="20" y="18" fill="#4ade80" fontSize="6" fontWeight="bold">
              UP
            </text>
            <text x="20" y="52" fill="#f59e0b" fontSize="6" fontWeight="bold">
              DN
            </text>
            <line x1="7" y1="32" x2="15" y2="32" stroke="#64748b" strokeWidth="1.5" />
            {/* Needle zero at left (9 o'clock = -90 deg from top) */}
            <g transform={`rotate(${-90 + vsNeedleDeg} 32 32)`}>
              <line
                x1="32"
                y1="32"
                x2="32"
                y2="11"
                stroke={telemetry.verticalSpeedFpm >= 0 ? '#4ade80' : '#fbbf24'}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
            <circle cx="32" cy="32" r="3" fill="#e2e8f0" />
          </svg>
          <div className="text-center leading-tight">
            <div
              className={`text-[10px] font-bold ${
                telemetry.verticalSpeedFpm >= 0 ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {telemetry.verticalSpeedFpm >= 0 ? `+${telemetry.verticalSpeedFpm}` : telemetry.verticalSpeedFpm}
            </div>
            <div className="text-[8px] text-slate-400">FPM</div>
          </div>
        </div>

        {/* 7 & 8. Fuel Gauge + Interactive Engine N1 RPM */}
        <div className="bg-[#091220] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center justify-between">
          <div className="flex items-center gap-1 text-[8px] text-slate-400">
            <Gauge className="w-2.5 h-2.5 text-emerald-400" />
            <span>RPM / FUEL</span>
          </div>
          <div className="flex items-center gap-1">
            {/* Engine RPM Dial */}
            <svg viewBox="0 0 40 40" className="w-8 h-8">
              <circle cx="20" cy="20" r="16" fill="#040812" stroke="#334155" strokeWidth="1.5" />
              <g transform={`rotate(${rpmNeedleDeg} 20 20)`}>
                <line
                  x1="20"
                  y1="20"
                  x2="20"
                  y2="7"
                  stroke={telemetry.enginesRunning ? '#22c55e' : '#ef4444'}
                  strokeWidth="2"
                />
              </g>
              <circle cx="20" cy="20" r="2.2" fill="#e2e8f0" />
            </svg>
            {/* Fuel Dial */}
            <svg viewBox="0 0 40 40" className="w-8 h-8">
              <circle cx="20" cy="20" r="16" fill="#040812" stroke="#334155" strokeWidth="1.5" />
              <g transform={`rotate(${fuelNeedleDeg} 20 20)`}>
                <line
                  x1="20"
                  y1="20"
                  x2="20"
                  y2="7"
                  stroke={telemetry.fuelPct < 20 ? '#ef4444' : '#38bdf8'}
                  strokeWidth="2"
                />
              </g>
              <circle cx="20" cy="20" r="2.2" fill="#e2e8f0" />
            </svg>
          </div>
          <button
            type="button"
            onClick={onToggleEngines}
            className={`w-full px-1 py-0.5 rounded text-[8px] font-bold border flex items-center justify-center gap-0.5 cursor-pointer ${
              telemetry.enginesRunning
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-rose-500/25 border-rose-400 text-rose-200'
            }`}
            title="Toggle Engine Ignition"
          >
            <Power className="w-2.5 h-2.5" />
            <span>N1 {n1RpmPct}% · {telemetry.fuelPct}%</span>
          </button>
        </div>

        {/* Bottom Sub-Deck Row: 9. Flaps + 10. Gear + 11. GPS Navigation + 12. Flight Route Display */}
        {/* 9. Interactive Flaps Indicator */}
        <button
          type="button"
          onClick={onCycleFlaps}
          className="col-span-1 bg-[#091220] hover:bg-slate-800/90 border border-slate-700/80 rounded-lg p-1.5 flex flex-col justify-between text-left cursor-pointer"
          title="Click to cycle Flaps detent"
        >
          <span className="text-[8px] text-slate-400">FLAPS STEP</span>
          <div className="flex items-center justify-between gap-1 my-0.5">
            {/* Wing + Flap graphic */}
            <svg viewBox="0 0 44 18" className="w-9 h-4">
              <polygon points="4,8 26,6 28,10 6,10" fill="#94a3b8" />
              <g transform={`rotate(${telemetry.flapsDeg} 27 8)`}>
                <rect x="27" y="7" width="13" height="3.2" rx="1" fill="#38bdf8" />
              </g>
            </svg>
            <span className="text-xs font-bold text-sky-400">{telemetry.flapsDeg}°</span>
          </div>
          <div className="grid grid-cols-4 gap-0.5">
            {[0, 10, 20, 30].map((deg) => (
              <span
                key={deg}
                className={`h-1 rounded-full ${
                  telemetry.flapsDeg >= deg && telemetry.flapsDeg > 0
                    ? 'bg-sky-400'
                    : telemetry.flapsDeg === 0 && deg === 0
                      ? 'bg-emerald-400'
                      : 'bg-slate-700'
                }`}
              />
            ))}
          </div>
        </button>

        {/* 10. Interactive Landing Gear Indicator (3 Greens) */}
        <button
          type="button"
          onClick={onToggleGear}
          className="col-span-1 bg-[#091220] hover:bg-slate-800/90 border border-slate-700/80 rounded-lg p-1.5 flex flex-col justify-between text-left cursor-pointer"
          title="Click to toggle Landing Gear"
        >
          <div className="flex items-center justify-between text-[8px]">
            <span className="text-slate-400">LDG GEAR</span>
            <span className={telemetry.gearDown ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
              {telemetry.gearDown ? 'DOWN' : 'UP'}
            </span>
          </div>
          <div className="flex items-center justify-around my-0.5">
            {['N', 'L', 'R'].map((w) => (
              <span
                key={w}
                className={`w-4 h-3.5 rounded text-[8px] font-bold flex items-center justify-center border ${
                  telemetry.gearDown
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-300'
                    : 'bg-slate-900 border-slate-700 text-slate-500'
                }`}
              >
                {w}
              </span>
            ))}
          </div>
          <div className="text-[8px] text-slate-400 flex items-center justify-between">
            <span>{telemetry.brakesOn ? 'BRK SET' : 'BRK REL'}</span>
            <Fuel className="w-2.5 h-2.5 text-sky-400" />
          </div>
        </button>

        {/* 11. GPS Navigation + ILS Precision Receiver */}
        <div className="col-span-2 bg-[#091220] border border-slate-800 rounded-lg px-2 py-1.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[8px]">
            <span className="text-sky-400 font-bold flex items-center gap-1">
              <Navigation className="w-2.5 h-2.5" />
              GPS NAV · {telemetry.worldZone}
            </span>
            <span className="text-slate-300">
              {ops ? `RWY ${ops.arrivalRunwayId}` : arrival.iata}
            </span>
          </div>
          <div className="text-[9px] text-slate-200 truncate">
            {formatLatLon(telemetry.currentLat, telemetry.currentLon)}
          </div>
          {ops && (ops.opsPhase === 'APPROACH' || ops.distToArrivalThresholdNm < 12) ? (
            <div className="flex items-center justify-between text-[8px] text-emerald-300 bg-emerald-950/50 border border-emerald-500/30 rounded px-1.5 py-0.5">
              <span className="flex items-center gap-1">
                <Radio className="w-2.5 h-2.5" />
                ILS LOC {Math.abs(Math.round(ops.localizerDeviationM))}M
                {ops.localizerDeviationM > 2 ? 'R' : ops.localizerDeviationM < -2 ? 'L' : 'C'}
              </span>
              <span>
                G/S {ops.glideslopeDeviationFt > 0 ? `+${ops.glideslopeDeviationFt}` : ops.glideslopeDeviationFt}FT
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between text-[8px] text-slate-400">
              <span className="flex items-center gap-0.5">
                <Compass className="w-2.5 h-2.5 text-sky-400" />
                BRG {String(telemetry.bearingToDestDeg).padStart(3, '0')}°
              </span>
              <span>
                <MapPin className="w-2.5 h-2.5 inline text-amber-400 mr-0.5" />
                {telemetry.distanceToDestNm} NM RWY
              </span>
            </div>
          )}
        </div>

        {/* 12. Flight Route Display (Interactive FMS Strip -> Opens Map) */}
        <button
          type="button"
          onClick={onOpenFlightMap}
          className="col-span-2 bg-[#091220] hover:bg-slate-800/80 border border-slate-800 rounded-lg px-2 py-1.5 flex flex-col justify-between text-left cursor-pointer"
          title="Open Tactical Route Map"
        >
          <div className="flex items-center justify-between text-[8px]">
            <span className="text-sky-400 font-bold flex items-center gap-1">
              <Route className="w-2.5 h-2.5" />
              {departure.iata} → {arrival.iata}
            </span>
            <span className="text-emerald-400 font-bold">{telemetry.routeProgressPct}%</span>
          </div>
          {/* Route Progress Corridor Bar */}
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden my-0.5">
            <div
              className="h-full bg-sky-400"
              style={{ width: `${Math.max(2, telemetry.routeProgressPct)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[8px] text-slate-300">
            <span>
              {telemetry.realDistRemainingNm.toLocaleString()} NM REM
            </span>
            <span className="text-amber-300">
              ETE {formatFlightDuration(telemetry.estimatedRemainingMin)} · {formatEtaClock(telemetry.estimatedRemainingMin)}
            </span>
          </div>
        </button>
      </div>
    </div>
  );
};
