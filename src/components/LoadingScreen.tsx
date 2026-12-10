import React from 'react';

interface LoadingScreenProps {
  progress: number;
  stage: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ progress, stage }) => {
  const clamped = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#060b14] text-slate-100 px-6 py-8 sm:py-10 overflow-hidden">
      {/* Subtle Aviation Horizon Grid Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56,189,248,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.12) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Top Header */}
      <div className="relative z-10 w-full max-w-2xl flex items-center justify-between text-xs text-slate-400 font-telemetry">
        <span>FLIGHT DECK INITIALIZATION</span>
        <span>ICAO GLOBAL NETWORK · 8 HUBS</span>
      </div>

      {/* Center Animated Airplane Showcase */}
      <div className="relative z-10 flex flex-col items-center w-full max-w-xl my-auto">
        <div className="relative w-full h-36 sm:h-44 flex items-center justify-center overflow-hidden border-y border-slate-800/80 bg-[#091221]/80">
          {/* Moving Runway / Horizon Altitude Lines */}
          <div className="absolute inset-x-0 bottom-4 flex w-[200%] animate-horizon-scroll opacity-40">
            {Array.from({ length: 24 }).map((_, idx) => (
              <div
                key={idx}
                className="h-0.5 w-10 mx-4 bg-sky-400/70 shrink-0"
              />
            ))}
          </div>

          {/* Moving Cloud Streaks */}
          <div className="absolute inset-x-0 top-5 flex w-[200%] animate-horizon-scroll opacity-25">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="h-1.5 w-24 mx-10 rounded-full bg-slate-200 shrink-0"
              />
            ))}
          </div>

          {/* Animated Commercial Passenger Jet SVG */}
          <div className="relative z-10 animate-airplane-glide">
            <svg
              width="210"
              height="84"
              viewBox="0 0 210 84"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="Animated commercial airplane"
            >
              {/* Contrail */}
              <path
                d="M2 46 L52 46"
                stroke="#38bdf8"
                strokeWidth="2"
                strokeDasharray="6 4"
                opacity="0.7"
              />
              {/* Tail Fin */}
              <path d="M52 38 L36 12 L50 12 L68 38 Z" fill="#0284c7" />
              <path d="M40 16 L49 16 L58 32 L51 32 Z" fill="#f59e0b" />
              {/* Horizontal Stabilizer */}
              <path d="M46 42 L34 46 L54 47 Z" fill="#94a3b8" />
              {/* Main Fuselage */}
              <path
                d="M44 41 C44 35 55 33 76 33 L156 33 C176 33 196 40 202 45 C196 50 176 52 156 52 L68 52 C52 52 44 47 44 41 Z"
                fill="#f8fafc"
              />
              {/* Airline Accent Cheatline */}
              <path d="M56 44 L178 44 L184 46 L58 46 Z" fill="#0284c7" />
              {/* Cockpit Windshield */}
              <path d="M174 36 L188 41 L176 42 Z" fill="#0f172a" />
              {/* Cabin Windows */}
              <rect x="78" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              <rect x="86" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              <rect x="94" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              <rect x="102" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              <rect x="110" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              <rect x="118" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              <rect x="126" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              <rect x="134" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              <rect x="142" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              <rect x="150" y="38" width="4" height="3" rx="1" fill="#0f172a" />
              {/* Swept Main Wing */}
              <path d="M108 46 L76 68 L94 68 L134 46 Z" fill="#cbd5e1" />
              {/* Underwing Turbofan Engine */}
              <rect x="100" y="54" width="22" height="10" rx="4" fill="#334155" />
              <rect x="118" y="55" width="4" height="8" rx="1.5" fill="#e2e8f0" />
            </svg>
          </div>
        </div>

        <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-wide text-white mt-6 text-center">
          WORLD AIRLINE FLIGHT SIMULATOR 3D
        </h1>

        {/* Progress Bar */}
        <div className="w-full mt-6">
          <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
            <span>{stage}</span>
            <span className="font-telemetry text-sky-400">{clamped}%</span>
          </div>
          <div className="h-2 w-full bg-slate-800 overflow-hidden rounded-sm">
            <div
              className="h-full bg-sky-500 transition-all duration-200 ease-out"
              style={{ width: `${clamped}%` }}
            />
          </div>
        </div>
      </div>

      {/* Footer Tip */}
      <div className="relative z-10 text-xs text-slate-400 text-center">
        Recommended orientation: Landscape · Three.js PBR Airport &amp; Aerodynamic Flight Engine
      </div>
    </div>
  );
};
