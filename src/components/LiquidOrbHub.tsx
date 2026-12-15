import { Shield } from 'lucide-react';
import { ThemeMode } from '../types/focus';
import { formatCountdown } from '../utils/timerEngine';
import { FocusScene3D } from './FocusScene3D';

interface LiquidOrbHubProps {
  durationMinutes: number;
  shieldEnabled: boolean;
  blockedTargetsCount: number;
  companionConnected: boolean;
  theme: ThemeMode;
  sizeClassName?: string;
}

export function LiquidOrbHub({
  durationMinutes,
  shieldEnabled,
  blockedTargetsCount,
  companionConnected,
  theme,
  sizeClassName = 'aspect-square h-[216px] w-[216px] sm:h-[244px] sm:w-[244px] lg:h-[268px] lg:w-[268px] shrink-0',
}: LiquidOrbHubProps) {
  const formattedDuration = formatCountdown(durationMinutes * 60_000);
  const hasHours = durationMinutes >= 60;

  return (
    <div
      aria-hidden="true"
      className={`relative mx-auto flex ${sizeClassName} items-center justify-center select-none`}
    >
      {/* Real 3D Physical Hardware-Accelerated Studio Instrument */}
      <FocusScene3D
        mode="hub"
        progress={0}
        isRunning={false}
        isPaused={false}
        isBreak={false}
        shieldActive={shieldEnabled}
        theme={theme}
      />

      {/* Crisp Typography HUD inside the recessed inner aperture (zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none relative z-10 flex w-[53%] flex-col items-center justify-center text-center">
        <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.2em] text-[#69C8E8]">
          Ready
        </span>

        <span
          className={`mt-1 font-mono-tabular font-semibold leading-none tracking-tight text-[#F5F6F8] ${
            hasHours
              ? 'text-[22px] sm:text-[26px] lg:text-[28px]'
              : 'text-[28px] sm:text-[32px] lg:text-[36px]'
          }`}
        >
          {formattedDuration}
        </span>

        <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[10px] sm:text-[11px] font-medium tracking-wide text-[#A6ADBB]">
          {shieldEnabled ? (
            <>
              <Shield
                className={`h-3 w-3 shrink-0 ${
                  companionConnected ? 'text-[#69C8E8]' : 'text-[#F5C542]'
                }`}
              />
              <span className="font-mono-tabular text-[#F5F6F8]/90">
                {blockedTargetsCount} guarded
              </span>
            </>
          ) : (
            <span className="font-mono-tabular text-[#A6ADBB]">0%</span>
          )}
        </div>
      </div>
    </div>
  );
}

