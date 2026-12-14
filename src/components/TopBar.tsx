import { BarChart3, Clock, Play, Settings as SettingsIcon, Target } from 'lucide-react';
import { motion } from 'motion/react';
import { AppView } from '../types/focus';

interface TopBarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onQuickStart: () => void;
}

const NAV_ITEMS: { id: AppView; label: string; icon: typeof Target }[] = [
  { id: 'focus', label: 'Focus', icon: Target },
  { id: 'statistics', label: 'Statistics', icon: BarChart3 },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export function TopBar({ activeView, onSelectView, onQuickStart }: TopBarProps) {
  return (
    <>
      {/* Top Bar: Floating Liquid Pill Dock centered on Tablet & Desktop; clean brand + action on iPhone */}
      <header className="pointer-events-none sticky top-0 z-30 w-full pt-[max(0.5rem,env(safe-area-inset-top))] md:pt-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-1.5 sm:px-8">
          {/* Left: Wordmark */}
          <button
            type="button"
            onClick={() => onSelectView('focus')}
            className="liquid-dock pointer-events-auto flex min-h-[42px] items-center rounded-full px-4 font-display text-sm sm:text-base font-semibold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
          >
            FOCUS
          </button>

          {/* Center (Tablet & Desktop): Floating 3D Liquid-Glass Navigation Pill */}
          <nav
            aria-label="Primary navigation"
            className="liquid-dock pointer-events-auto hidden md:flex items-center gap-1 rounded-full p-1.5"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  className={`relative flex min-h-[38px] items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
                    isActive
                      ? 'text-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-droplet"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="liquid-droplet-pill absolute inset-0 rounded-full"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-4 w-4 transition-transform ${
                      isActive
                        ? 'scale-105 text-amber-600 dark:text-amber-400'
                        : 'opacity-75'
                    }`}
                    strokeWidth={isActive ? 2.2 : 1.8}
                  />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Tactile 3D Start Focus capsule */}
          <button
            type="button"
            onClick={onQuickStart}
            className="depth-btn-primary pointer-events-auto inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 sm:px-5 py-2 text-xs font-semibold text-white active:scale-[0.98] dark:text-slate-950 transition-transform whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Start Focus</span>
          </button>
        </div>
      </header>

      {/* Mobile Floating Bottom Liquid-Glass Dock (< md), safely above iPhone Home Indicator */}
      <nav
        aria-label="Mobile navigation"
        className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3.5 right-3.5 z-30 md:hidden"
      >
        <div className="liquid-dock pointer-events-auto mx-auto grid max-w-md grid-cols-4 items-center gap-1 rounded-[26px] p-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-[20px] px-1 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
                  isActive
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-droplet"
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 32,
                    }}
                    className="liquid-droplet-pill absolute inset-0 rounded-[20px]"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`relative z-10 h-[18px] w-[18px] transition-transform ${
                    isActive
                      ? 'scale-105 text-amber-600 dark:text-amber-400'
                      : ''
                  }`}
                  strokeWidth={isActive ? 2.2 : 1.75}
                />
                <span className="relative z-10 text-[11px] font-medium leading-none tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
