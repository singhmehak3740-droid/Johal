import { useEffect, useRef, useState } from 'react';
import { AircraftSelectionScreen } from './components/AircraftSelectionScreen';
import { CareerScreen } from './components/CareerScreen';
import { FreeFlightScreen } from './components/FreeFlightScreen';
import { InFlightHUD } from './components/InFlightHUD';
import { LoadingScreen } from './components/LoadingScreen';
import { MainMenu } from './components/MainMenu';
import { MissionsScreen } from './components/MissionsScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { WorldMapScreen } from './components/WorldMapScreen';
import { AIRCRAFT_CATALOG, getAircraftById } from './data/aircraftCatalog';
import { CAREER_CONTRACTS, MISSIONS_CATALOG } from './data/missionsCatalog';
import { calculateRouteDistanceNm, getAirportByIcao } from './data/worldCatalog';
import { SimulatorEngine } from './engine/SimulatorEngine';
import {
  AircraftSpec,
  CameraMode,
  CareerContract,
  CareerProfile,
  FlightLaunchConfig,
  FlightStartMode,
  FlightTelemetry,
  MenuScreen,
  MissionSpec,
  SimulatorSettings,
  TimeOfDay,
  WeatherPreset,
} from './types/simulator';
import {
  DEFAULT_CAREER,
  DEFAULT_SETTINGS,
  loadCareer,
  loadSettings,
  saveCareer,
  saveSettings,
} from './utils/storage';

