import React, { useState } from 'react';
import { usePWAInstall } from './usePWAInstall';
import { AndroidAppModal } from './AndroidAppModal';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'button' | 'badge' | 'sidebar';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ 
  className = '', 
  variant = 'button' 
}) => {
  const { isInstallable, isInstalled, isAndroid, isIOS, install } = usePWAInstall();
  const [isModalOpen, setIsModalOpen] = useState(false);

  // If already running in installed standalone mode, we can show a small status or hide
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    // If native prompt is available on Android/Chrome, trigger it or open modal with options
    if (isInstallable) {
      const outcome = await install();
      if (!outcome) {
        setIsModalOpen(true);
      }
    } else {
      setIsModalOpen(true);
    }
  };

  if (variant === 'sidebar') {
    return (
      <>
        <button
          onClick={() => setIsModalOpen(true)}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500/10 to-indigo-500/10 hover:from-emerald-500/20 hover:to-indigo-500/20 border border-emerald-500/30 text-white transition-all cursor-pointer group ${className}`}
          title="Install Android App / Download APK"
        >
          <div className="flex items-center space-x-2.5 min-w-0">
            <span className="text-base">📱</span>
            <div className="text-left min-w-0">
              <span className="text-xs font-bold text-emerald-300 block leading-tight truncate">Android App / APK</span>
              <span className="text-[10px] text-slate-400 block leading-tight">Install or Download</span>
            </div>
          </div>
          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            APK
          </span>
        </button>

        <AndroidAppModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      </>
    );
  }

  return (
    <>
      <button
        onClick={handleClick}
        className={`inline-flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 text-white text-xs font-bold uppercase tracking-wider shadow-lg shadow-emerald-600/20 border border-emerald-400/30 transition-all cursor-pointer ${className}`}
        title="Install Android App or Download APK"
      >
        <span>📱</span>
        <span>Install App / APK</span>
      </button>

      <AndroidAppModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};
