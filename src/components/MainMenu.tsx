import React from 'react';
import {
  Briefcase,
  Compass,
  Globe2,
  MapPin,
  Plane,
  Play,
  Settings,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Volume2,
  VolumeX,
  Maximize2,
} from 'lucide-react';
import { AIRPORTS_CATALOG } from '../data/worldCatalog';
import { getPilotRank, MISSIONS_CATALOG } from '../data/missionsCatalog';
import {
  AircraftSpec,
  AirportSpec,
  CareerProfile,
  FlightStartMode,
  MenuScreen,
  TimeOfDay,
} from '../types/simulator';

interface MainMenuProps {
  selectedAircraft: AircraftSpec;
  departureAirport: AirportSpec;
  arrivalAirport: AirportSpec;
  selectedGateId: string;
  quickStartMode: FlightStartMode;
  career: CareerProfile;
  timeOfDay: TimeOfDay;
  muted: boolean;
  onNavigate: (screen: MenuScreen) => void;
  onSelectQuickStartMode: (mode: FlightStartMode) => void;
  onPlayQuick: () => void;
  onSelectDeparture: (icao: string) => void;
  onSelectGate: (gateId: string) => void;
  onCycleTimeOfDay: () => void;
  onToggleMute: () => void;
  onRequestLandscapeFullscreen: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  selectedAircraft,
  departureAirport,
  arrivalAirport,
  selectedGateId,
  quickStartMode,
  career,
  timeOfDay,
  muted,
  onNavigate,
  onSelectQuickStartMode,
  onPlayQuick,
  onSelectDeparture,
  onSelectGate,
  onCycleTimeOfDay,
  onToggleMute,
  onRequestLandscapeFullscreen,
}) => {
  const rank = getPilotRank(career.xp);
  const TimeIcon =
    timeOfDay === 'morning'
      ? Sunrise
      : timeOfDay === 'afternoon'
        ? Sun
        : timeOfDay === 'sunset'
          ? Sunset
          : Moon;
  const featuredHubs = AIRPORTS_CATALOG.filter((a) => a.featuredPrimary);

  const secondaryItems: Array<{
    id: MenuScreen;
    label: string;
    sub: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'career',
      label: 'CAREER MODE',
      sub: `Lv.${rank.level} · $${career.credits.toLocaleString()} · ${career.completedMissionIds.length}/12`,
      icon: Briefcase,
    },
    { id: 'free-flight', label: 'FREE FLIGHT', sub: 'Open World Sandbox', icon: Compass },
    {
      id: 'missions',
      label: 'FLIGHT MISSIONS',
      sub: `${MISSIONS_CATALOG.length} Scenarios`,
      icon: MapPin,
    },
    {
      id: 'aircraft',
      label: 'AIRCRAFT SELECTION',
      sub: selectedAircraft.name,
      icon: Plane,
    },
    {
      id: 'world-map',
      label: 'WORLD MAP',
      sub: `${departureAirport.iata} → ${arrivalAirport.iata}`,
      icon: Globe2,
    },
    { id: 'settings', label: 'SETTINGS', sub: 'Graphics · Audio · Controls', icon: Settings },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Bar: Clean Brand + Quick Environment & Audio Affordances */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto bg-[#09111e]/90 border border-slate-700/70 px-4 py-2.5 rounded-lg">
          <div className="flex items-center gap-3">
            <svg width="30" height="20" viewBox="0 0 30 20" fill="none" aria-hidden="true">
              <path d="M2 14 L13 4 L28 4 L17 14 Z" fill="#38bdf8" />
              <path d="M8 17 L18 9 L26 9 L16 17 Z" fill="#f59e0b" />
            </svg>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-wider text-white leading-none">
                WORLD AIRLINE FLIGHT SIMULATOR 3D
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-300 font-telemetry">
                <span>
                  {departureAirport.icao} Gate {selectedGateId}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedAircraft.icaoCode}</span>
                <span aria-hidden="true">·</span>
                <span>{career.pilotName}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Top-Right Quick Viewport Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onCycleTimeOfDay}
            className="min-h-[44px] px-3 py-2 rounded-lg bg-[#09111e]/90 hover:bg-slate-800 border border-slate-700/70 text-slate-200 text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Cycle airport time of day"
          >
            <TimeIcon className="w-4 h-4 text-amber-400" />
            <span className="capitalize hidden sm:inline">{timeOfDay}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[44px] min-w-[44px] p-2.5 rounded-lg bg-[#09111e]/90 hover:bg-slate-800 border border-slate-700/70 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-sky-400" />
            )}
          </button>

          <button
            type="button"
            onClick={onRequestLandscapeFullscreen}
            className="min-h-[44px] min-w-[44px] p-2.5 rounded-lg bg-[#09111e]/90 hover:bg-slate-800 border border-slate-700/70 text-slate-200 flex items-center justify-center transition-colors cursor-pointer"
            title="Fullscreen Landscape Mode"
            aria-label="Fullscreen Landscape Mode"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Left Menu Stack + Bottom-Right Functional Airport & Gate Switcher */}
      <div className="my-auto flex items-end justify-between gap-4">
        <nav
          aria-label="Main Menu"
          className="pointer-events-auto w-full max-w-[290px] sm:max-w-[330px] max-h-[76vh] overflow-y-auto sim-scroll bg-[#09111e]/92 border border-slate-700/70 rounded-xl p-2.5 sm:p-3 flex flex-col gap-1.5 shadow-2xl"
        >
          {/* Primary CTA: PLAY GAME */}
          <button
            type="button"
            onClick={onPlayQuick}
            className="min-h-[48px] w-full px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 active:bg-sky-600 text-slate-950 font-display text-lg font-bold tracking-wider flex items-center justify-between transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="flex items-center gap-2.5">
              <Play className="w-5 h-5 fill-slate-950" />
              PLAY GAME
            </span>
            <span className="font-telemetry text-[11px] font-semibold">
              {quickStartMode === 'gate'
                ? `${departureAirport.iata} GATE`
                : `${departureAirport.iata} RWY`}
            </span>
          </button>

          {/* Compact Departure Spawn Position Segmented Selector */}
          <div className="grid grid-cols-2 gap-1">
            {(
              [
                { id: 'gate', label: 'GATE OPS' },
                { id: 'runway', label: 'RUNWAY' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectQuickStartMode(opt.id)}
                className={`min-h-[30px] rounded text-[10px] font-telemetry font-semibold border cursor-pointer transition-colors ${
                  quickStartMode === opt.id
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="h-px bg-slate-800 my-0.5" />

          {secondaryItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="min-h-[44px] w-full px-3 py-2 rounded-lg bg-slate-900/80 hover:bg-slate-800 active:bg-slate-700 border border-slate-800 hover:border-slate-600 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="font-display text-base font-semibold tracking-wide text-slate-100 whitespace-nowrap">
                    {item.label}
                  </span>
                </span>
                <span className="text-[11px] text-slate-400 truncate max-w-[115px] font-telemetry">
                  {item.sub}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom-Right Interactive International Airport & Parking Gate Selector */}
        <div className="pointer-events-auto hidden md:flex flex-col gap-2 bg-[#09111e]/90 border border-slate-700/70 rounded-xl p-3 max-w-[330px] shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-telemetry text-sky-400 font-semibold">
              AIRPORT &amp; GATE STAND
            </span>
            <span className="text-[11px] font-telemetry text-slate-400">
              {departureAirport.runways.length} RWY · {departureAirport.gates.length} GATES
            </span>
          </div>

          <div className="text-xs font-semibold text-white truncate">
            {departureAirport.name}
          </div>
          <div className="text-[11px] text-slate-400 font-telemetry -mt-1">
            {departureAirport.city}, {departureAirport.country} · Elev {departureAirport.elevationFt} ft
          </div>

          {/* 6 Featured Airport Quick Tabs (Incl. Goa) */}
          <div className="grid grid-cols-3 gap-1 pt-1">
            {featuredHubs.map((hub) => {
              const active = hub.icao === departureAirport.icao;
              return (
                <button
                  key={hub.icao}
                  type="button"
                  onClick={() => onSelectDeparture(hub.icao)}
                  className={`min-h-[32px] px-1.5 py-1 rounded-md text-[10px] font-telemetry font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                  }`}
                  title={hub.name}
                >
                  {hub.city} ({hub.iata})
                </button>
              );
            })}
          </div>

          <div className="text-[10px] font-telemetry text-slate-400 pt-1 border-t border-slate-800 flex items-center justify-between">
            <span>DEST: {arrivalAirport.city} ({arrivalAirport.iata})</span>
            <span className="text-emerald-400">{career.completedRoutes.length} SAVED</span>
          </div>

          {/* Parking Gate Assignment Chips */}
          <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-800">
            <span className="text-[10px] font-telemetry text-slate-400 mr-1">PARK:</span>
            {departureAirport.gates.map((g) => {
              const active = g.id === selectedGateId;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onSelectGate(g.id)}
                  className={`min-h-[32px] px-2 rounded text-[11px] font-telemetry font-semibold border cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {g.id}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Hint Line */}
      <div className="flex items-center justify-between text-[11px] text-slate-300/80 font-telemetry">
        <span className="bg-[#09111e]/80 px-2.5 py-1 rounded border border-slate-800">
          {departureAirport.iata} Ramp · Gate {selectedGateId} Boarding · Hangars &amp; Fuel Active
        </span>
        <span className="hidden sm:inline bg-[#09111e]/80 px-2.5 py-1 rounded border border-slate-800">
          W/S Pitch · A/D Roll · Shift/Ctrl Throttle · G Gear · F Flaps
        </span>
      </div>
    </div>
  );
};