const INITIAL_TELEMETRY: FlightTelemetry = {
  airspeedKts: 0,
  groundSpeedKts: 0,
  altitudeFt: 0,
  aglFt: 0,
  verticalSpeedFpm: 0,
  headingDeg: 270,
  pitchDeg: 0,
  rollDeg: 0,
  throttlePct: 4,
  flapsIndex: 0,
  flapsDeg: 0,
  gearDown: true,
  brakesOn: true,
  airBrakesOn: false,
  enginesRunning: true,
  onGround: true,
  fuelPct: 94,
  totalMassKg: 68000,
  aoaDeg: 0,
  windSpeedKts: 8,
  windCrossKts: 0,
  gForce: 1.0,
  stallWarning: false,
  overspeedWarning: false,
  distanceToDestNm: 3000,
  bearingToDestDeg: 51,
  phase: 'PARKED_GATE',
  flightTimeSec: 0,
  autopilotHold: false,
  worldZone: 'INTERNATIONAL AIRPORT COMPLEX',
  activeGateId: 'A4',
  nearestGateId: 'A4',
  nearestGateDistM: 0,
  dockedAtGate: true,
  currentLat: 31.7096,
  currentLon: 74.7973,
  fuelRemainingLiters: 22428,
  estimatedRemainingMin: 42,
  routeProgressPct: 0,
  realRouteDistNm: 225,
  realDistRemainingNm: 225,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SimulatorEngine | null>(null);

  const [screen, setScreen] = useState<MenuScreen>('loading');
  const [loadProgress, setLoadProgress] = useState(8);
  const [loadStage, setLoadStage] = useState('Initializing flight simulator');
  const [contextLost, setContextLost] = useState(false);

  const [settings, setSettings] = useState<SimulatorSettings>(() => loadSettings());
  const [career, setCareer] = useState<CareerProfile>(() => loadCareer());

  const [selectedAircraftId, setSelectedAircraftId] = useState<string>(
    'skyliner-a320'
  );
  const [departureIcao, setDepartureIcao] = useState<string>('VIAR');
  const [arrivalIcao, setArrivalIcao] = useState<string>('VIDP');
  const [selectedGateId, setSelectedGateId] = useState<string>('A4');
  const [quickStartMode, setQuickStartMode] = useState<FlightStartMode>('gate');

  const [activeLaunch, setActiveLaunch] = useState<FlightLaunchConfig | null>(null);
  const [flightTimeOfDay, setFlightTimeOfDay] = useState<TimeOfDay>('afternoon');
  const [flightWeather, setFlightWeather] = useState<WeatherPreset>('cloudy');
  const [cameraMode, setCameraMode] = useState<CameraMode>('gate');
  const [paused, setPaused] = useState(false);
  const [missionCompleted, setMissionCompleted] = useState(false);
  const [completionSummary, setCompletionSummary] = useState<{
    title: string;
    credits: number;
    xp: number;
    landingScore?: number | null;
    landingGrade?: 'S' | 'A' | 'B' | 'C' | null;
    touchdownFpm?: number | null;
    unlockedAircraftName?: string;
    unlockedAirportName?: string;
    nextMission?: MissionSpec | null;
  } | null>(null);
  const [landingRewardInfo, setLandingRewardInfo] = useState<{ credits: number; xp: number } | null>(
    null
  );
  const [routeSavedForFlight, setRouteSavedForFlight] = useState(false);
  const [telemetry, setTelemetry] = useState<FlightTelemetry>(INITIAL_TELEMETRY);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const selectedAircraft = getAircraftById(selectedAircraftId);
  const departureAirport = getAirportByIcao(departureIcao);
  const arrivalAirport = getAirportByIcao(arrivalIcao);

  // Detect touch device & portrait orientation for Android mobile landscape awareness
  useEffect(() => {
    const checkViewport = () => {
      setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
      setIsPortraitMobile(
        window.innerHeight > window.innerWidth && window.innerWidth < 768
      );
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  // Initialize isolated Three.js WebGL engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SimulatorEngine(
      container,
      getAircraftById(selectedAircraftId),
      getAirportByIcao(departureIcao),
      settings,
      {
        onTelemetry: (t) => setTelemetry(t),
        onContextIssue: (lost) => setContextLost(lost),
        onProgress: (pct, stage) => {
          setLoadProgress(pct);
          setLoadStage(stage);
        },
      }
    );
    engineRef.current = engine;

    const timer = window.setTimeout(() => {
      setScreen('main');
    }, 1150);

    return () => {
      window.clearTimeout(timer);
      engine.dispose();
      engineRef.current = null;
    };
    // Mount once for stable 60fps WebGL canvas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mission, career contract & City-to-City destination landing progress persistence
  useEffect(() => {
    if (screen !== 'in-flight' || !activeLaunch) return;

    const ops = telemetry.flightOps;
    const depAp = getAirportByIcao(activeLaunch.departureIcao);
    const arrAp = getAirportByIcao(activeLaunch.arrivalIcao);
    const ac = getAircraftById(activeLaunch.aircraftId);
    const rDist = calculateRouteDistanceNm(depAp.icao, arrAp.icao);

    // Save Free Flight completed route & log into Flight History once pilot lands and slows down safely
    if (
      activeLaunch.mode === 'free' &&
      ops?.landingEval &&
      (ops.opsPhase === 'TAXI_IN' || ops.opsPhase === 'ARRIVED') &&
      !routeSavedForFlight
    ) {
      setRouteSavedForFlight(true);
      const evalRes = ops.landingEval;
      const routeKey = `${depAp.icao}-${arrAp.icao}`;
      const freeCredits = 6000 + Math.round(evalRes.overallScore * 120);
      const freeXp = 220 + Math.round(evalRes.overallScore * 3.5);

      setCareer((prev) => {
        const filtered = prev.completedRoutes.filter((r) => r.routeKey !== routeKey);
        const existing = prev.completedRoutes.find((r) => r.routeKey === routeKey);
        const bestScore = existing
          ? Math.max(existing.landingScore, evalRes.overallScore)
          : evalRes.overallScore;
        const bestGrade =
          bestScore >= 90 ? 'S' : bestScore >= 78 ? 'A' : bestScore >= 62 ? 'B' : 'C';

        const next: CareerProfile = {
          ...prev,
          credits: prev.credits + freeCredits,
          xp: prev.xp + freeXp,
          flightsCompleted: prev.flightsCompleted + 1,
          flightHours: Number(
            (prev.flightHours + Math.max(0.2, telemetry.flightTimeSec / 3600)).toFixed(1)
          ),
          reputation: Math.min(100, prev.reputation + (evalRes.overallScore >= 80 ? 2 : 1)),
          completedRoutes: [
            ...filtered,
            {
              routeKey,
              fromIcao: depAp.icao,
              toIcao: arrAp.icao,
              fromCity: depAp.city,
              toCity: arrAp.city,
              aircraftName: ac.name,
              completedAtIso: new Date().toISOString(),
              landingGrade: bestGrade,
              landingScore: bestScore,
              distanceNm: rDist,
              durationSec: telemetry.flightTimeSec,
            },
          ],
          flightHistory: [
            {
              id: `fh-${Date.now()}`,
              flightTitle:
                depAp.icao === arrAp.icao
                  ? `${depAp.city} Pattern Landing`
                  : `${depAp.city} to ${arrAp.city}`,
              mode: 'free' as const,
              fromIcao: depAp.icao,
              toIcao: arrAp.icao,
              fromCity: depAp.city,
              toCity: arrAp.city,
              aircraftId: ac.id,
              aircraftName: ac.name,
              weather: flightWeather,
              timeOfDay: flightTimeOfDay,
              completedAtIso: new Date().toISOString(),
              durationSec: telemetry.flightTimeSec,
              distanceNm: rDist,
              landingScore: evalRes.overallScore,
              landingGrade: evalRes.grade,
              touchdownFpm: evalRes.touchdownFpm,
              creditsEarned: freeCredits,
              xpEarned: freeXp,
            },
            ...prev.flightHistory,
          ].slice(0, 50),
        };
        saveCareer(next);
        return next;
      });
    }

    if (ops?.opsPhase === 'ARRIVED' && ops.landingEval && !landingRewardInfo) {
      const scoreCredits = Math.round(ops.landingEval.overallScore * 18);
      const scoreXp = Math.round(ops.landingEval.overallScore * 4.5);
      setLandingRewardInfo({ credits: scoreCredits, xp: scoreXp });
      setCareer((prev) => {
        const next: CareerProfile = {
          ...prev,
          credits: prev.credits + scoreCredits,
          xp: prev.xp + scoreXp,
        };
        saveCareer(next);
        return next;
      });
    }

    if (missionCompleted) return;

    if (activeLaunch.missionId) {
      const mission = MISSIONS_CATALOG.find((m) => m.id === activeLaunch.missionId);
      if (!mission) return;

      if (telemetry.missionStatus?.completed) {
        setMissionCompleted(true);
        const evalRes = ops?.landingEval ?? null;
        const landingBonusCredits = evalRes ? Math.round(evalRes.overallScore * 95) : 0;
        const landingBonusXp = evalRes ? Math.round(evalRes.overallScore * 2.5) : 0;
        const already = career.completedMissionIds.includes(mission.id);
        const earnedCredits =
          (already ? Math.round(mission.rewardCredits * 0.5) : mission.rewardCredits) +
          landingBonusCredits;
        const earnedXp =
          (already ? Math.round(mission.xpReward * 0.5) : mission.xpReward) +
          landingBonusXp;

        const nextMission =
          MISSIONS_CATALOG.find((m) => m.order === mission.order + 1) ?? null;

        let unlockedAircraftName: string | undefined;
        if (mission.unlocksAircraftId && !career.unlockedAircraftIds.includes(mission.unlocksAircraftId)) {
          unlockedAircraftName = getAircraftById(mission.unlocksAircraftId).name;
        }
        let unlockedAirportName: string | undefined;
        if (mission.unlocksAirportIcao && !career.unlockedAirportIds.includes(mission.unlocksAirportIcao)) {
          const ap = getAirportByIcao(mission.unlocksAirportIcao);
          unlockedAirportName = `${ap.name} (${ap.iata})`;
        }

        setCompletionSummary({
          title: `Mission ${mission.order.toString().padStart(2, '0')}: ${mission.title}`,
          credits: earnedCredits,
          xp: earnedXp,
          landingScore: evalRes?.overallScore ?? null,
          landingGrade: evalRes?.grade ?? null,
          touchdownFpm: evalRes?.touchdownFpm ?? null,
          unlockedAircraftName,
          unlockedAirportName,
          nextMission,
        });

        setCareer((prev) => {
          const acSet = new Set(prev.unlockedAircraftIds);
          if (mission.unlocksAircraftId) acSet.add(mission.unlocksAircraftId);
          const apSet = new Set(prev.unlockedAirportIds);
          apSet.add(depAp.icao);
          apSet.add(arrAp.icao);
          if (mission.unlocksAirportIcao) apSet.add(mission.unlocksAirportIcao);

          const nextScores = { ...prev.missionLandingScores };
          if (evalRes) {
            nextScores[mission.id] = Math.max(
              nextScores[mission.id] ?? 0,
              evalRes.overallScore
            );
          }

          let nextRoutes = prev.completedRoutes;
          if (depAp.icao !== arrAp.icao && evalRes) {
            const routeKey = `${depAp.icao}-${arrAp.icao}`;
            const filtered = prev.completedRoutes.filter((r) => r.routeKey !== routeKey);
            const existing = prev.completedRoutes.find((r) => r.routeKey === routeKey);
            const bestScore = existing
              ? Math.max(existing.landingScore, evalRes.overallScore)
              : evalRes.overallScore;
            const bestGrade =
              bestScore >= 90 ? 'S' : bestScore >= 78 ? 'A' : bestScore >= 62 ? 'B' : 'C';
            nextRoutes = [
              ...filtered,
              {
                routeKey,
                fromIcao: depAp.icao,
                toIcao: arrAp.icao,
                fromCity: depAp.city,
                toCity: arrAp.city,
                aircraftName: ac.name,
                completedAtIso: new Date().toISOString(),
                landingGrade: bestGrade,
                landingScore: bestScore,
                distanceNm: rDist,
                durationSec: telemetry.flightTimeSec,
              },
            ];
          }

          const next: CareerProfile = {
            ...prev,
            credits: prev.credits + earnedCredits,
            xp: prev.xp + earnedXp,
            flightsCompleted: prev.flightsCompleted + 1,
            flightHours: Number(
              (prev.flightHours + Math.max(0.2, telemetry.flightTimeSec / 3600)).toFixed(1)
            ),
            reputation: Math.min(
              100,
              prev.reputation + (evalRes && evalRes.overallScore >= 80 ? 2 : 1)
            ),
            unlockedAircraftIds: Array.from(acSet),
            unlockedAirportIds: Array.from(apSet),
            completedMissionIds: already
              ? prev.completedMissionIds
              : [...prev.completedMissionIds, mission.id],
            completedRoutes: nextRoutes,
            missionLandingScores: nextScores,
            flightHistory: [
              {
                id: `fh-${Date.now()}`,
                flightTitle: `Mission ${mission.order.toString().padStart(2, '0')}: ${mission.title}`,
                mode: 'mission' as const,
                fromIcao: depAp.icao,
                toIcao: arrAp.icao,
                fromCity: depAp.city,
                toCity: arrAp.city,
                aircraftId: ac.id,
                aircraftName: ac.name,
                weather: flightWeather,
                timeOfDay: flightTimeOfDay,
                completedAtIso: new Date().toISOString(),
                durationSec: telemetry.flightTimeSec,
                distanceNm: rDist,
                landingScore: evalRes?.overallScore ?? null,
                landingGrade: evalRes?.grade ?? null,
                touchdownFpm: evalRes?.touchdownFpm ?? null,
                creditsEarned: earnedCredits,
                xpEarned: earnedXp,
              },
              ...prev.flightHistory,
            ].slice(0, 50),
          };
          saveCareer(next);
          return next;
        });
      }
      return;
    }

    if (activeLaunch.contractId) {
      const contract = CAREER_CONTRACTS.find((c) => c.id === activeLaunch.contractId);
      if (!contract) return;

      const landedSafely =
        Boolean(ops?.landingEval) && telemetry.onGround && telemetry.groundSpeedKts <= 35;

      if (landedSafely && ops?.landingEval) {
        const evalRes = ops.landingEval;
        const landingBonusCredits = Math.round(evalRes.overallScore * 110);
        const earnedCredits = contract.payoutCredits + landingBonusCredits;
        const earnedXp = 950 + Math.round(evalRes.overallScore * 3.5);

        setMissionCompleted(true);
        setCompletionSummary({
          title: `${contract.airline} ${contract.flightNumber}`,
          credits: earnedCredits,
          xp: earnedXp,
          landingScore: evalRes.overallScore,
          landingGrade: evalRes.grade,
          touchdownFpm: evalRes.touchdownFpm,
        });

        setCareer((prev) => {
          const already = prev.completedContractIds.includes(contract.id);
          const apSet = new Set(prev.unlockedAirportIds);
          apSet.add(depAp.icao);
          apSet.add(arrAp.icao);
          const routeKey = `${depAp.icao}-${arrAp.icao}`;
          const filtered = prev.completedRoutes.filter((r) => r.routeKey !== routeKey);
          const existing = prev.completedRoutes.find((r) => r.routeKey === routeKey);
          const bestScore = existing
            ? Math.max(existing.landingScore, evalRes.overallScore)
            : evalRes.overallScore;
          const bestGrade =
            bestScore >= 90 ? 'S' : bestScore >= 78 ? 'A' : bestScore >= 62 ? 'B' : 'C';

          const next: CareerProfile = {
            ...prev,
            credits: prev.credits + earnedCredits,
            xp: prev.xp + earnedXp,
            flightsCompleted: prev.flightsCompleted + 1,
            flightHours: Number(
              (prev.flightHours + Math.max(0.3, telemetry.flightTimeSec / 3600)).toFixed(1)
            ),
            reputation: Math.min(100, prev.reputation + (evalRes.overallScore >= 80 ? 2 : 1)),
            unlockedAirportIds: Array.from(apSet),
            completedContractIds: already
              ? prev.completedContractIds
              : [...prev.completedContractIds, contract.id],
            completedRoutes: [
              ...filtered,
              {
                routeKey,
                fromIcao: depAp.icao,
                toIcao: arrAp.icao,
                fromCity: depAp.city,
                toCity: arrAp.city,
                aircraftName: ac.name,
                completedAtIso: new Date().toISOString(),
                landingGrade: bestGrade,
                landingScore: bestScore,
                distanceNm: rDist,
                durationSec: telemetry.flightTimeSec,
              },
            ],
            flightHistory: [
              {
                id: `fh-${Date.now()}`,
                flightTitle: `${contract.airline} ${contract.flightNumber}`,
                mode: 'career' as const,
                fromIcao: depAp.icao,
                toIcao: arrAp.icao,
                fromCity: depAp.city,
                toCity: arrAp.city,
                aircraftId: ac.id,
                aircraftName: ac.name,
                weather: flightWeather,
                timeOfDay: flightTimeOfDay,
                completedAtIso: new Date().toISOString(),
                durationSec: telemetry.flightTimeSec,
                distanceNm: rDist,
                landingScore: evalRes.overallScore,
                landingGrade: evalRes.grade,
                touchdownFpm: evalRes.touchdownFpm,
                creditsEarned: earnedCredits,
                xpEarned: earnedXp,
              },
              ...prev.flightHistory,
            ].slice(0, 50),
          };
          saveCareer(next);
          return next;
        });
      }
    }
  }, [
    screen,
    activeLaunch,
    telemetry,
    missionCompleted,
    landingRewardInfo,
    routeSavedForFlight,
    career.completedMissionIds,
    career.unlockedAircraftIds,
    career.unlockedAirportIds,
    flightWeather,
    flightTimeOfDay,
  ]);

  // Sync simulation pause state with WebGL engine
  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  // Keyboard action bindings during flight (G, F, B, X, M, C, P, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen !== 'in-flight') return;
      const engine = engineRef.current;
      if (!engine) return;

      if (e.code === 'Escape') {
        setPaused((p) => !p);
        return;
      }
      if (paused) return;

      if (e.code === 'KeyG') {
        engine.physics.toggleGear();
        engine.audio.playGearSound();
      } else if (e.code === 'KeyF') {
        engine.physics.cycleFlaps();
        engine.audio.playClick();
      } else if (e.code === 'KeyB') {
        engine.physics.toggleBrakes();
        engine.audio.playClick();
      } else if (e.code === 'KeyX') {
        engine.physics.toggleAirBrakes();
        engine.audio.playClick();
      } else if (e.code === 'KeyM') {
        const running = engine.physics.toggleEngines();
        engine.audio.playEngineIgnition(running);
      } else if (e.code === 'KeyC') {
        setCameraMode(engine.cycleCameraMode());
        engine.audio.playClick();
      } else if (e.code === 'KeyP') {
        engine.physics.toggleAutopilot();
        engine.audio.playClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, paused]);

  const requestLandscapeFullscreen = async () => {
    engineRef.current?.audio.playClick();
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      const orient = screenOrientationLock();
      if (orient) await orient;
    } catch {
      // Orientation lock is only allowed on supporting mobile browsers in fullscreen
    }
  };

  const screenOrientationLock = (): Promise<void> | null => {
    const s = window.screen as unknown as {
      orientation?: { lock?: (mode: string) => Promise<void> };
    };
    if (s.orientation?.lock) {
      return s.orientation.lock('landscape');
    }
    return null;
  };

  const handleUpdateSettings = (next: SimulatorSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleCycleTimeOfDay = () => {
    const order: TimeOfDay[] = ['morning', 'afternoon', 'sunset', 'night'];
    const nextTime = order[(order.indexOf(settings.timeOfDay) + 1) % order.length];
    engineRef.current?.audio.playClick();
    handleUpdateSettings({ ...settings, timeOfDay: nextTime });
  };

  const handleToggleMute = () => {
    const nextMuted = !settings.muted;
    handleUpdateSettings({ ...settings, muted: nextMuted });
  };

  const handleSelectAircraft = (aircraft: AircraftSpec) => {
    engineRef.current?.audio.playClick();
    setSelectedAircraftId(aircraft.id);
    engineRef.current?.loadPlayerAircraft(aircraft);
  };

  const handleUnlockAircraft = (aircraftId: string, cost: number) => {
    if (career.credits < cost || career.unlockedAircraftIds.includes(aircraftId)) return;
    engineRef.current?.audio.playClick();
    const next: CareerProfile = {
      ...career,
      credits: career.credits - cost,
      unlockedAircraftIds: [...career.unlockedAircraftIds, aircraftId],
    };
    setCareer(next);
    saveCareer(next);
  };

  const handleUnlockAirport = (icao: string, cost: number) => {
    if (career.credits < cost || career.unlockedAirportIds.includes(icao)) return;
    engineRef.current?.audio.playClick();
    const next: CareerProfile = {
      ...career,
      credits: career.credits - cost,
      unlockedAirportIds: [...career.unlockedAirportIds, icao],
    };
    setCareer(next);
    saveCareer(next);
  };

  const handleResetCareer = () => {
    engineRef.current?.audio.playClick();
    setCareer(DEFAULT_CAREER);
    saveCareer(DEFAULT_CAREER);
  };

  const handleSelectDeparture = (icao: string) => {
    engineRef.current?.audio.playClick();
    const airport = getAirportByIcao(icao);
    const nextGate =
      airport.gates.find((g) => g.id === selectedGateId)?.id ??
      airport.gates.find((g) => g.id === 'A4')?.id ??
      airport.gates[0]?.id ??
      'A1';
    setDepartureIcao(icao);
    setSelectedGateId(nextGate);
    engineRef.current?.loadAirportScene(airport, nextGate);
  };

  const handleSelectGate = (gateId: string) => {
    engineRef.current?.audio.playClick();
    setSelectedGateId(gateId);
    engineRef.current?.setParkingGate(gateId);
  };

  const launchSimulation = (config: FlightLaunchConfig) => {
    const ac = getAircraftById(config.aircraftId);
    const dep = getAirportByIcao(config.departureIcao);
    const arr = getAirportByIcao(config.arrivalIcao);
    const dist = calculateRouteDistanceNm(config.departureIcao, config.arrivalIcao);
    const gateId =
      config.gateId ??
      dep.gates.find((g) => g.id === selectedGateId)?.id ??
      dep.gates.find((g) => g.id === 'A4')?.id ??
      dep.gates[0]?.id ??
      'A1';

    setSelectedAircraftId(ac.id);
    setDepartureIcao(dep.icao);
    setArrivalIcao(arr.icao);
    setSelectedGateId(gateId);
    setFlightTimeOfDay(config.timeOfDay);
    setFlightWeather(config.weather);
    setActiveLaunch({ ...config, gateId });
    setPaused(false);
    setMissionCompleted(false);
    setCompletionSummary(null);
    setLandingRewardInfo(null);
    setRouteSavedForFlight(false);
    setCameraMode('chase');
    setScreen('in-flight');

    engineRef.current?.launchFlight({ ...config, gateId }, ac, dep, arr, dist);
  };

  const handleExitToMenu = () => {
    engineRef.current?.audio.playClick();
    setPaused(false);
    setMissionCompleted(false);
    setCompletionSummary(null);
    setLandingRewardInfo(null);
    setRouteSavedForFlight(false);
    setCameraMode('gate');
    engineRef.current?.enterGateShowcase();
    setScreen('main');
  };

  const handleStartMission = (mission: MissionSpec) => {
    launchSimulation({
      mode: 'mission',
      departureIcao: mission.departureIcao,
      arrivalIcao: mission.arrivalIcao,
      aircraftId: mission.recommendedAircraftId,
      timeOfDay: mission.timeOfDay,
      weather: mission.weather,
      startMode: mission.startMode,
      missionId: mission.id,
    });
  };

  const handleStartContract = (contract: CareerContract) => {
    launchSimulation({
      mode: 'career',
      departureIcao: contract.departureIcao,
      arrivalIcao: contract.arrivalIcao,
      aircraftId: contract.aircraftId,
      timeOfDay: contract.timeOfDay,
      weather: contract.weather,
      startMode: 'runway',
      contractId: contract.id,
    });
  };

  const activeMission =
    activeLaunch?.missionId
      ? MISSIONS_CATALOG.find((m) => m.id === activeLaunch.missionId) ?? null
      : null;

  const completionInfo = missionCompleted ? completionSummary : null;

  const showTouch =
    settings.showTouchControls === 'always' ||
    (settings.showTouchControls === 'auto' && isTouchDevice);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#060b14]">
      {/* Isolated WebGL Three.js Canvas Mount */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Android Mobile Portrait Orientation Advisory */}
      {isPortraitMobile && screen !== 'loading' && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 bg-amber-500 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 shadow-lg whitespace-nowrap">
          <span>Rotate device to Landscape for full cockpit controls</span>
          <button
            type="button"
            onClick={requestLandscapeFullscreen}
            className="underline font-bold cursor-pointer"
          >
            Lock
          </button>
        </div>
      )}

      {/* WebGL Context Lost Recovery Banner */}
      {contextLost && (
        <div className="fixed inset-0 z-50 bg-[#060b14]/95 flex items-center justify-center p-6 text-center">
          <div className="max-w-sm bg-slate-900 border border-slate-700 rounded-xl p-5">
            <h3 className="font-display text-xl font-bold text-white">
              Graphics Context Paused
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Waiting for device GPU context restoration...
            </p>
          </div>
        </div>
      )}

      {/* Screen Router */}
      {screen === 'loading' && (
        <LoadingScreen progress={loadProgress} stage={loadStage} />
      )}

      {screen === 'main' && (
        <MainMenu
          selectedAircraft={selectedAircraft}
          departureAirport={departureAirport}
          arrivalAirport={arrivalAirport}
          selectedGateId={selectedGateId}
          quickStartMode={quickStartMode}
          career={career}
          timeOfDay={settings.timeOfDay}
          muted={settings.muted}
          onNavigate={(next) => {
            engineRef.current?.audio.playClick();
            if (next === 'aircraft') {
              engineRef.current?.enterHangarMode();
            }
            setScreen(next);
          }}
          onSelectQuickStartMode={(mode) => {
            engineRef.current?.audio.playClick();
            setQuickStartMode(mode);
          }}
          onPlayQuick={() =>
            launchSimulation({
              mode: 'free',
              departureIcao,
              arrivalIcao,
              aircraftId: selectedAircraftId,
              timeOfDay: settings.timeOfDay,
              weather: settings.weather,
              startMode: quickStartMode,
              gateId: selectedGateId,
            })
          }
          onSelectDeparture={handleSelectDeparture}
          onSelectGate={handleSelectGate}
          onCycleTimeOfDay={handleCycleTimeOfDay}
          onToggleMute={handleToggleMute}
          onRequestLandscapeFullscreen={requestLandscapeFullscreen}
        />
      )}

      {screen === 'career' && (
        <CareerScreen
          career={career}
          onBack={() => {
            engineRef.current?.audio.playClick();
            setScreen('main');
          }}
          onStartMission={handleStartMission}
          onStartContract={handleStartContract}
          onUnlockAircraft={handleUnlockAircraft}
          onUnlockAirport={handleUnlockAirport}
          onResetCareer={handleResetCareer}
        />
      )}

      {screen === 'free-flight' && (
        <FreeFlightScreen
          initialAircraftId={selectedAircraftId}
          initialDepartureIcao={departureIcao}
          initialArrivalIcao={arrivalIcao}
          initialGateId={selectedGateId}
          initialTimeOfDay={settings.timeOfDay}
          initialWeather={settings.weather}
          completedRoutes={career.completedRoutes}
          onBack={() => {
            engineRef.current?.audio.playClick();
            setScreen('main');
          }}
          onLaunch={launchSimulation}
        />
      )}

      {screen === 'missions' && (
        <MissionsScreen
          completedMissionIds={career.completedMissionIds}
          onBack={() => {
            engineRef.current?.audio.playClick();
            setScreen('main');
          }}
          onStartMission={handleStartMission}
        />
      )}

      {screen === 'aircraft' && (
        <AircraftSelectionScreen
          selectedAircraftId={selectedAircraftId}
          unlockedIds={career.unlockedAircraftIds}
          credits={career.credits}
          onSelect={handleSelectAircraft}
          onUnlock={handleUnlockAircraft}
          onOrbitDrag={(dy, dp) => engineRef.current?.adjustHangarOrbit(dy, dp)}
          onZoomWheel={(d) => engineRef.current?.adjustHangarZoom(d)}
          onToggleAutoRotate={(en) => engineRef.current?.setHangarAutoRotate(en)}
          onToggleGear={(down) => engineRef.current?.setHangarGearDown(down)}
          onSetFlapsIndex={(idx) => engineRef.current?.setHangarFlapsIndex(idx)}
          onToggleLights={(on) => engineRef.current?.setHangarLightsOn(on)}
          onToggleSurfaceTest={(active) => engineRef.current?.setHangarSurfaceTest(active)}
          onToggleCockpitInspect={(inspect) => engineRef.current?.setHangarCockpitInspect(inspect)}
          onBack={() => {
            engineRef.current?.audio.playClick();
            engineRef.current?.enterGateShowcase();
            setScreen('main');
          }}
        />
      )}

      {screen === 'world-map' && (
        <WorldMapScreen
          departureIcao={departureIcao}
          arrivalIcao={arrivalIcao}
          selectedAircraft={selectedAircraft}
          completedRoutes={career.completedRoutes}
          unlockedAirportIds={career.unlockedAirportIds}
          onSelectDeparture={handleSelectDeparture}
          onSelectArrival={(icao) => {
            engineRef.current?.audio.playClick();
            setArrivalIcao(icao);
          }}
          onLaunchRoute={() =>
            launchSimulation({
              mode: 'free',
              departureIcao,
              arrivalIcao,
              aircraftId: selectedAircraftId,
              timeOfDay: settings.timeOfDay,
              weather: settings.weather,
              startMode: 'runway',
            })
          }
          onBack={() => {
            engineRef.current?.audio.playClick();
            setScreen('main');
          }}
        />
      )}

      {screen === 'settings' && (
        <SettingsScreen
          settings={settings}
          onChange={handleUpdateSettings}
          onResetDefaults={() => handleUpdateSettings(DEFAULT_SETTINGS)}
          onRequestLandscapeFullscreen={requestLandscapeFullscreen}
          onBack={() => {
            engineRef.current?.audio.playClick();
            setScreen('main');
          }}
        />
      )}

      {screen === 'in-flight' && (
        <InFlightHUD
          telemetry={telemetry}
          aircraft={selectedAircraft}
          departure={departureAirport}
          arrival={arrivalAirport}
          cameraMode={cameraMode}
          timeOfDay={flightTimeOfDay}
          weather={flightWeather}
          unitSystem={settings.unitSystem}
          sensitivity={settings.sensitivity}
          invertPitch={settings.invertPitch}
          showTouchControls={showTouch}
          muted={settings.muted}
          paused={paused}
          activeMission={activeMission}
          completionInfo={completionInfo}
          landingRewardInfo={landingRewardInfo}
          onSetThrottle={(val) => engineRef.current?.physics.setThrottle(val)}
          onTouchStick={(pitch, roll) =>
            engineRef.current?.setTouchInputs({ pitch, roll })
          }
          onTouchRudder={(yaw) => engineRef.current?.setTouchInputs({ yaw })}
          onToggleAirBrakes={() => {
            engineRef.current?.physics.toggleAirBrakes();
            engineRef.current?.audio.playClick();
          }}
          onToggleEngines={() => {
            if (engineRef.current) {
              const running = engineRef.current.physics.toggleEngines();
              engineRef.current.audio.playEngineIgnition(running);
            }
          }}
          onToggleGear={() => {
            engineRef.current?.physics.toggleGear();
            engineRef.current?.audio.playGearSound();
          }}
          onCycleFlaps={() => {
            engineRef.current?.physics.cycleFlaps();
            engineRef.current?.audio.playClick();
          }}
          onToggleBrakes={() => {
            engineRef.current?.physics.toggleBrakes();
            engineRef.current?.audio.playClick();
          }}
          onToggleAutopilot={() => {
            engineRef.current?.physics.toggleAutopilot();
            engineRef.current?.audio.playClick();
          }}
          onRequestAtcTakeoff={() => engineRef.current?.requestTakeoffClearance()}
          onRequestAtcLanding={() => engineRef.current?.requestLandingClearance()}
          onCycleCamera={() => {
            if (engineRef.current) {
              setCameraMode(engineRef.current.cycleCameraMode());
              engineRef.current.audio.playClick();
            }
          }}
          onSelectCameraMode={(mode) => {
            if (engineRef.current) {
              engineRef.current.setCameraMode(mode);
              setCameraMode(mode);
              engineRef.current.audio.playClick();
            }
          }}
          onChangeSensitivity={(val) =>
            handleUpdateSettings({ ...settings, sensitivity: val })
          }
          onToggleInvertPitch={() =>
            handleUpdateSettings({ ...settings, invertPitch: !settings.invertPitch })
          }
          onToggleMute={handleToggleMute}
          onChangeWeatherAndTime={(nextTime, nextWeather) => {
            engineRef.current?.audio.playClick();
            setFlightTimeOfDay(nextTime);
            setFlightWeather(nextWeather);
            engineRef.current?.setWeatherAndTime(nextTime, nextWeather);
          }}
          onTogglePause={() => setPaused((p) => !p)}
          onParkAtGate={() => {
            engineRef.current?.audio.playClick();
            engineRef.current?.parkAircraftAtGate(selectedGateId);
            engineRef.current?.setCameraMode('gate');
            setCameraMode('gate');
            setPaused(false);
          }}
          onRestartFlight={() => activeLaunch && launchSimulation(activeLaunch)}
          onStartNextMission={(m) => handleStartMission(m)}
          onOpenCareer={() => {
            engineRef.current?.audio.playClick();
            setPaused(false);
            setMissionCompleted(false);
            setCompletionSummary(null);
            setCameraMode('gate');
            engineRef.current?.enterGateShowcase();
            setScreen('career');
          }}
          onExitToMenu={handleExitToMenu}
        />
      )}
    </div>
  );
}
