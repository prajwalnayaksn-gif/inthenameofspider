import React, { useState } from 'react';
import { CheckCircle2, Download, Share2, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#4A6B00]/30 dark:border-[#C6FF32]/30 bg-[#C6FF32]/10 text-xs font-semibold text-[#4A6B00] dark:text-[#C6FF32]">
          <CheckCircle2 className="w-4 h-4" />
          Installed as Standalone App
        </div>
      );
    }
    return null;
  }

  if (variant === 'card') {
    if (isInstallable) {
      return (
        <button
          type="button"
          onClick={install}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6FF32] hover:bg-[#A7D927] text-[#080C0D] text-xs font-bold transition-colors"
        >
          <Download className="w-4 h-4" />
          Install Khelvexa App
        </button>
      );
    }

    if (isIOS) {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#4A6B00]/40 dark:border-[#C6FF32]/40 bg-[#C6FF32]/10 text-[#4A6B00] dark:text-[#C6FF32] text-xs font-bold"
          >
            <Share2 className="w-4 h-4" />
            Install on iPhone / iPad
          </button>
          <IOSInstallModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
        </>
      );
    }

    return (
      <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#DCE3DC] dark:border-[#293332] bg-[#F6F8F5] dark:bg-[#101719] text-xs text-[#4D5954] dark:text-[#9BA5A1]">
        <Smartphone className="w-4 h-4 text-[#4A6B00] dark:text-[#C6FF32]" />
        <span>Use your browser&apos;s Install / Add to Home Screen option when prompted.</span>
      </div>
    );
  }

  // Compact Navbar trigger
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Install Khelvexa App"
        className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-[#4A6B00]/35 dark:border-[#C6FF32]/35 bg-[#C6FF32]/15 text-[#4A6B00] dark:text-[#C6FF32] hover:bg-[#C6FF32] hover:text-[#080C0D] text-xs font-bold transition-colors shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Install Khelvexa on iOS"
          className="inline-flex items-center gap-1.5 h-10 px-2.5 rounded-lg border border-[#4A6B00]/35 dark:border-[#C6FF32]/35 bg-[#C6FF32]/10 text-[#4A6B00] dark:text-[#C6FF32] text-xs font-bold shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Install</span>
        </button>
        <IOSInstallModal open={showIOSGuide} onClose={() => setShowIOSGuide(false)} />
      </>
    );
  }

  return null;
};

const IOSInstallModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl border border-[#DCE3DC] dark:border-[#293332] bg-white dark:bg-[#151D1E] p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#111615] dark:text-[#F5F7F4]">
            Install Khelvexa on iPhone / iPad
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close iOS install instructions"
            className="p-1.5 rounded-lg border border-[#DCE3DC] dark:border-[#293332]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ol className="space-y-2 text-xs text-[#4D5954] dark:text-[#9BA5A1] list-decimal list-inside">
          <li>
            Tap the <strong>Share</strong> icon in your Safari browser toolbar.
          </li>
          <li>
            Scroll down and choose <strong>Add to Home Screen</strong>.
          </li>
          <li>
            Tap <strong>Add</strong> to launch Khelvexa full-screen like a native app.
          </li>
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#C6FF32] text-[#080C0D] text-xs font-bold"
        >
          Got It
        </button>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-[#151D1E] px-3.5 py-2 text-xs font-semibold text-amber-400 shadow-2xl"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Viewing cached Khelvexa data. Changes will sync when back online.</span>
    </div>
  );
};
