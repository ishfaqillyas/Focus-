import { useEffect, useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (ua.includes('mac') && 'ontouchend' in document);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setShowIOSGuide(false);
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [showIOSGuide]);

  if (isInstalled) {
    return (
      <span className="text-xs font-medium text-[#0D6E8D] dark:text-[#69C8E8]">
        Installed on device
      </span>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="depth-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#17191F]/12 bg-white px-4 py-2 text-xs font-medium text-[#17191F] hover:bg-white/90 dark:border-white/12 dark:bg-white/[0.08] dark:text-[#F5F6F8] dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5 text-[#8A6400] dark:text-[#F5C542]" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="depth-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#17191F]/12 bg-white px-4 py-2 text-xs font-medium text-[#17191F] hover:bg-white/90 dark:border-white/12 dark:bg-white/[0.08] dark:text-[#F5F6F8] dark:hover:bg-white/[0.14] transition-colors whitespace-nowrap"
        >
          <Share className="h-3.5 w-3.5 text-[#8A6400] dark:text-[#F5C542]" />
          <span>Add to iPhone Home Screen</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm"
          >
            <div className="glass-surface max-h-[85dvh] w-full max-w-sm overflow-y-auto rounded-2xl p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="ios-install-title"
                  className="text-base font-semibold text-[#17191F] dark:text-[#F5F6F8]"
                >
                  Add FOCUS to Home Screen
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close instructions"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#636A7B] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#474D5C] dark:text-[#A6ADBB]">
                <li>
                  1. Tap the <span className="font-semibold">Share</span> button
                  in Safari&apos;s toolbar.
                </li>
                <li>
                  2. Scroll down and tap{' '}
                  <span className="font-semibold">Add to Home Screen</span>.
                </li>
                <li>
                  3. Tap <span className="font-semibold">Add</span> to launch
                  FOCUS standalone.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="depth-btn-primary mt-5 min-h-[44px] w-full rounded-xl py-2.5 text-sm font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <span className="text-xs text-[#636A7B] dark:text-[#A6ADBB]">
      Available via browser install menu
    </span>
  );
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 border-b border-[#69C8E8]/25 bg-[#69C8E8]/12 px-4 py-1.5 text-xs text-[#0D6E8D] dark:text-[#69C8E8]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline mode — sessions continue saving locally</span>
    </div>
  );
}
