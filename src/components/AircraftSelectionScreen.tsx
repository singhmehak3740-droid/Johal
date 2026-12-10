import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Lightbulb,
  Plane,
  RotateCw,
  Sliders,
  Wind,
} from 'lucide-react';
import { AIRCRAFT_CATALOG } from '../data/aircraftCatalog';
import { AircraftSpec } from '../types/simulator';

interface AircraftSelectionScreenProps {
  selectedAircraftId: string;
  unlockedIds: string[];
  credits: number;
  onSelect: (aircraft: AircraftSpec) => void;
  onUnlock: (aircraftId: string, cost: number) => void;
  onOrbitDrag: (deltaYaw: number, deltaPitch: number) => void;
  onZoomWheel: (delta: number) => void;
  onToggleAutoRotate: (enabled: boolean) => void;
  onToggleGear: (down: boolean) => void;
  onSetFlapsIndex: (index: number) => void;
  onToggleLights: (on: boolean) => void;
  onToggleSurfaceTest: (active: boolean) => void;
  onToggleCockpitInspect: (inspect: boolean) => void;
  onBack: () => void;
}

type HangarCategoryFilter = 'all' | 'light' | 'airliner' | 'heavy-cargo';

export const AircraftSelectionScreen: React.FC<AircraftSelectionScreenProps> = ({
  selectedAircraftId,
  unlockedIds,
  credits,
  onSelect,
  onUnlock,
  onOrbitDrag,
  onZoomWheel,
  onToggleAutoRotate,
  onToggleGear,
  onSetFlapsIndex,
  onToggleLights,
  onToggleSurfaceTest,
  onToggleCockpitInspect,
  onBack,
}) => {
  const active =
    AIRCRAFT_CATALOG.find((a) => a.id === selectedAircraftId) ?? AIRCRAFT_CATALOG[0];
  const isOwned = unlockedIds.includes(active.id);

  const [filter, setFilter] = useState<HangarCategoryFilter>('all');
  const [specsOpen, setSpecsOpen] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [gearDown, setGearDown] = useState(true);
  const [flapsIndex, setFlapsIndex] = useState(0);
  const [lightsOn, setLightsOn] = useState(true);
  const [surfaceTest, setSurfaceTest] = useState(false);
  const [cockpitInspect, setCockpitInspect] = useState(false);

  const draggingRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  const filteredFleet = AIRCRAFT_CATALOG.filter((ac) => {
    if (filter === 'all') return true;
    if (filter === 'light') {
      return (
        ac.airframeType === 'cessna' ||
        ac.airframeType === 'private-jet' ||
        ac.airframeType === 'regional-prop'
      );
    }
    if (filter === 'airliner') {
      return ac.category === 'Narrow-Body' || ac.category === 'Wide-Body';
    }
    return ac.airframeType === 'heavy-longhaul' || ac.airframeType === 'cargo';
  });

  const fuelLogPct =
    ((Math.log10(Math.max(200, active.fuelCapacityLiters)) - 2.2) / (5.4 - 2.2)) * 100;

  const specBars = [
    {
      label: 'Cruise Speed',
      value: `${active.cruiseSpeedKts} KTS`,
      pct: (active.cruiseSpeedKts / 535) * 100,
    },
    {
      label: 'Handling Agility',
      value: `${active.handlingRating}/100`,
      pct: active.handlingRating,
    },
    {
      label: 'Fuel Capacity',
      value: `${active.fuelCapacityLiters.toLocaleString()} L`,
      pct: Math.max(12, Math.min(100, fuelLogPct)),
    },
    {
      label: 'Flight Range',
      value: `${active.maxRangeNm.toLocaleString()} NM`,
      pct: (active.maxRangeNm / 9000) * 100,
    },
  ];

  const payloadLabel =
    active.cargoCapacityTons > 0
      ? `${active.cargoCapacityTons}t Cargo`
      : `${active.passengerCapacity} PAX`;

  const flapsAngles = [0, 10, 20, 30];

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Interactive Open Center Orbit Drag Surface */}
      <div
        className="pointer-events-auto fixed inset-0 z-0 cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = { active: true, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current.active) return;
          const dx = e.clientX - draggingRef.current.x;
          const dy = e.clientY - draggingRef.current.y;
          draggingRef.current.x = e.clientX;
          draggingRef.current.y = e.clientY;
          onOrbitDrag(-dx * 0.008, dy * 0.006);
        }}
        onPointerUp={() => {
          draggingRef.current.active = false;
        }}
        onPointerCancel={() => {
          draggingRef.current.active = false;
        }}
        onWheel={(e) => {
          onZoomWheel(e.deltaY > 0 ? 0.08 : -0.08);
        }}
        aria-label="Drag to rotate 3D aircraft in hangar"
      />

      {/* Top Header Bar */}
      <div className="relative z-10 pointer-events-auto flex flex-wrap items-center justify-between gap-3 bg-[#09111e]/92 border border-slate-700/70 rounded-xl px-3.5 py-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Main Menu
          </button>
          <div>
            <h2 className="font-display text-lg sm:text-2xl font-bold tracking-wide text-white leading-none">
              3D AIRCRAFT HANGAR
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5 hidden md:block">
              Drag viewport to orbit · Inspect exterior, cockpit, gear, flaps, rudder &amp; lights
            </p>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="hidden sm:flex items-center gap-1 p-1 bg-slate-950/90 border border-slate-800 rounded-lg">
          {(
            [
              { id: 'all', label: 'All 9' },
              { id: 'light', label: 'Prop & Private' },
              { id: 'airliner', label: 'Airbus & Boeing' },
              { id: 'heavy-cargo', label: 'Heavy & Cargo' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="font-telemetry text-xs sm:text-sm text-emerald-400 font-semibold shrink-0">
          ${credits.toLocaleString()}
        </div>
      </div>

      {/* Bottom Dock Zone: Collapsible Spec Card + Live Surface Inspection Bar + Fleet Strip */}
      <div className="relative z-10 mt-auto flex flex-col gap-2">
        {/* Spec Card Row */}
        <div className="flex items-end justify-between gap-3">
          <div className="pointer-events-auto w-full max-w-[360px] bg-[#09111e]/92 border border-slate-700/70 rounded-xl p-3 sm:p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-telemetry text-sky-400 truncate">
                {active.manufacturer} · {active.category}
              </span>
              <button
                type="button"
                onClick={() => setSpecsOpen((v) => !v)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
                aria-label={specsOpen ? 'Collapse specifications' : 'Expand specifications'}
              >
                {specsOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-baseline justify-between gap-2 mt-0.5">
              <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                {active.name}
              </h3>
              <span className="font-telemetry text-[11px] text-amber-400 shrink-0">
                {active.engines}× {active.propulsion.replace('-', ' ').toUpperCase()}
              </span>
            </div>

            {specsOpen && (
              <>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed line-clamp-2">
                  {active.description}
                </p>

                <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2">
                  {specBars.map((bar) => (
                    <div key={bar.label}>
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>{bar.label}</span>
                        <span className="font-telemetry text-slate-100">{bar.value}</span>
                      </div>
                      <div className="mt-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-sky-500 transition-all duration-300"
                          style={{ width: `${Math.min(100, bar.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="mt-2.5 pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px] font-telemetry">
              <span className="text-slate-300">
                {payloadLabel} · Span {active.wingspanM}m
              </span>
              <div className="flex items-center gap-1.5">
                {!isOwned && (
                  <button
                    type="button"
                    disabled={credits < active.unlockCost}
                    onClick={() => onUnlock(active.id, active.unlockCost)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                      credits >= active.unlockCost
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    License ${active.unlockCost.toLocaleString()}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelect(active)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400 text-emerald-300 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Active Selected
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Live 3D Systems Test & Camera Dock */}
        <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto sim-scroll bg-[#09111e]/92 border border-slate-700/70 rounded-xl px-2.5 py-1.5 w-fit max-w-full">
          <button
            type="button"
            onClick={() => {
              const next = !autoRotate;
              setAutoRotate(next);
              onToggleAutoRotate(next);
            }}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-telemetry font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              autoRotate
                ? 'bg-sky-500/25 border-sky-400 text-sky-300'
                : 'bg-slate-950 border-slate-800 text-slate-300'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>360° Rotate</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !gearDown;
              setGearDown(next);
              onToggleGear(next);
            }}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-telemetry font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              gearDown
                ? 'bg-slate-950 border-slate-700 text-slate-200'
                : 'bg-amber-500/25 border-amber-400 text-amber-300'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Gear: {gearDown ? 'DOWN' : 'UP'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const nextIdx = (flapsIndex + 1) % 4;
              setFlapsIndex(nextIdx);
              onSetFlapsIndex(nextIdx);
            }}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-telemetry font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              flapsIndex > 0
                ? 'bg-sky-500/25 border-sky-400 text-sky-300'
                : 'bg-slate-950 border-slate-700 text-slate-200'
            }`}
          >
            <span>Flaps: {flapsAngles[flapsIndex]}°</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !surfaceTest;
              setSurfaceTest(next);
              onToggleSurfaceTest(next);
            }}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-telemetry font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              surfaceTest
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                : 'bg-slate-950 border-slate-700 text-slate-200'
            }`}
          >
            <Wind className="w-3.5 h-3.5" />
            <span>Rudder &amp; Eng</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !lightsOn;
              setLightsOn(next);
              onToggleLights(next);
            }}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-telemetry font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              lightsOn
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-slate-950 border-slate-700 text-slate-400'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Nav Lights</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !cockpitInspect;
              setCockpitInspect(next);
              onToggleCockpitInspect(next);
            }}
            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-telemetry font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              cockpitInspect
                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                : 'bg-slate-950 border-slate-700 text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{cockpitInspect ? 'Exit Cockpit' : 'Cockpit View'}</span>
          </button>
        </div>

        {/* Bottom Horizontal 7-Class Fleet Carousel */}
        <div className="pointer-events-auto flex items-center gap-2 overflow-x-auto sim-scroll pb-0.5">
          {filteredFleet.map((ac) => {
            const selected = ac.id === active.id;
            const owned = unlockedIds.includes(ac.id);
            const capText =
              ac.cargoCapacityTons > 0 ? `${ac.cargoCapacityTons}t Freight` : `${ac.passengerCapacity} PAX`;
            return (
              <button
                key={ac.id}
                type="button"
                onClick={() => onSelect(ac)}
                className={`min-h-[56px] min-w-[185px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 shrink-0 cursor-pointer transition-colors ${
                  selected
                    ? 'bg-sky-500/20 border-sky-400 text-white'
                    : 'bg-[#09111e]/92 border-slate-700/70 text-slate-200 hover:border-slate-500'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Plane className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="text-xs font-semibold truncate">{ac.name}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-telemetry mt-0.5">
                    {ac.category} · {ac.cruiseSpeedKts} KTS · {capText}
                  </div>
                </div>
                {selected ? (
                  <Check className="w-4 h-4 text-sky-400 shrink-0" />
                ) : (
                  <span className="text-[10px] font-telemetry text-slate-400 shrink-0">
                    {owned ? 'Ready' : `$${(ac.unlockCost / 1000).toFixed(0)}k`}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
