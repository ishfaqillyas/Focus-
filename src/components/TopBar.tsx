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
            className="liquid-dock pointer-events-auto flex min-h-[42px] items-center gap-2 rounded-full px-4 font-display text-sm sm:text-base font-semibold tracking-tight text-[#17191F] dark:text-[#F5F6F8] whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C542]/70"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-[#F5C542] shadow-[0_0_8px_rgba(245,197,66,0.75)]"
            />
            <span>FOCUS</span>
          </button>

          {/* Center (Tablet & Desktop): Floating Liquid Navigation Pill */}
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
                  className={`relative flex min-h-[38px] items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C542]/70 ${
                    isActive
                      ? 'text-[#17191F] dark:text-[#F5F6F8]'
                      : 'text-[#474D5C] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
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
                        ? 'scale-105 text-[#8A6400] dark:text-[#F5C542]'
                        : 'opacity-75'
                    }`}
                    strokeWidth={isActive ? 2.2 : 1.8}
                  />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Tactile Primary Capsule */}
          <button
            type="button"
            onClick={onQuickStart}
            className="depth-btn-primary pointer-events-auto inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 sm:px-5 py-2 text-xs font-semibold active:scale-[0.98] transition-transform whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C542]/80"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Start Focus</span>
          </button>
        </div>
      </header>

      {/* Mobile Floating Bottom Dock (< md), safely above iPhone Home Indicator */}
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
                className={`relative flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-[20px] px-1 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C542]/70 ${
                  isActive
                    ? 'text-[#17191F] dark:text-[#F5F6F8]'
                    : 'text-[#636A7B] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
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
                      ? 'scale-105 text-[#8A6400] dark:text-[#F5C542]'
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
