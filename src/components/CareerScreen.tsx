import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  CheckCircle2,
  Compass,
  History,
  Lock,
  Plane,
  PlaneTakeoff,
  RotateCcw,
  ShieldAlert,
  Target,
  Users,
} from 'lucide-react';
import { AIRCRAFT_CATALOG, getAircraftById } from '../data/aircraftCatalog';
import {
  CAREER_CONTRACTS,
  getNextPilotRank,
  getPilotRank,
  MISSIONS_CATALOG,
} from '../data/missionsCatalog';
import {
  AIRPORTS_CATALOG,
  calculateRouteDistanceNm,
  getAirportByIcao,
} from '../data/worldCatalog';
import { getTimeMeta, getWeatherMeta } from '../data/weatherCatalog';
import { CareerContract, CareerProfile, MissionSpec } from '../types/simulator';

type CareerTab = 'missions' | 'contracts' | 'unlocks' | 'history';

interface CareerScreenProps {
  career: CareerProfile;
  onBack: () => void;
  onStartMission: (mission: MissionSpec) => void;
  onStartContract: (contract: CareerContract) => void;
  onUnlockAircraft: (aircraftId: string, cost: number) => void;
  onUnlockAirport: (icao: string, cost: number) => void;
  onResetCareer: () => void;
}

