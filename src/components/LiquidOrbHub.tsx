import { Shield } from 'lucide-react';

interface LiquidOrbHubProps {
  durationMinutes: number;
  shieldEnabled: boolean;
  blockedTargetsCount: number;
  companionConnected: boolean;
}

export function LiquidOrbHub({
  durationMinutes,
  shieldEnabled,
  blockedTargetsCount,
  companionConnected,
}: LiquidOrbHubProps) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex h-[112px] w-[112px] sm:h-[136px] sm:w-[136px] items-center justify-center select-none"
    >
      {/* Ambient silver-amber refraction halo */}
      <div className="liquid-orb pointer-events-none absolute -inset-3 rounded-full bg-gradient-to-tr from-amber-500/20 via-slate-300/15 to-amber-300/20 blur-2xl dark:from-amber-500/28 dark:via-slate-200/10 dark:to-amber-400/20" />

      {/* Outer translucent liquid-glass membrane */}
      <div className="liquid-bezel-shell relative flex h-full w-full items-center justify-center overflow-hidden rounded-full p-2">
        {/* Rotating internal caustic refraction layer (GPU transform only) */}
        <div
          className="liquid-caustic-spin pointer-events-none absolute inset-1 rounded-full opacity-75 dark:opacity-90"
          style={{
            background:
              'conic-gradient(from 40deg, rgba(245,158,11,0.28), rgba(226,232,240,0.22), rgba(255,255,255,0.04), rgba(245,158,11,0.22))',
          }}
        />

        {/* Inner suspended liquid chamber */}
        <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-full border border-white/40 bg-gradient-to-b from-white/85 via-slate-100/75 to-slate-200/80 shadow-inner dark:border-white/15 dark:from-[#1B2232]/90 dark:via-[#10141F]/95 dark:to-[#090B10]/95">
          {/* Top curved glass dome specular reflection */}
          <div className="pointer-events-none absolute inset-x-3 top-1.5 h-6 rounded-full bg-gradient-to-b from-white/70 to-transparent dark:from-white/25" />

          {/* Subtle liquid meniscus tide at bottom */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[36%] overflow-hidden opacity-65 dark:opacity-75">
            <svg
              viewBox="0 0 200 40"
              preserveAspectRatio="none"
              className="liquid-wave-drift h-full w-[200%]"
            >
              <path
                d="M0 16 Q 25 6, 50 16 T 100 16 T 150 16 T 200 16 L 200 40 L 0 40 Z"
                className="fill-amber-500/25 dark:fill-amber-400/25"
              />
            </svg>
          </div>

          <span className="relative z-10 font-mono-tabular text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
            {durationMinutes}m
          </span>

          <div className="relative z-10 mt-1 flex items-center gap-1 text-[10px] font-medium tracking-wide text-slate-600 dark:text-slate-300">
            {shieldEnabled ? (
              <>
                <Shield
                  className={`h-3 w-3 ${
                    companionConnected
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
                <span className="font-mono-tabular">{blockedTargetsCount}</span>
              </>
            ) : (
              <span>Ready</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
