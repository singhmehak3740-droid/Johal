import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, PlaneTakeoff } from 'lucide-react';
import { getAircraftById } from '../data/aircraftCatalog';
import { MISSIONS_CATALOG } from '../data/missionsCatalog';
import { getAirportByIcao } from '../data/worldCatalog';
import { MissionSpec } from '../types/simulator';

interface MissionsScreenProps {
  completedMissionIds: string[];
  onBack: () => void;
  onStartMission: (mission: MissionSpec) => void;
}

export const MissionsScreen: React.FC<MissionsScreenProps> = ({
  completedMissionIds,
  onBack,
  onStartMission,
}) => {
  const [selectedId, setSelectedId] = useState(MISSIONS_CATALOG[0].id);
  const selected =
    MISSIONS_CATALOG.find((m) => m.id === selectedId) ?? MISSIONS_CATALOG[0];
  const dep = getAirportByIcao(selected.departureIcao);
  const arr = getAirportByIcao(selected.arrivalIcao);
  const ac = getAircraftById(selected.recommendedAircraftId);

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
              FLIGHT MISSIONS
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Structured Pilot Operations · {completedMissionIds.length}/{MISSIONS_CATALOG.length} Completed
            </p>
          </div>
        </div>
      </div>

      {/* Responsive Two-Pane Mission List & Briefing */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 overflow-hidden">
        {/* Left Mission Selector */}
        <div className="md:col-span-5 overflow-y-auto sim-scroll pr-1 flex flex-col gap-2">
          {MISSIONS_CATALOG.map((m) => {
            const active = m.id === selected.id;
            const done = completedMissionIds.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-800/95 border-sky-500'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-lg font-bold text-white tracking-wide">
                    {m.title}
                  </span>
                  {done && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-400 font-telemetry">
                  <span>{m.category}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      m.difficulty === 'Ace'
                        ? 'text-amber-400'
                        : m.difficulty === 'Captain'
                          ? 'text-sky-400'
                          : 'text-emerald-400'
                    }
                  >
                    {m.difficulty}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>+${m.rewardCredits.toLocaleString()}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Mission Briefing */}
        <div className="md:col-span-7 bg-slate-900/90 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between overflow-y-auto sim-scroll">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-telemetry text-sky-400">
                {selected.category} · {selected.difficulty} Tier
              </span>
              <span className="text-xs font-telemetry text-emerald-400 font-semibold">
                Reward: ${selected.rewardCredits.toLocaleString()} · {selected.xpReward} XP
              </span>
            </div>

            <h3 className="font-display text-3xl font-bold text-white mt-1.5">
              {selected.title}
            </h3>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 text-xs text-slate-300 font-telemetry">
              <span>Hub: {dep.icao} ({dep.city})</span>
              <span aria-hidden="true">→</span>
              <span>Dest: {arr.icao} ({arr.city})</span>
              <span aria-hidden="true">·</span>
              <span>{ac.name}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{selected.timeOfDay} / {selected.weather}</span>
            </div>

            <p className="mt-4 text-sm text-slate-300 leading-relaxed">
              {selected.briefing}
            </p>

            <div className="mt-5 pt-4 border-t border-slate-800">
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2.5">
                Flight Objectives
              </div>
              <ol className="flex flex-col gap-2 text-sm text-slate-200">
                {selected.objectives.map((obj, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-telemetry text-xs text-sky-400 mt-0.5">
                      0{idx + 1}.
                    </span>
                    <span>{obj}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-end">
            <button
              type="button"
              onClick={() => onStartMission(selected)}
              className="min-h-[46px] px-6 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-lg font-bold tracking-wider flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <PlaneTakeoff className="w-5 h-5" />
              FLY MISSION
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