export const CareerScreen: React.FC<CareerScreenProps> = ({
  career,
  onBack,
  onStartMission,
  onStartContract,
  onUnlockAircraft,
  onUnlockAirport,
  onResetCareer,
}) => {
  const [activeTab, setActiveTab] = useState<CareerTab>('missions');
  const [confirmReset, setConfirmReset] = useState(false);

  const nextRecommendedMission =
    MISSIONS_CATALOG.find((m) => !career.completedMissionIds.includes(m.id)) ??
    MISSIONS_CATALOG[0];
  const [selectedMissionId, setSelectedMissionId] = useState<string>(
    nextRecommendedMission.id
  );

  const rank = getPilotRank(career.xp);
  const nextRank = getNextPilotRank(career.xp);
  const xpProgressPct = useMemo(() => {
    if (!nextRank) return 100;
    const span = Math.max(1, nextRank.minXp - rank.minXp);
    return Math.min(100, Math.max(0, Math.round(((career.xp - rank.minXp) / span) * 100)));
  }, [career.xp, rank.minXp, nextRank]);

  const selectedMission =
    MISSIONS_CATALOG.find((m) => m.id === selectedMissionId) ?? MISSIONS_CATALOG[0];

  const missionDep = getAirportByIcao(selectedMission.departureIcao);
  const missionArr = getAirportByIcao(selectedMission.arrivalIcao);
  const missionAc = getAircraftById(selectedMission.recommendedAircraftId);
  const missionDone = career.completedMissionIds.includes(selectedMission.id);
  const missionBestScore = career.missionLandingScores[selectedMission.id];

  const landingStats = useMemo(() => {
    const scored = career.flightHistory.filter((f) => f.landingScore !== null);
    if (scored.length === 0) {
      return { bestScore: null as number | null, avgScore: null as number | null };
    }
    let maxS = 0;
    let sumS = 0;
    for (const f of scored) {
      const s = f.landingScore ?? 0;
      if (s > maxS) maxS = s;
      sumS += s;
    }
    return {
      bestScore: maxS,
      avgScore: Math.round(sumS / scored.length),
    };
  }, [career.flightHistory]);

  return (
    <div className="fixed inset-0 z-30 bg-[#060b14]/94 flex flex-col p-3 sm:p-5 overflow-hidden">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[42px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Main Menu
          </button>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white leading-none">
              FLIGHT CAREER MODE
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-telemetry">
              Level {rank.level} · {rank.title} · {career.completedMissionIds.length}/
              {MISSIONS_CATALOG.length} Missions Cleared
            </p>
          </div>
        </div>

        {/* Pilot Economy & XP Strip */}
        <div className="flex flex-wrap items-center gap-4 sm:gap-5 font-telemetry">
          <div className="hidden md:flex flex-col min-w-[170px]">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>LEVEL {rank.level} XP</span>
              <span className="text-sky-400">
                {nextRank
                  ? `${career.xp.toLocaleString()} / ${nextRank.minXp.toLocaleString()}`
                  : `${career.xp.toLocaleString()} MAX`}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all duration-300"
                style={{ width: `${xpProgressPct}%` }}
              />
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] text-slate-400">MONEY</div>
            <div className="text-sm sm:text-base font-semibold text-emerald-400">
              ${career.credits.toLocaleString()}
            </div>
          </div>

          <div className="text-right hidden sm:block">
            <div className="text-[10px] text-slate-400">UNLOCKS</div>
            <div className="text-xs sm:text-sm font-semibold text-slate-100">
              {career.unlockedAircraftIds.length}/{AIRCRAFT_CATALOG.length} Fleet ·{' '}
              {career.unlockedAirportIds.length}/{AIRPORTS_CATALOG.length} Airports
            </div>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[38px] px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-slate-200 text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Reset saved career progress"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Reset</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onResetCareer();
                  setConfirmReset(false);
                }}
                className="min-h-[36px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 pt-3 pb-1 overflow-x-auto sim-scroll shrink-0">
        {(
          [
            {
              id: 'missions',
              label: `Career Missions (${career.completedMissionIds.length}/12)`,
              icon: Target,
            },
            {
              id: 'contracts',
              label: 'Airline Contracts',
              icon: Briefcase,
            },
            {
              id: 'unlocks',
              label: 'Aircraft & Airport Unlocks',
              icon: Plane,
            },
            {
              id: 'history',
              label: `Flight History & Scores (${career.flightHistory.length})`,
              icon: History,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-sky-500 text-slate-950 border-sky-400'
                  : 'bg-slate-900/90 text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content Area */}
      {activeTab === 'missions' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 overflow-hidden">
          {/* 12-Mission Progression Ladder */}
          <div className="lg:col-span-5 overflow-y-auto sim-scroll pr-1 flex flex-col gap-2">
            {MISSIONS_CATALOG.map((m) => {
              const active = m.id === selectedMission.id;
              const done = career.completedMissionIds.includes(m.id);
              const isNextStep = m.id === nextRecommendedMission.id && !done;
              const score = career.missionLandingScores[m.id];

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMissionId(m.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-800/95 border-sky-400'
                      : 'bg-slate-900/85 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-telemetry text-xs font-bold text-sky-400 shrink-0">
                        {m.order.toString().padStart(2, '0')}.
                      </span>
                      <span className="font-display text-lg font-bold text-white truncate">
                        {m.title}
                      </span>
                    </div>
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : isNextStep ? (
                      <span className="text-[10px] font-telemetry font-bold text-amber-400 shrink-0">
                        NEXT
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400 font-telemetry">
                    <span>{m.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {m.departureIcao === m.arrivalIcao
                        ? m.departureIcao
                        : `${m.departureIcao} → ${m.arrivalIcao}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400">+${m.rewardCredits.toLocaleString()}</span>
                    {score !== undefined && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-300">Best {score}%</span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Selected Mission Briefing, Objectives & Rewards */}
          <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between overflow-y-auto sim-scroll">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-telemetry">
                <span className="text-sky-400 font-semibold">
                  Mission {selectedMission.order.toString().padStart(2, '0')} of 12 ·{' '}
                  {selectedMission.category} · {selectedMission.difficulty}
                </span>
                <span className={missionDone ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                  {missionDone
                    ? `Completed${missionBestScore !== undefined ? ` · Best Score ${missionBestScore}%` : ''}`
                    : 'Not Yet Completed'}
                </span>
              </div>

              <h3 className="font-display text-3xl font-bold text-white mt-1.5">
                {selectedMission.title}
              </h3>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 text-xs text-slate-300 font-telemetry">
                <span>
                  {missionDep.icao === missionArr.icao
                    ? `Airport: ${missionDep.name} (${missionDep.iata})`
                    : `Route: ${missionDep.city} (${missionDep.iata}) → ${missionArr.city} (${missionArr.iata})`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{missionAc.name}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {getTimeMeta(selectedMission.timeOfDay).label} /{' '}
                  {getWeatherMeta(selectedMission.weather).label}
                </span>
              </div>

              {selectedMission.emergencyType && (
                <div className="mt-3 p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/50 flex items-center gap-2 text-xs text-rose-200 font-telemetry">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>
                    Emergency Scenario Active: Engine failure thrust limit &amp; asymmetric yaw
                  </span>
                </div>
              )}

              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                {selectedMission.briefing}
              </p>

              {/* Mission Objectives */}
              <div className="mt-4 pt-4 border-t border-slate-800">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Mission Objectives
                </div>
                <ol className="flex flex-col gap-2 text-sm text-slate-200">
                  {selectedMission.objectives.map((obj, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="font-telemetry text-xs text-sky-400 mt-0.5">
                        0{idx + 1}.
                      </span>
                      <span>{obj}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Flight Rewards Grid */}
              <div className="mt-4 pt-4 border-t border-slate-800">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  Flight Rewards
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-telemetry text-xs">
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-[10px] text-slate-400">MONEY</div>
                    <div className="text-sm font-bold text-emerald-400 mt-0.5">
                      +${selectedMission.rewardCredits.toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-[10px] text-slate-400">PILOT XP</div>
                    <div className="text-sm font-bold text-sky-400 mt-0.5">
                      +{selectedMission.xpReward.toLocaleString()} XP
                    </div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-[10px] text-slate-400">AIRCRAFT UNLOCK</div>
                    <div className="text-xs font-semibold text-amber-300 mt-0.5 truncate">
                      {selectedMission.unlocksAircraftId
                        ? getAircraftById(selectedMission.unlocksAircraftId).name
                        : 'Landing Score Bonus'}
                    </div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5">
                    <div className="text-[10px] text-slate-400">AIRPORT UNLOCK</div>
                    <div className="text-xs font-semibold text-white mt-0.5 truncate">
                      {selectedMission.unlocksAirportIcao
                        ? `${getAirportByIcao(selectedMission.unlocksAirportIcao).city} (${selectedMission.unlocksAirportIcao})`
                        : 'Pilot Reputation +'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
              <div className="text-xs font-telemetry text-slate-400">
                Spawn: {selectedMission.startMode.toUpperCase()} · Progress auto-saved
              </div>
              <button
                type="button"
                onClick={() => onStartMission(selectedMission)}
                className="min-h-[46px] px-6 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-lg font-bold tracking-wider flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <PlaneTakeoff className="w-5 h-5" />
                {missionDone ? 'REPLAY MISSION' : 'START MISSION'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'contracts' && (
        <div className="flex-1 min-h-0 overflow-y-auto sim-scroll pt-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {CAREER_CONTRACTS.map((c) => {
              const dep = getAirportByIcao(c.departureIcao);
              const arr = getAirportByIcao(c.arrivalIcao);
              const ac = getAircraftById(c.aircraftId);
              const dist = calculateRouteDistanceNm(c.departureIcao, c.arrivalIcao);
              const lockedByRank = rank.level < c.minRankLevel;
              const completed = career.completedContractIds.includes(c.id);

              return (
                <div
                  key={c.id}
                  className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs font-telemetry">
                      <span className="text-sky-400">
                        {c.airline} · {c.flightNumber}
                      </span>
                      <span className="text-emerald-400 font-semibold">
                        +${c.payoutCredits.toLocaleString()}
                      </span>
                    </div>

                    <div className="mt-2 font-display text-2xl font-bold text-white tracking-wide">
                      {dep.iata} ({dep.city}) → {arr.iata} ({arr.city})
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-400 font-telemetry">
                      <span>{ac.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{dist.toLocaleString()} NM</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {getTimeMeta(c.timeOfDay).label} / {getWeatherMeta(c.weather).shortLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800">
                    <span className="text-xs text-slate-300 flex items-center gap-1.5 font-telemetry">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      {c.passengers} PAX
                      {completed && <span className="text-emerald-400 ml-1">· Flown</span>}
                    </span>

                    <button
                      type="button"
                      disabled={lockedByRank}
                      onClick={() => onStartContract(c)}
                      className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                        lockedByRank
                          ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          : 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                      }`}
                    >
                      {lockedByRank ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Level {c.minRankLevel} Required
                        </>
                      ) : (
                        <>
                          <PlaneTakeoff className="w-4 h-4" />
                          Accept &amp; Fly
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'unlocks' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 overflow-y-auto sim-scroll">
          {/* Aircraft Unlocks Column */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Plane className="w-4 h-4 text-sky-400" />
                <span>Aircraft Unlocks ({career.unlockedAircraftIds.length}/{AIRCRAFT_CATALOG.length})</span>
              </div>
              <span className="text-xs font-telemetry text-slate-400">
                Buy or earn in Career Missions
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {AIRCRAFT_CATALOG.map((ac) => {
                const owned = career.unlockedAircraftIds.includes(ac.id);
                const canAfford = career.credits >= ac.unlockCost;
                const unlockMission = MISSIONS_CATALOG.find(
                  (m) => m.unlocksAircraftId === ac.id
                );

                return (
                  <div
                    key={ac.id}
                    className="flex items-center justify-between gap-2 py-2 border-b border-slate-800/80 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-100 truncate">
                        {ac.name}
                      </div>
                      <div className="text-[11px] text-slate-400 font-telemetry">
                        {ac.category} · {ac.cruiseSpeedKts} KTS ·{' '}
                        {ac.cargoCapacityTons > 0
                          ? `${ac.cargoCapacityTons}t Cargo`
                          : `${ac.passengerCapacity} PAX`}
                        {unlockMission && !owned ? ` · Mission ${unlockMission.order}` : ''}
                      </div>
                    </div>

                    {owned ? (
                      <span className="text-xs font-telemetry font-medium text-emerald-400 flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Unlocked
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onUnlockAircraft(ac.id, ac.unlockCost)}
                        className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-telemetry font-semibold shrink-0 ${
                          canAfford
                            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        Unlock ${ac.unlockCost.toLocaleString()}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Airport Unlocks Column */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Compass className="w-4 h-4 text-emerald-400" />
                <span>Airport Unlocks ({career.unlockedAirportIds.length}/{AIRPORTS_CATALOG.length})</span>
              </div>
              <span className="text-xs font-telemetry text-slate-400">
                Hub route licenses
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {AIRPORTS_CATALOG.map((ap) => {
                const unlocked = career.unlockedAirportIds.includes(ap.icao);
                const cost = ap.unlockCost ?? 0;
                const reqLevel = ap.minPilotLevel ?? 1;
                const meetsLevel = rank.level >= reqLevel;
                const canAfford = career.credits >= cost && meetsLevel;
                const unlockMission = MISSIONS_CATALOG.find(
                  (m) => m.unlocksAirportIcao === ap.icao
                );

                return (
                  <div
                    key={ap.icao}
                    className="flex items-center justify-between gap-2 py-2 border-b border-slate-800/80 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-100 truncate">
                        {ap.name} ({ap.iata})
                      </div>
                      <div className="text-[11px] text-slate-400 font-telemetry">
                        {ap.city}, {ap.country} · Elev {ap.elevationFt.toLocaleString()} ft
                        {unlockMission && !unlocked ? ` · Mission ${unlockMission.order}` : ''}
                      </div>
                    </div>

                    {unlocked ? (
                      <span className="text-xs font-telemetry font-medium text-emerald-400 flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Unlocked
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onUnlockAirport(ap.icao, cost)}
                        className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-telemetry font-semibold shrink-0 ${
                          canAfford
                            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {!meetsLevel
                          ? `Lv.${reqLevel} Needed`
                          : `$${cost.toLocaleString()}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 pt-3 overflow-hidden">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 shrink-0 font-telemetry">
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] text-slate-400">PILOT LEVEL</div>
              <div className="text-base font-bold text-amber-400 mt-0.5">
                Lv.{rank.level} · {rank.title}
              </div>
            </div>
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] text-slate-400">TOTAL FLIGHTS</div>
              <div className="text-lg font-bold text-white mt-0.5">
                {career.flightsCompleted} ({career.flightHours.toFixed(1)} hrs)
              </div>
            </div>
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] text-slate-400">BEST LANDING SCORE</div>
              <div className="text-lg font-bold text-emerald-400 mt-0.5">
                {landingStats.bestScore !== null ? `${landingStats.bestScore}%` : '—'}
              </div>
            </div>
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3">
              <div className="text-[10px] text-slate-400">AVG LANDING SCORE</div>
              <div className="text-lg font-bold text-sky-400 mt-0.5">
                {landingStats.avgScore !== null ? `${landingStats.avgScore}%` : '—'}
              </div>
            </div>
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 col-span-2 sm:col-span-1">
              <div className="text-[10px] text-slate-400">REPUTATION</div>
              <div className="text-lg font-bold text-emerald-300 mt-0.5">
                {career.reputation}%
              </div>
            </div>
          </div>

          {/* Flight Logbook List */}
          <div className="flex-1 min-h-0 bg-slate-900/90 border border-slate-800 rounded-xl p-4 overflow-y-auto sim-scroll">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Award className="w-4 h-4 text-sky-400" />
                <span>Flight History &amp; Landing Scores</span>
              </div>
              <span className="text-xs font-telemetry text-slate-400">
                Auto-saved after every flight
              </span>
            </div>

            {career.flightHistory.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No flights recorded yet. Launch Mission 01 or any airline route to log your first score and earnings.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {career.flightHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 font-telemetry"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">
                        {entry.flightTitle}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {entry.fromCity} ({entry.fromIcao}) → {entry.toCity} ({entry.toIcao}) ·{' '}
                        {entry.aircraftName} · {getWeatherMeta(entry.weather).shortLabel} ·{' '}
                        {Math.max(1, Math.round(entry.durationSec))}s
                      </div>
                    </div>

                    <div className="flex items-center gap-5 text-right shrink-0">
                      <div>
                        <div className="text-[10px] text-slate-400">LANDING SCORE</div>
                        <div className="text-sm font-bold text-sky-400">
                          {entry.landingScore !== null
                            ? `${entry.landingScore}% (Grade ${entry.landingGrade}) · ${entry.touchdownFpm} FPM`
                            : 'Airborne Sortie'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">REWARD</div>
                        <div className="text-sm font-bold text-emerald-400">
                          +${entry.creditsEarned.toLocaleString()} · +{entry.xpEarned} XP
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
