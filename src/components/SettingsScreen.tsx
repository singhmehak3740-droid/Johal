import React from 'react';
import { ArrowLeft, Maximize2, RotateCcw } from 'lucide-react';
import { TIME_PRESETS, WEATHER_PRESETS } from '../data/weatherCatalog';
import { SimulatorSettings } from '../types/simulator';

interface SettingsScreenProps {
  settings: SimulatorSettings;
  onChange: (next: SimulatorSettings) => void;
  onResetDefaults: () => void;
  onRequestLandscapeFullscreen: () => void;
  onBack: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  onChange,
  onResetDefaults,
  onRequestLandscapeFullscreen,
  onBack,
}) => {
  const patch = (partial: Partial<SimulatorSettings>) => {
    onChange({ ...settings, ...partial });
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#060b14]/94 flex flex-col p-3 sm:p-6 overflow-hidden">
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
              SIMULATOR SETTINGS
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Audio, Graphics, Mobile Touch Controls, and Atmosphere Preferences
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetDefaults}
          className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-medium flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
          Reset Defaults
        </button>
      </div>

      {/* Settings Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 overflow-y-auto sim-scroll">
        {/* Audio & Display */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col gap-4">
          <div className="text-sm font-semibold text-white">Audio &amp; Graphics</div>

          <label className="flex flex-col gap-1.5 text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Master Volume</span>
              <span className="font-telemetry text-sky-400">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => patch({ masterVolume: Number(e.target.value) })}
              className="accent-sky-500 h-6"
            />
          </label>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300">Mute Sound Effects</span>
            <button
              type="button"
              onClick={() => patch({ muted: !settings.muted })}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                settings.muted
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/50'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
              }`}
            >
              {settings.muted ? 'Muted' : 'Active'}
            </button>
          </div>

          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>Render Quality</span>
            <div className="grid grid-cols-2 gap-2">
              {(['high', 'medium'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => patch({ graphicsQuality: q })}
                  className={`min-h-[42px] rounded-lg capitalize font-medium border cursor-pointer ${
                    settings.graphicsQuality === q
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300">Moving 3D Clouds</span>
            <button
              type="button"
              onClick={() => patch({ cloudsEnabled: !settings.cloudsEnabled })}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                settings.cloudsEnabled
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {settings.cloudsEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        </div>

        {/* Flight Controls & Mobile Orientation */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col gap-4">
          <div className="text-sm font-semibold text-white">Flight Controls &amp; Mobile</div>

          <label className="flex flex-col gap-1.5 text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Control Sensitivity</span>
              <span className="font-telemetry text-sky-400">
                {settings.sensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.8}
              step={0.1}
              value={settings.sensitivity}
              onChange={(e) => patch({ sensitivity: Number(e.target.value) })}
              className="accent-sky-500 h-6"
            />
          </label>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300">Invert Pitch Axis</span>
            <button
              type="button"
              onClick={() => patch({ invertPitch: !settings.invertPitch })}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                settings.invertPitch
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {settings.invertPitch ? 'Inverted' : 'Standard'}
            </button>
          </div>

          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>On-Screen Touch Yoke</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['auto', 'always', 'off'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => patch({ showTouchControls: m })}
                  className={`min-h-[42px] rounded-lg capitalize font-medium border cursor-pointer ${
                    settings.showTouchControls === m
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onRequestLandscapeFullscreen}
            className="mt-auto min-h-[44px] w-full px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <Maximize2 className="w-4 h-4 text-sky-400" />
            Enter Landscape Fullscreen
          </button>
        </div>

        {/* Atmosphere & Units */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col gap-4 md:col-span-2 lg:col-span-1">
          <div className="text-sm font-semibold text-white">Default Airport Atmosphere</div>

          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>Time of Day</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {TIME_PRESETS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => patch({ timeOfDay: t.id })}
                  className={`min-h-[40px] rounded-lg font-medium border cursor-pointer ${
                    settings.timeOfDay === t.id
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>Weather</span>
            <div className="grid grid-cols-3 gap-1.5">
              {WEATHER_PRESETS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => patch({ weather: w.id })}
                  className={`min-h-[38px] px-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                    settings.weather === w.id
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span>Telemetry Units</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'aviation', label: 'KTS / FT' },
                  { id: 'metric', label: 'KM/H / M' },
                ] as const
              ).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => patch({ unitSystem: u.id })}
                  className={`min-h-[42px] rounded-lg font-telemetry text-xs border cursor-pointer ${
                    settings.unitSystem === u.id
                      ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
