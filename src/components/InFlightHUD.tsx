import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  CloudRain,
  Compass,
  Eye,
  Home,
  Map as MapIcon,
  Pause,
  Plane,
  Play,
  Power,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AIRPORTS_CATALOG,
  formatEtaClock,
  formatFlightDuration,
  formatLatLon,
  INITIAL_CITY_ROUTES,
} from '../data/worldCatalog';
import {
  getTimeMeta,
  getWeatherMeta,
  TIME_PRESETS,
  WEATHER_PRESETS,
} from '../data/weatherCatalog';
import {
  AircraftSpec,
  AirportSpec,
  CameraMode,
  FlightTelemetry,
  MissionSpec,
  TimeOfDay,
  WeatherPreset,
} from '../types/simulator';
import { CockpitInstrumentPanel } from './CockpitInstrumentPanel';

interface InFlightHUDProps {
  telemetry: FlightTelemetry;
  aircraft: AircraftSpec;
  departure: AirportSpec;
  arrival: AirportSpec;
  cameraMode: CameraMode;
  timeOfDay: TimeOfDay;
  weather: WeatherPreset;
  unitSystem: 'aviation' | 'metric';
  sensitivity: number;
  invertPitch: boolean;
  showTouchControls: boolean;
  muted: boolean;
  paused: boolean;
  activeMission: MissionSpec | null;
  completionInfo: {
    title: string;
    credits: number;
    xp: number;
    landingScore?: number | null;
    landingGrade?: 'S' | 'A' | 'B' | 'C' | null;
    touchdownFpm?: number | null;
    unlockedAircraftName?: string;
    unlockedAirportName?: string;
    nextMission?: MissionSpec | null;
  } | null;
  landingRewardInfo: { credits: number; xp: number } | null;
  onSetThrottle: (val: number) => void;
  onTouchStick: (pitch: number, roll: number) => void;
  onTouchRudder: (yaw: number) => void;
  onToggleAirBrakes: () => void;
  onToggleEngines: () => void;
  onToggleGear: () => void;
  onCycleFlaps: () => void;
  onToggleBrakes: () => void;
  onToggleAutopilot: () => void;
  onRequestAtcTakeoff: () => void;
  onRequestAtcLanding: () => void;
  onCycleCamera: () => void;
  onSelectCameraMode: (mode: CameraMode) => void;
  onChangeSensitivity: (val: number) => void;
  onToggleInvertPitch: () => void;
  onToggleMute: () => void;
  onChangeWeatherAndTime: (timeOfDay: TimeOfDay, weather: WeatherPreset) => void;
  onTogglePause: () => void;
  onParkAtGate: () => void;
  onRestartFlight: () => void;
  onStartNextMission?: (mission: MissionSpec) => void;
  onOpenCareer?: () => void;
  onExitToMenu: () => void;
}

