import { Suspense, lazy, useCallback, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';

const LazyFocusScene3DCanvas = lazy(() => import('./FocusScene3DCanvas'));

export interface FocusScene3DProps {
  mode: 'hub' | 'chronometer';
  progress?: number;
  isRunning?: boolean;
  isPaused?: boolean;
  isBreak?: boolean;
  shieldActive?: boolean;
  theme: 'dark' | 'light';
}

const FALLBACK_TICKS = Array.from({ length: 60 }, (_, idx) => idx);

export function FocusScene3DFallback({
  mode = 'chronometer',
  progress = 0,
  isBreak = false,
  shieldActive = false,
}: Pick<FocusScene3DProps, 'mode' | 'progress' | 'isBreak' | 'shieldActive'>) {
  const safeProgress = Math.max(0, Math.min(1, progress));
  const trackRadius = 113;
  const circumference = 2 * Math.PI * trackRadius;
  const dashOffset = circumference * (1 - safeProgress);
  const angleRad = safeProgress * Math.PI * 2;
  const beaconX = 150 + Math.sin(angleRad) * trackRadius;
  const beaconY = 150 - Math.cos(angleRad) * trackRadius;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <svg viewBox="0 0 300 300" className="h-full w-full select-none">
        {/* Outer machined graphite chassis */}
        <circle
          cx="150"
          cy="150"
          r="142"
          fill="#17191F"
          stroke="#262A34"
          strokeWidth="4"
        />

        {/* Stepped Luminous Gold precision collar */}
        <circle
          cx="150"
          cy="150"
          r="137"
          fill="none"
          stroke="#F5C542"
          strokeWidth="2.4"
          strokeOpacity="0.9"
        />

        {/* Cool Cyan inner bezel calibration hairline */}
        <circle
          cx="150"
          cy="150"
          r="130"
          fill="none"
          stroke="#69C8E8"
          strokeWidth="1.2"
          strokeOpacity={shieldActive || isBreak ? 0.78 : 0.32}
        />

        {/* 60 radial minute & 5-minute markers */}
        {FALLBACK_TICKS.map((tick) => {
          const isMajor = tick % 5 === 0;
          const deg = tick * 6;
          const isElapsed = mode === 'chronometer' && tick / 60 <= safeProgress && safeProgress > 0;
          return (
            <line
              key={tick}
              x1="150"
              y1="23"
              x2="150"
              y2={isMajor ? '32' : '27'}
              transform={`rotate(${deg} 150 150)`}
              stroke={
                isElapsed
                  ? isMajor
                    ? isBreak
                      ? '#69C8E8'
                      : '#F5C542'
                    : '#69C8E8'
                  : isMajor
                    ? '#9DA6B8'
                    : '#3A4150'
              }
              strokeWidth={isMajor ? '2' : '1'}
              strokeLinecap="round"
            />
          );
        })}

        {/* Recessed time progression track */}
        <circle
          cx="150"
          cy="150"
          r={trackRadius}
          fill="none"
          stroke="#2A303C"
          strokeWidth="10"
        />

        {/* Elapsed luminous progression arc */}
        {mode === 'chronometer' && safeProgress > 0 && (
          <circle
            cx="150"
            cy="150"
            r={trackRadius}
            fill="none"
            stroke={isBreak ? '#69C8E8' : '#F5C542'}
            strokeWidth="10"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 150 150)"
          />
        )}

        {/* Inner calibration aperture ring */}
        <circle
          cx="150"
          cy="150"
          r="100"
          fill="#17191F"
          stroke="#69C8E8"
          strokeOpacity="0.35"
          strokeWidth="1.2"
        />

        {/* Illuminated sweep beacon */}
        <circle
          cx={beaconX}
          cy={beaconY}
          r="5"
          fill={isBreak ? '#69C8E8' : '#F5C542'}
          stroke="#69C8E8"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}

export function FocusScene3D({
  mode,
  progress = 0,
  isRunning = false,
  isPaused = false,
  isBreak = false,
  shieldActive = false,
  theme,
}: FocusScene3DProps) {
  const [webglDisabled, setWebglDisabled] = useState(false);

  const handleFallback = useCallback(() => {
    setWebglDisabled(true);
  }, []);

  if (webglDisabled) {
    return (
      <FocusScene3DFallback
        mode={mode}
        progress={progress}
        isBreak={isBreak}
        shieldActive={shieldActive}
      />
    );
  }

  return (
    <ErrorBoundary
      label="3D-Scene"
      fallback={
        <FocusScene3DFallback
          mode={mode}
          progress={progress}
          isBreak={isBreak}
          shieldActive={shieldActive}
        />
      }
    >
      <Suspense
        fallback={
          <FocusScene3DFallback
            mode={mode}
            progress={progress}
            isBreak={isBreak}
            shieldActive={shieldActive}
          />
        }
      >
        <LazyFocusScene3DCanvas
          mode={mode}
          progress={progress}
          isRunning={isRunning}
          isPaused={isPaused}
          isBreak={isBreak}
          shieldActive={shieldActive}
          theme={theme}
          onFallbackRequired={handleFallback}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