export const InFlightHUD: React.FC<InFlightHUDProps> = ({
  telemetry,
  aircraft,
  departure,
  arrival,
  cameraMode,
  timeOfDay,
  weather,
  unitSystem,
  sensitivity,
  invertPitch,
  showTouchControls,
  muted,
  paused,
  activeMission,
  completionInfo,
  landingRewardInfo,
  onSetThrottle,
  onTouchStick,
  onTouchRudder,
  onToggleAirBrakes,
  onToggleEngines,
  onToggleGear,
  onCycleFlaps,
  onToggleBrakes,
  onToggleAutopilot,
  onRequestAtcTakeoff,
  onRequestAtcLanding,
  onCycleCamera,
  onSelectCameraMode,
  onChangeSensitivity,
  onToggleInvertPitch,
  onToggleMute,
  onChangeWeatherAndTime,
  onTogglePause,
  onParkAtGate,
  onRestartFlight,
  onStartNextMission,
  onOpenCareer,
  onExitToMenu,
}) => {
  const stickRef = useRef<HTMLDivElement>(null);
  const stickPointerId = useRef<number | null>(null);
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });

  const throttleRef = useRef<HTMLDivElement>(null);
  const throttlePointerId = useRef<number | null>(null);

  const rudderPointerId = useRef<number | null>(null);
  const [activeRudderDir, setActiveRudderDir] = useState<-1 | 0 | 1>(0);

  const [showFlightMap, setShowFlightMap] = useState(false);
  const [showWeatherModal, setShowWeatherModal] = useState(false);
  const [checklistExpanded, setChecklistExpanded] = useState(false);
  const [debriefDismissed, setDebriefDismissed] = useState(false);

  const ops = telemetry.flightOps;
  const takeoffDoneCount = ops ? ops.takeoffSteps.filter((s) => s.done).length : 0;
  const landingDoneCount = ops ? ops.landingSteps.filter((s) => s.done).length : 0;
  const showLandingChecklist = Boolean(ops && ops.takeoffSteps.every((s) => s.done));
  const activeStepList = ops ? (showLandingChecklist ? ops.landingSteps : ops.takeoffSteps) : [];
  const currentActiveStep = activeStepList.find((s) => s.active) ?? null;

  useEffect(() => {
    if (ops?.opsPhase !== 'ARRIVED') {
      setDebriefDismissed(false);
    }
  }, [ops?.opsPhase]);

  const speedDisplay =
    unitSystem === 'metric'
      ? Math.round(telemetry.airspeedKts * 1.852)
      : telemetry.airspeedKts;
  const speedUnit = unitSystem === 'metric' ? 'KM/H' : 'KTS';

  const altDisplay =
    unitSystem === 'metric'
      ? Math.round(telemetry.altitudeFt * 0.3048)
      : telemetry.altitudeFt;
  const altUnit = unitSystem === 'metric' ? 'M' : 'FT';

  const vsDisplay =
    unitSystem === 'metric'
      ? Number((telemetry.verticalSpeedFpm * 0.00508).toFixed(1))
      : telemetry.verticalSpeedFpm;
  const vsUnit = unitSystem === 'metric' ? 'M/S' : 'FPM';

  const handleStickPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    setStickOffset({ x: dx, y: dy });
    // Pulling stick down pitches nose UP (+1); pushing up pitches nose DOWN (-1); left/right rolls left/right
    onTouchStick(dy / maxR, dx / maxR);
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setStickOffset({ x: 0, y: 0 });
    onTouchStick(0, 0);
  };

  const handleThrottlePointer = (clientY: number) => {
    const el = throttleRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 10;
    const usableH = Math.max(1, rect.height - pad * 2);
    const normFromTop = (clientY - (rect.top + pad)) / usableH;
    const pct = Math.max(0, Math.min(1, 1 - normFromTop));
    onSetThrottle(pct);
  };

  const triggerRudder = (dir: -1 | 1, pointerId: number, el: HTMLButtonElement) => {
    el.setPointerCapture(pointerId);
    rudderPointerId.current = pointerId;
    setActiveRudderDir(dir);
    onTouchRudder(dir);
  };

  const releaseRudder = (pointerId: number) => {
    if (rudderPointerId.current === pointerId || rudderPointerId.current === null) {
      rudderPointerId.current = null;
      setActiveRudderDir(0);
      onTouchRudder(0);
    }
  };

  const routeProgressFrac = useMemo(() => {
    return Math.max(0.0, Math.min(1.0, telemetry.routeProgressPct / 100));
  }, [telemetry.routeProgressPct]);

  const aircraftMapPos = useMemo(() => {
    // Interpolate along the exact quadratic Bezier arc drawn between departure & arrival
    const t = routeProgressFrac;
    const midX = (departure.mapX + arrival.mapX) / 2;
    const midY = Math.min(departure.mapY, arrival.mapY) - Math.abs(departure.mapX - arrival.mapX) * 0.16 - 4;
    const oneMinusT = 1 - t;
    const x = oneMinusT * oneMinusT * departure.mapX + 2 * oneMinusT * t * midX + t * t * arrival.mapX;
    const y = oneMinusT * oneMinusT * departure.mapY + 2 * oneMinusT * t * midY + t * t * arrival.mapY;
    return { x, y };
  }, [departure.mapX, departure.mapY, arrival.mapX, arrival.mapY, routeProgressFrac]);

  const etaClockStr = useMemo(
    () => formatEtaClock(telemetry.estimatedRemainingMin),
    [telemetry.estimatedRemainingMin]
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-3 select-none">
      {/* Top Compact Perimeter Bar */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Flight Route Telemetry + Interactive ATC & Takeoff/Landing Checklist Widget */}
        <div className="flex flex-col gap-1.5 max-w-[245px] sm:max-w-[285px]">
          <div className="bg-[#08101c]/88 border border-slate-700/75 rounded-lg px-2.5 py-1.5">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-telemetry">
              <span className="text-sky-400 font-semibold truncate">
                {departure.city} ({departure.iata}) → {arrival.city} ({arrival.iata})
              </span>
              <span className="text-slate-400 shrink-0">{aircraft.icaoCode}</span>
            </div>
            <div className="text-[10px] font-telemetry text-slate-200 truncate">
              {telemetry.realDistRemainingNm.toLocaleString()} / {telemetry.realRouteDistNm.toLocaleString()} NM · ETE{' '}
              {formatFlightDuration(telemetry.estimatedRemainingMin)} · ETA {etaClockStr}
            </div>
            <div className="text-[9px] font-telemetry text-sky-300/90 truncate">
              POS {formatLatLon(telemetry.currentLat, telemetry.currentLon)} · {telemetry.worldZone}
            </div>
            <div className="text-[9px] font-telemetry text-emerald-300/90 truncate">
              DEST {arrival.iata} ({telemetry.distanceToDestNm} NM RWY) · FUEL {telemetry.fuelPct}% (
              {telemetry.fuelRemainingLiters.toLocaleString()}L)
            </div>
            <div className="text-[9px] font-telemetry text-amber-300/90 truncate">
              WX {getWeatherMeta(weather).shortLabel} ({getWeatherMeta(weather).visibilityText}) ·{' '}
              {getTimeMeta(timeOfDay).label.toUpperCase()}
            </div>
            {activeMission && telemetry.missionStatus && (
              <div className="mt-1.5 pt-1.5 border-t border-slate-800">
                <div className="text-[10px] font-telemetry font-bold text-amber-300 truncate">
                  MISSION {activeMission.order.toString().padStart(2, '0')} · {activeMission.title}
                </div>
                <div className="mt-1 flex flex-col gap-0.5">
                  {telemetry.missionStatus.objectives.map((obj, idx) => (
                    <div
                      key={obj.id}
                      className={`flex items-start gap-1 text-[9px] font-telemetry leading-tight ${
                        obj.done
                          ? 'text-emerald-300'
                          : obj.active
                            ? 'text-white font-semibold'
                            : 'text-slate-400'
                      }`}
                    >
                      <span className="shrink-0">
                        {obj.done ? '✓' : `${idx + 1}.`}
                      </span>
                      <span className="truncate">{obj.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {ops && (
            <div className="pointer-events-auto bg-[#08101c]/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 shadow-lg">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] font-telemetry font-bold text-sky-400 tracking-wide">
                  {showLandingChecklist
                    ? `LANDING OPS (${landingDoneCount}/${ops.landingSteps.length})`
                    : `TAKEOFF OPS (${takeoffDoneCount}/${ops.takeoffSteps.length})`}
                </span>
                <button
                  type="button"
                  onClick={() => setChecklistExpanded((e) => !e)}
                  className="text-[10px] font-telemetry text-slate-300 hover:text-white flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                  aria-label="Toggle Flight Operations Checklist"
                >
                  <span>STEPS</span>
                  {checklistExpanded ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              </div>

              {currentActiveStep && (
                <div className="mt-1 bg-sky-500/12 border border-sky-500/40 rounded px-2 py-1">
                  <div className="text-[10px] font-telemetry font-semibold text-white leading-tight">
                    NEXT: {currentActiveStep.label}
                  </div>
                  <div className="text-[9px] font-telemetry text-sky-300 leading-tight mt-0.5">
                    {currentActiveStep.hint}
                  </div>
                </div>
              )}

              {/* ATC Radio Strip & Contextual Clearances */}
              <div className="mt-1.5 flex items-start gap-1 text-[9px] font-telemetry text-amber-200/90 leading-snug">
                <Radio className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                <span className="line-clamp-2">{ops.atcMessage}</span>
              </div>

              {(ops.canRequestTakeoff || ops.canRequestLanding) && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {ops.canRequestTakeoff && (
                    <button
                      type="button"
                      onClick={onRequestAtcTakeoff}
                      className="min-h-[30px] flex-1 px-2 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-telemetry text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      ATC TAKEOFF CLR
                    </button>
                  )}
                  {ops.canRequestLanding && (
                    <button
                      type="button"
                      onClick={onRequestAtcLanding}
                      className="min-h-[30px] flex-1 px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-telemetry text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      ATC LANDING CLR
                    </button>
                  )}
                </div>
              )}

              {/* Expandable Full Step-by-Step Checklist */}
              {checklistExpanded && (
                <div className="mt-2 pt-1.5 border-t border-slate-800 max-h-40 overflow-y-auto sim-scroll flex flex-col gap-1">
                  {activeStepList.map((step, i) => (
                    <div
                      key={step.id}
                      className={`flex items-center gap-1.5 text-[10px] font-telemetry ${
                        step.done
                          ? 'text-emerald-300/90'
                          : step.active
                            ? 'text-white font-semibold'
                            : 'text-slate-400'
                      }`}
                    >
                      {step.done ? (
                        <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : (
                        <Circle
                          className={`w-3 h-3 shrink-0 ${
                            step.active ? 'text-sky-400 fill-sky-400/30' : 'text-slate-600'
                          }`}
                        />
                      )}
                      <span className="truncate">
                        {i + 1}. {step.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Center: Heading, Attitude Horizon, ILS Alignment & Touchdown Score Toast */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="bg-[#08101c]/85 border border-slate-700/70 rounded-lg px-2.5 sm:px-3.5 py-1 flex items-center gap-2.5 sm:gap-3.5 font-telemetry">
            <div className="text-center">
              <div className="text-[9px] text-slate-400 leading-none">HDG</div>
              <div className="text-sm sm:text-base font-bold text-white leading-tight">
                {telemetry.headingDeg.toString().padStart(3, '0')}°
              </div>
            </div>

            <div className="relative w-11 h-7 rounded border border-slate-700 bg-slate-950 overflow-hidden flex items-center justify-center">
              <div
                className="w-14 h-0.5 bg-sky-400 transition-transform duration-75"
                style={{
                  transform: `translateY(${Math.max(-10, Math.min(10, telemetry.pitchDeg * 0.45))}px) rotate(${-telemetry.rollDeg}deg)`,
                }}
              />
              <div className="absolute w-2.5 h-0.5 bg-amber-400" />
            </div>

            {ops && ops.opsPhase === 'APPROACH' && !telemetry.onGround && (
              <div className="text-center border-l border-slate-700/80 pl-2.5">
                <div className="text-[9px] text-sky-400 leading-none">ILS RWY {ops.arrivalRunwayId}</div>
                <div className="text-[11px] font-bold text-white leading-tight">
                  LOC {Math.abs(Math.round(ops.localizerDeviationM))}M{' '}
                  {ops.localizerDeviationM > 2 ? 'R' : ops.localizerDeviationM < -2 ? 'L' : 'CTR'} ·
                  G/S {ops.glideslopeDeviationFt > 0 ? `+${ops.glideslopeDeviationFt}` : ops.glideslopeDeviationFt}FT
                </div>
              </div>
            )}

            <div className="text-center hidden md:block">
              <div className="text-[9px] text-slate-400 leading-none">AOA / G</div>
              <div className="text-xs sm:text-sm font-bold text-sky-400 leading-tight">
                {telemetry.aoaDeg}° · {telemetry.gForce.toFixed(1)}G
              </div>
            </div>

            <div className="text-center hidden lg:block">
              <div className="text-[9px] text-slate-400 leading-none">BRG</div>
              <div className="text-sm font-bold text-slate-200 leading-tight">
                {telemetry.bearingToDestDeg.toString().padStart(3, '0')}°
              </div>
            </div>
          </div>

          {/* Non-blocking Touchdown Score Toast while rolling out & taxiing to gate */}
          {ops?.landingEval && ops.opsPhase !== 'ARRIVED' && (
            <div className="bg-[#08101c]/92 border border-emerald-500/60 rounded-lg px-3 py-1 font-telemetry text-[10px] flex items-center gap-2.5 shadow-lg">
              <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold">
                GRADE {ops.landingEval.grade} · {ops.landingEval.overallScore}%
              </span>
              <span className="text-slate-200">
                ACC {ops.landingEval.accuracyScore}% · SMOOTH {ops.landingEval.smoothnessScore}% ({ops.landingEval.touchdownFpm} FPM) · ALIGN {ops.landingEval.alignmentScore}%
              </span>
            </div>
          )}
        </div>

        {/* Top-Right: Flight Actions & Camera Selector (A/P, Cockpit, Chase, Left/Right Wing, Cabin, Cycle, Map, Audio, Pause) */}
        <div className="pointer-events-auto flex flex-wrap justify-end items-center gap-1 max-w-[360px] sm:max-w-[460px]">
          <button
            type="button"
            onClick={onToggleAutopilot}
            className={`min-h-[36px] px-2 rounded-lg border text-[10px] font-telemetry font-semibold cursor-pointer whitespace-nowrap ${
              telemetry.autopilotHold
                ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                : 'bg-[#08101c]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Autopilot Hold (P)"
          >
            A/P {telemetry.autopilotHold ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => onSelectCameraMode('cockpit')}
            className={`min-h-[36px] px-2 rounded-lg border text-[10px] font-telemetry flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              cameraMode === 'cockpit'
                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                : 'bg-[#08101c]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Cockpit Camera"
          >
            <Compass className="w-3.5 h-3.5 text-sky-400" />
            <span>CKPT</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectCameraMode('chase')}
            className={`min-h-[36px] px-2 rounded-lg border text-[10px] font-telemetry flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              cameraMode === 'chase'
                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                : 'bg-[#08101c]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Third-Person Chase Camera"
          >
            <Eye className="w-3.5 h-3.5 text-sky-400" />
            <span>CHASE</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectCameraMode('left-wing')}
            className={`min-h-[36px] px-2 rounded-lg border text-[10px] font-telemetry cursor-pointer whitespace-nowrap ${
              cameraMode === 'left-wing'
                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                : 'bg-[#08101c]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Left Wing Camera"
          >
            L WING
          </button>

          <button
            type="button"
            onClick={() => onSelectCameraMode('right-wing')}
            className={`min-h-[36px] px-2 rounded-lg border text-[10px] font-telemetry cursor-pointer whitespace-nowrap ${
              cameraMode === 'right-wing'
                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                : 'bg-[#08101c]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Right Wing Camera"
          >
            R WING
          </button>

          <button
            type="button"
            onClick={() => onSelectCameraMode('passenger')}
            className={`min-h-[36px] px-2 rounded-lg border text-[10px] font-telemetry cursor-pointer whitespace-nowrap ${
              cameraMode === 'passenger'
                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                : 'bg-[#08101c]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Passenger Cabin Camera"
          >
            CABIN
          </button>

          <button
            type="button"
            onClick={onCycleCamera}
            className="min-h-[36px] px-2 rounded-lg bg-[#08101c]/90 hover:bg-slate-800 border border-slate-700 text-[10px] font-telemetry text-slate-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Cycle All Cameras (C)"
          >
            <Camera className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden xl:inline uppercase">{cameraMode.replace('-', ' ')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowWeatherModal((w) => !w);
              setShowFlightMap(false);
            }}
            className={`min-h-[36px] px-2 rounded-lg border text-[10px] font-telemetry flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              showWeatherModal
                ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                : 'bg-[#08101c]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Live Weather & Time"
          >
            <CloudRain className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">WX</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowFlightMap((m) => !m);
              setShowWeatherModal(false);
            }}
            className={`min-h-[36px] px-2 rounded-lg border text-[10px] font-telemetry flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              showFlightMap
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-[#08101c]/90 hover:bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Flight Map"
          >
            <MapIcon className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">MAP</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg bg-[#08101c]/90 hover:bg-slate-800 border border-slate-700 text-slate-100 flex items-center justify-center cursor-pointer"
            aria-label="Toggle Mute"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-sky-400" />}
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg bg-[#08101c]/90 hover:bg-slate-800 border border-slate-700 text-slate-100 flex items-center justify-center cursor-pointer"
            aria-label="Pause Flight"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mid Edge Compact Telemetry Readouts (Central Airplane View Kept Completely Clear) */}
      <div className="my-auto flex items-center justify-between gap-2">
        <div className="bg-[#08101c]/80 border border-slate-700/65 rounded-lg px-2.5 py-1.5 font-telemetry">
          <div className="text-[9px] text-slate-400 leading-none">IAS · WIND {telemetry.windSpeedKts}KT</div>
          <div className="text-lg sm:text-xl font-bold text-white leading-tight mt-0.5">
            {speedDisplay} <span className="text-[11px] text-sky-400">{speedUnit}</span>
          </div>
          <div className="text-[9px] text-slate-400 mt-0.5">
            THR {telemetry.throttlePct}% · {telemetry.enginesRunning ? 'ENG RUN' : 'ENG OFF'}
          </div>
        </div>

        {(telemetry.stallWarning ||
          telemetry.overspeedWarning ||
          !telemetry.enginesRunning ||
          telemetry.missionStatus?.emergencyActive) && (
          <div
            className={`px-3 py-1 rounded-lg font-display text-sm sm:text-base font-bold tracking-wider text-white border ${
              telemetry.stallWarning ||
              telemetry.overspeedWarning ||
              telemetry.missionStatus?.emergencyActive
                ? 'bg-rose-600/95 border-rose-300'
                : 'bg-amber-600/90 border-amber-300'
            }`}
          >
            {telemetry.stallWarning
              ? 'STALL WARNING — LOWER NOSE / ADD POWER'
              : telemetry.overspeedWarning
                ? 'OVERSPEED — DEPLOY AIR BRAKES'
                : !telemetry.enginesRunning
                  ? 'ENGINES SHUT DOWN — PRESS ENG START'
                  : telemetry.missionStatus?.emergencyLabel}
          </div>
        )}

        <div className="bg-[#08101c]/80 border border-slate-700/65 rounded-lg px-2.5 py-1.5 text-right font-telemetry">
          <div className="text-[9px] text-slate-400 leading-none">
            ALT · {(telemetry.totalMassKg / 1000).toFixed(1)}T
          </div>
          <div className="text-lg sm:text-xl font-bold text-white leading-tight mt-0.5">
            {altDisplay.toLocaleString()} <span className="text-[11px] text-sky-400">{altUnit}</span>
          </div>
          <div className="text-[9px] text-slate-300 mt-0.5">
            V/S {vsDisplay > 0 ? `+${vsDisplay}` : vsDisplay} {vsUnit} · FUEL {telemetry.fuelPct}%
          </div>
        </div>
      </div>

      {/* Bottom Compact Touchscreen Controls (Left Joystick + Right Throttle/Rudder/Systems) */}
      <div className="flex items-end justify-between gap-2">
        {/* Left Side: Multi-Touch Flight Joystick (Pitch Up/Down, Roll Left/Right) */}
        {showTouchControls ? (
          <div className="pointer-events-auto flex flex-col items-center gap-1">
            <div
              ref={stickRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                stickPointerId.current = e.pointerId;
                handleStickPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (stickPointerId.current === e.pointerId) {
                  handleStickPointer(e.clientX, e.clientY);
                }
              }}
              onPointerUp={(e) => {
                if (stickPointerId.current === e.pointerId) resetStick();
              }}
              onPointerCancel={(e) => {
                if (stickPointerId.current === e.pointerId) resetStick();
              }}
              className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#08101c]/85 border-2 border-slate-600/80 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing shadow-lg"
              aria-label="Flight Joystick Pitch and Roll"
            >
              {/* Axis crosshairs & directional hints */}
              <div className="absolute inset-x-4 h-px bg-slate-700/70 pointer-events-none" />
              <div className="absolute inset-y-4 w-px bg-slate-700/70 pointer-events-none" />
              <span className="absolute top-1.5 text-[8px] font-telemetry text-slate-400 pointer-events-none">
                DN
              </span>
              <span className="absolute bottom-1.5 text-[8px] font-telemetry text-slate-400 pointer-events-none">
                UP
              </span>
              <span className="absolute left-2 text-[8px] font-telemetry text-slate-400 pointer-events-none">
                L
              </span>
              <span className="absolute right-2 text-[8px] font-telemetry text-slate-400 pointer-events-none">
                R
              </span>

              <div className="w-11 h-11 rounded-full border border-slate-600/60 pointer-events-none" />
              <div
                className="absolute w-10 h-10 rounded-full bg-sky-500 border-2 border-white shadow-lg pointer-events-none"
                style={{
                  transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
                }}
              />
            </div>
            <span className="text-[9px] font-telemetry text-slate-300 bg-[#08101c]/80 px-2 py-0.5 rounded border border-slate-800">
              PITCH / ROLL · {sensitivity.toFixed(1)}x
            </span>
          </div>
        ) : (
          <div className="hidden sm:flex bg-[#08101c]/85 border border-slate-700/70 rounded-lg px-3 py-1.5 text-[11px] font-telemetry text-slate-300">
            W/S Pitch · A/D Roll · Q/E Yaw · Shift/Ctrl Thrust · G Gear · F Flaps · B Brake · X Air Brk · M Eng
          </div>
        )}

        {/* Right Side: Compact Cockpit Switches + Rudder Hold + Vertical Throttle Slider */}
        <div className="pointer-events-auto ml-auto flex items-end gap-2 bg-[#08101c]/90 border border-slate-700/75 rounded-xl p-1.5 sm:p-2 shadow-xl">
          {/* Compact 2-Column Right System & Rudder Grid */}
          <div className="flex flex-col gap-1.5">
            {/* Momentary Rudder Left / Right Controls */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => triggerRudder(-1, e.pointerId, e.currentTarget)}
                onPointerUp={(e) => releaseRudder(e.pointerId)}
                onPointerCancel={(e) => releaseRudder(e.pointerId)}
                className={`min-h-[38px] px-2.5 rounded-lg text-[10px] font-telemetry font-bold border touch-none cursor-pointer whitespace-nowrap ${
                  activeRudderDir === -1
                    ? 'bg-sky-500/35 border-sky-300 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-sky-300'
                }`}
                aria-label="Rudder Left"
              >
                ◄ RUD L
              </button>
              <button
                type="button"
                onPointerDown={(e) => triggerRudder(1, e.pointerId, e.currentTarget)}
                onPointerUp={(e) => releaseRudder(e.pointerId)}
                onPointerCancel={(e) => releaseRudder(e.pointerId)}
                className={`min-h-[38px] px-2.5 rounded-lg text-[10px] font-telemetry font-bold border touch-none cursor-pointer whitespace-nowrap ${
                  activeRudderDir === 1
                    ? 'bg-sky-500/35 border-sky-300 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-sky-300'
                }`}
                aria-label="Rudder Right"
              >
                RUD R ►
              </button>
            </div>

            {/* Systems Grid: Air Brakes, Flaps, Landing Gear, Parking Brake */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onToggleAirBrakes}
                className={`min-h-[38px] px-2 rounded-lg text-[10px] font-telemetry font-semibold border cursor-pointer whitespace-nowrap ${
                  telemetry.airBrakesOn
                    ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                AIR BRK {telemetry.airBrakesOn ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                onClick={onCycleFlaps}
                className="min-h-[38px] px-2 rounded-lg text-[10px] font-telemetry font-semibold bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 cursor-pointer whitespace-nowrap"
              >
                FLAPS {telemetry.flapsDeg}°
              </button>

              <button
                type="button"
                onClick={onToggleGear}
                className={`min-h-[38px] px-2 rounded-lg text-[10px] font-telemetry font-semibold border cursor-pointer whitespace-nowrap ${
                  telemetry.gearDown
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                GEAR {telemetry.gearDown ? 'DN' : 'UP'}
              </button>

              <button
                type="button"
                onClick={onToggleBrakes}
                className={`min-h-[38px] px-2 rounded-lg text-[10px] font-telemetry font-semibold border cursor-pointer whitespace-nowrap ${
                  telemetry.brakesOn
                    ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                PARK {telemetry.brakesOn ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Engine Start / Shutdown Control */}
            <button
              type="button"
              onClick={onToggleEngines}
              className={`min-h-[36px] px-2.5 rounded-lg text-[10px] font-telemetry font-semibold border flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                telemetry.enginesRunning
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-rose-500/25 border-rose-400 text-rose-200 hover:bg-rose-500/35'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{telemetry.enginesRunning ? 'ENG SHUTDOWN' : 'ENG START'}</span>
            </button>
          </div>

          {/* Vertical Multi-Touch Throttle Lever Slider */}
          <div className="flex flex-col items-center gap-1 pl-1.5 border-l border-slate-800">
            <span className="text-[10px] font-telemetry font-bold text-sky-300">
              {telemetry.enginesRunning ? `${telemetry.throttlePct}%` : 'OFF'}
            </span>
            <div
              ref={throttleRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                throttlePointerId.current = e.pointerId;
                handleThrottlePointer(e.clientY);
              }}
              onPointerMove={(e) => {
                if (throttlePointerId.current === e.pointerId) {
                  handleThrottlePointer(e.clientY);
                }
              }}
              onPointerUp={(e) => {
                if (throttlePointerId.current === e.pointerId) {
                  throttlePointerId.current = null;
                }
              }}
              onPointerCancel={() => {
                throttlePointerId.current = null;
              }}
              className="relative w-10 h-32 sm:h-36 rounded-lg bg-slate-950 border border-slate-700 touch-none cursor-ns-resize flex items-end justify-center overflow-hidden"
              aria-label="Vertical Throttle Slider"
            >
              {/* Detent markers */}
              <div className="absolute inset-x-1.5 top-3 h-px bg-slate-700/70 pointer-events-none" />
              <div className="absolute inset-x-1.5 top-1/3 h-px bg-slate-700/70 pointer-events-none" />
              <div className="absolute inset-x-1.5 top-2/3 h-px bg-slate-700/70 pointer-events-none" />

              {/* Active thrust fill bar */}
              <div
                className={`w-full transition-none pointer-events-none ${
                  telemetry.enginesRunning ? 'bg-sky-500/35' : 'bg-rose-500/20'
                }`}
                style={{ height: `${telemetry.throttlePct}%` }}
              />

              {/* Physical lever knob */}
              <div
                className="absolute inset-x-1 h-4 rounded bg-slate-200 border border-slate-900 shadow pointer-events-none flex items-center justify-center"
                style={{
                  bottom: `calc(${telemetry.throttlePct}% * 0.84 + 3px)`,
                }}
              >
                <div className="w-4 h-0.5 bg-slate-700" />
              </div>
            </div>
            <span className="text-[9px] font-telemetry text-slate-400">THR</span>
          </div>
        </div>
      </div>

      {/* Interactive 12-Instrument Airplane Cockpit Deck (Displayed in Cockpit Camera View) */}
      {cameraMode === 'cockpit' && !paused && !showFlightMap && !showWeatherModal && (
        <CockpitInstrumentPanel
          telemetry={telemetry}
          aircraft={aircraft}
          departure={departure}
          arrival={arrival}
          unitSystem={unitSystem}
          onToggleEngines={onToggleEngines}
          onToggleGear={onToggleGear}
          onCycleFlaps={onCycleFlaps}
          onToggleBrakes={onToggleBrakes}
          onToggleAirBrakes={onToggleAirBrakes}
          onToggleAutopilot={onToggleAutopilot}
          onOpenFlightMap={() => setShowFlightMap(true)}
        />
      )}

      {/* Live Dynamic Weather & Time Radar Switcher Modal */}
      {showWeatherModal && !paused && (
        <div className="pointer-events-auto fixed inset-0 z-30 bg-black/75 flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-xl bg-[#091220] border border-slate-700 rounded-2xl p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
              <div>
                <h3 className="font-display text-2xl font-bold text-white tracking-wide">
                  DYNAMIC WEATHER &amp; TIME RADAR
                </h3>
                <p className="text-xs font-telemetry text-slate-300">
                  Changes lighting, sun shadows, visibility fog, precipitation particles, wind &amp; audio live
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWeatherModal(false)}
                className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
                aria-label="Close Weather Panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-3">
              <div>
                <div className="text-[11px] font-telemetry text-amber-300 font-semibold mb-1.5">
                  TIME OF DAY ({getTimeMeta(timeOfDay).clockHint})
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {TIME_PRESETS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChangeWeatherAndTime(t.id, weather)}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold border cursor-pointer ${
                        timeOfDay === t.id
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-telemetry text-sky-400 font-semibold mb-1.5">
                  WEATHER CONDITION ({getWeatherMeta(weather).windRange})
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WEATHER_PRESETS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onChangeWeatherAndTime(timeOfDay, w.id)}
                      className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        weather === w.id
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-slate-950/85 border border-slate-800 rounded-xl p-3 font-telemetry text-xs">
                <div className="flex items-center justify-between text-sky-300">
                  <span>VISIBILITY: {getWeatherMeta(weather).visibilityText}</span>
                  <span>LIVE WIND: {telemetry.windSpeedKts} KT ({telemetry.windCrossKts} KT XW)</span>
                </div>
                <div className="text-slate-300 mt-1">
                  {getWeatherMeta(weather).handlingEffect}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live In-Flight Tactical World Navigation Map Modal */}
      {showFlightMap && !paused && (
        <div className="pointer-events-auto fixed inset-0 z-30 bg-black/75 flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-3xl bg-[#091220] border border-slate-700 rounded-2xl p-4 sm:p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
              <div>
                <h3 className="font-display text-2xl font-bold text-white tracking-wide">
                  LIVE FLIGHT TRACKER &amp; WORLD MAP
                </h3>
                <p className="text-xs font-telemetry text-slate-300">
                  {departure.city} ({departure.icao}) → {arrival.city} ({arrival.icao}) ·{' '}
                  {telemetry.routeProgressPct}% Complete
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFlightMap(false)}
                className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
                aria-label="Close Flight Map"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative mt-3 h-52 sm:h-64 rounded-xl bg-[#050c17] border border-slate-800 overflow-hidden">
              <svg viewBox="0 0 100 90" preserveAspectRatio="xMidYMid meet" className="w-full h-full">
                {/* Tactical lat/lon grid */}
                {[15, 30, 45, 60, 75].map((y) => (
                  <line key={`h-${y}`} x1="0" y1={y} x2="100" y2={y} stroke="#132238" strokeWidth="0.25" />
                ))}
                {[20, 40, 60, 80].map((x) => (
                  <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="90" stroke="#132238" strokeWidth="0.25" />
                ))}

                {/* Continents */}
                <g fill="#0f233b" stroke="#1f3b5c" strokeWidth="0.35">
                  <path d="M8,22 L28,16 L34,27 L27,42 L19,48 L11,36 Z" />
                  <path d="M24,52 L35,54 L38,68 L30,83 L25,74 L22,60 Z" />
                  <path d="M43,20 L57,18 L60,33 L49,36 L42,31 Z" />
                  <path d="M43,40 L57,41 L61,58 L52,76 L45,65 L40,49 Z" />
                  <path d="M58,18 L88,20 L91,42 L80,58 L74,50 L70,56 L66,46 L60,40 Z" />
                  <path d="M78,67 L92,66 L94,79 L82,81 L77,74 Z" />
                </g>

                {/* Scheduled Network Lines */}
                {INITIAL_CITY_ROUTES.map((r) => {
                  const ra = AIRPORTS_CATALOG.find((a) => a.icao === r.fromIcao);
                  const rb = AIRPORTS_CATALOG.find((a) => a.icao === r.toIcao);
                  if (!ra || !rb) return null;
                  const mx = (ra.mapX + rb.mapX) / 2;
                  const my = Math.min(ra.mapY, rb.mapY) - Math.abs(ra.mapX - rb.mapX) * 0.16 - 4;
                  return (
                    <path
                      key={`net-${r.id}`}
                      d={`M ${ra.mapX} ${ra.mapY} Q ${mx} ${my} ${rb.mapX} ${rb.mapY}`}
                      fill="none"
                      stroke="rgba(148,163,184,0.28)"
                      strokeWidth="0.4"
                      strokeDasharray="1.1 0.9"
                    />
                  );
                })}

                {/* Active Route Line */}
                {departure.icao !== arrival.icao && (
                  <path
                    d={`M ${departure.mapX} ${departure.mapY} Q ${(departure.mapX + arrival.mapX) / 2} ${
                      Math.min(departure.mapY, arrival.mapY) -
                      Math.abs(departure.mapX - arrival.mapX) * 0.16 -
                      4
                    } ${arrival.mapX} ${arrival.mapY}`}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="0.85"
                    strokeDasharray="1.8 0.9"
                  />
                )}

                {/* Global Airport Markers */}
                {AIRPORTS_CATALOG.map((ap) => {
                  const isDep = ap.icao === departure.icao;
                  const isArr = ap.icao === arrival.icao;
                  return (
                    <g key={`ap-${ap.icao}`}>
                      <circle
                        cx={ap.mapX}
                        cy={ap.mapY}
                        r={isDep || isArr ? 1.7 : 1.05}
                        fill={isDep ? '#34d399' : isArr ? '#f59e0b' : '#64748b'}
                      />
                      {(isDep || isArr || ap.featuredPrimary) && (
                        <text
                          x={ap.mapX}
                          y={ap.mapY - 2.1}
                          fill={isDep ? '#a7f3d0' : isArr ? '#fde68a' : '#94a3b8'}
                          fontSize="2.1"
                          textAnchor="middle"
                        >
                          {ap.iata}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Live Airplane Position Marker */}
                <g transform={`translate(${aircraftMapPos.x}, ${aircraftMapPos.y})`}>
                  <circle r="2.6" fill="#38bdf8" opacity="0.28" />
                  <circle r="1.25" fill="#ffffff" stroke="#0284c7" strokeWidth="0.4" />
                </g>
              </svg>
            </div>

            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 font-telemetry text-center">
              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
                <div className="text-[10px] text-slate-400">DISTANCE REM / TOTAL</div>
                <div className="text-xs sm:text-sm font-bold text-white">
                  {telemetry.realDistRemainingNm.toLocaleString()} /{' '}
                  {telemetry.realRouteDistNm.toLocaleString()} NM
                </div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
                <div className="text-[10px] text-slate-400">AIRCRAFT LOCATION</div>
                <div className="text-xs font-bold text-sky-400">
                  {formatLatLon(telemetry.currentLat, telemetry.currentLon)}
                </div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
                <div className="text-[10px] text-slate-400">REMAINING FUEL</div>
                <div className="text-xs sm:text-sm font-bold text-emerald-400">
                  {telemetry.fuelPct}% ({telemetry.fuelRemainingLiters.toLocaleString()} L)
                </div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
                <div className="text-[10px] text-slate-400">ETE / EST. ARRIVAL</div>
                <div className="text-xs sm:text-sm font-bold text-amber-300">
                  {formatFlightDuration(telemetry.estimatedRemainingMin)} · ETA {etaClockStr}
                </div>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 font-telemetry text-center">
              <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-1.5">
                <div className="text-[9px] text-slate-400">DESTINATION</div>
                <div className="text-xs font-semibold text-white truncate">
                  {arrival.name} ({arrival.iata})
                </div>
              </div>
              <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-1.5">
                <div className="text-[9px] text-slate-400">HDG / BRG</div>
                <div className="text-xs font-semibold text-sky-300">
                  {telemetry.headingDeg}° / {telemetry.bearingToDestDeg}°
                </div>
              </div>
              <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-1.5">
                <div className="text-[9px] text-slate-400">ALTITUDE</div>
                <div className="text-xs font-semibold text-white">
                  {altDisplay.toLocaleString()} {altUnit}
                </div>
              </div>
              <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-1.5">
                <div className="text-[9px] text-slate-400">AIRSPEED</div>
                <div className="text-xs font-semibold text-white">
                  {speedDisplay} {speedUnit}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Gate Arrival & Full Landing Performance Scorecard Modal */}
      {ops?.opsPhase === 'ARRIVED' && ops.landingEval && !debriefDismissed && !paused && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#091220] border border-emerald-500/60 rounded-2xl p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-400 flex flex-col items-center justify-center font-display">
                  <span className="text-[10px] text-emerald-300 leading-none">GRADE</span>
                  <span className="text-2xl font-bold text-white leading-none mt-0.5">
                    {ops.landingEval.grade}
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-white tracking-wide">
                    FLIGHT ARRIVAL DEBRIEF
                  </h3>
                  <p className="text-xs font-telemetry text-slate-300">
                    Parked at {arrival.icao} Gate {ops.assignedArrivalGateId} · Overall{' '}
                    <span className="text-emerald-400 font-bold">{ops.landingEval.overallScore}%</span>
                  </p>
                </div>
              </div>
              <Award className="w-7 h-7 text-amber-400" />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 font-telemetry">
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 text-center">
                <div className="text-[10px] text-slate-400">LANDING ACCURACY</div>
                <div className="text-xl font-bold text-sky-400 mt-0.5">
                  {ops.landingEval.accuracyScore}%
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  ±{ops.landingEval.centerlineOffsetM}m CTR
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 text-center">
                <div className="text-[10px] text-slate-400">SMOOTHNESS</div>
                <div className="text-xl font-bold text-emerald-400 mt-0.5">
                  {ops.landingEval.smoothnessScore}%
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {ops.landingEval.touchdownFpm} FPM
                </div>
              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 text-center">
                <div className="text-[10px] text-slate-400">ALIGNMENT</div>
                <div className="text-xl font-bold text-amber-300 mt-0.5">
                  {ops.landingEval.alignmentScore}%
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  ±{ops.landingEval.headingErrorDeg}° HDG
                </div>
              </div>
            </div>

            {(landingRewardInfo || completionInfo) && (
              <div className="mt-4 py-2.5 px-3 rounded-xl bg-slate-900/70 border border-slate-800 flex justify-around font-telemetry">
                <div className="text-center">
                  <div className="text-[10px] text-slate-400">FLIGHT PAYOUT</div>
                  <div className="text-base font-bold text-emerald-400">
                    +$
                    {(
                      (completionInfo?.credits ?? 0) + (landingRewardInfo?.credits ?? 0)
                    ).toLocaleString()}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-[10px] text-slate-400">PILOT XP</div>
                  <div className="text-base font-bold text-sky-400">
                    +{(completionInfo?.xp ?? 0) + (landingRewardInfo?.xp ?? 0)} XP
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2.5 justify-center">
              <button
                type="button"
                onClick={onRestartFlight}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Fly Again
              </button>
              <button
                type="button"
                onClick={() => setDebriefDismissed(true)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-sm cursor-pointer"
              >
                Inspect Gate
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mission / Career Contract Completion Modal */}
      {completionInfo && ops?.opsPhase !== 'ARRIVED' && !paused && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#091220] border border-emerald-500/60 rounded-2xl p-5 sm:p-6 text-center shadow-2xl">
            <CheckCircle2 className="w-11 h-11 text-emerald-400 mx-auto" />
            <h3 className="font-display text-3xl font-bold text-white mt-2.5">
              FLIGHT OBJECTIVE COMPLETE
            </h3>
            <p className="text-sm text-slate-300 mt-1">{completionInfo.title}</p>

            {completionInfo.landingScore !== undefined && completionInfo.landingScore !== null && (
              <div className="mt-3 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-around font-telemetry text-xs">
                <div>
                  <div className="text-[10px] text-slate-400">LANDING SCORE</div>
                  <div className="text-base font-bold text-white">
                    {completionInfo.landingScore}% (Grade {completionInfo.landingGrade})
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">TOUCHDOWN RATE</div>
                  <div className="text-base font-bold text-sky-400">
                    {completionInfo.touchdownFpm} FPM
                  </div>
                </div>
              </div>
            )}

            <div className="mt-3 py-3 border-y border-slate-800 flex justify-around font-telemetry">
              <div>
                <div className="text-[11px] text-slate-400">MONEY EARNED</div>
                <div className="text-lg font-bold text-emerald-400">
                  +${completionInfo.credits.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">PILOT XP</div>
                <div className="text-lg font-bold text-sky-400">
                  +{completionInfo.xp} XP
                </div>
              </div>
            </div>

            {(completionInfo.unlockedAircraftName || completionInfo.unlockedAirportName) && (
              <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 text-xs font-telemetry text-left flex flex-col gap-1">
                <div className="text-amber-300 font-bold">NEW CAREER UNLOCKS AWARDED</div>
                {completionInfo.unlockedAircraftName && (
                  <div className="text-slate-100">
                    Aircraft Unlocked: <span className="text-emerald-300">{completionInfo.unlockedAircraftName}</span>
                  </div>
                )}
                {completionInfo.unlockedAirportName && (
                  <div className="text-slate-100">
                    Airport Unlocked: <span className="text-sky-300">{completionInfo.unlockedAirportName}</span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2.5 justify-center">
              {completionInfo.nextMission && onStartNextMission && (
                <button
                  type="button"
                  onClick={() => onStartNextMission(completionInfo.nextMission!)}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm cursor-pointer"
                >
                  Next Mission ({completionInfo.nextMission.order})
                </button>
              )}
              {onOpenCareer && (
                <button
                  type="button"
                  onClick={onOpenCareer}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
                >
                  Career Hub
                </button>
              )}
              <button
                type="button"
                onClick={onExitToMenu}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause & Mid-Flight Sensitivity Modal */}
      {paused && (
        <div className="pointer-events-auto fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#091220] border border-slate-700 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-bold text-white tracking-wide">
                  FLIGHT PAUSED
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 font-telemetry">
                  {aircraft.name} · {departure.icao} → {arrival.icao}
                </p>
              </div>
              <Plane className="w-6 h-6 text-sky-400" />
            </div>

            {/* Quick Mid-Flight Control Sensitivity Adjustment */}
            <div className="mt-4 p-3 rounded-xl bg-slate-900/90 border border-slate-800">
              <div className="flex items-center justify-between text-xs font-telemetry mb-1.5">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                  Control Sensitivity
                </span>
                <span className="text-sky-400 font-semibold">{sensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.1}
                value={sensitivity}
                onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="text-slate-400">Invert Pitch Axis</span>
                <button
                  type="button"
                  onClick={onToggleInvertPitch}
                  className={`px-2.5 py-1 rounded font-telemetry text-[11px] border cursor-pointer ${
                    invertPitch
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-slate-950 border-slate-700 text-slate-400'
                  }`}
                >
                  {invertPitch ? 'INVERTED' : 'STANDARD'}
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={onTogglePause}
                className="min-h-[44px] w-full px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                Resume Flight
              </button>

              <button
                type="button"
                onClick={onParkAtGate}
                className="min-h-[44px] w-full px-4 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                Park at Gate {telemetry.activeGateId}
              </button>

              <button
                type="button"
                onClick={onRestartFlight}
                className="min-h-[44px] w-full px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Flight
              </button>

              <button
                type="button"
                onClick={onExitToMenu}
                className="min-h-[44px] w-full px-4 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                Exit to Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
