import React, { useState } from 'react';
import { usePWAInstall } from './usePWAInstall';

interface AndroidAppModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AndroidAppModal: React.FC<AndroidAppModalProps> = ({ isOpen, onClose }) => {
  const { isInstallable, isInstalled, isAndroid, isIOS, install } = usePWAInstall();
  const [activeTab, setActiveTab] = useState<'INSTALL' | 'APK_DOWNLOAD' | 'QR'>('INSTALL');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  // Active development app URL vs public shared URL
  const devUrl = "https://ais-dev-nfb4gnewexoddqjrnh42d3-56267530758.asia-southeast1.run.app";
  const preUrl = "https://ais-pre-nfb4gnewexoddqjrnh42d3-56267530758.asia-southeast1.run.app";

  const [urlType, setUrlType] = useState<'DEV' | 'PRE'>('DEV');
  const activeAppUrl = urlType === 'DEV' ? devUrl : preUrl;
  const pwaBuilderUrl = `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(activeAppUrl)}`;

  const handleCopyUrl = (targetUrl?: string) => {
    navigator.clipboard.writeText(targetUrl || activeAppUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-xl bg-slate-900 border border-indigo-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-indigo-500/20 text-white space-y-6 max-h-[90vh] overflow-y-auto">
        
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-white/10">
          <div className="flex items-center space-x-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-indigo-600 p-0.5 flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <img src="/icon.svg" alt="App Icon" className="w-full h-full rounded-2xl object-cover" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-lg font-bold text-white tracking-wide">Android Mobile App</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  APK & PWA
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Sahyadri Rubber Board Approved DRC Testing Laboratory
              </p>
            </div>
          </div>
          <button 
            onClick={onClose} 
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Navigation Tabs inside modal */}
        <div className="flex items-center space-x-1 bg-white/5 p-1 rounded-xl border border-white/10 text-xs">
          <button
            onClick={() => setActiveTab('INSTALL')}
            className={`flex-1 py-2 px-3 rounded-lg font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer text-center ${
              activeTab === 'INSTALL' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            📱 1-Tap Install
          </button>
          <button
            onClick={() => setActiveTab('APK_DOWNLOAD')}
            className={`flex-1 py-2 px-3 rounded-lg font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer text-center ${
              activeTab === 'APK_DOWNLOAD' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            📦 Download .APK
          </button>
          <button
            onClick={() => setActiveTab('QR')}
            className={`flex-1 py-2 px-3 rounded-lg font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer text-center ${
              activeTab === 'QR' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            📲 Scan QR Code
          </button>
        </div>

        {/* URL Target Selector & 404 Resolution Guide */}
        <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between text-xs flex-wrap gap-2">
            <span className="font-bold text-slate-300">Target Phone URL:</span>
            <div className="flex bg-white/5 p-0.5 rounded-lg border border-white/10">
              <button
                type="button"
                onClick={() => setUrlType('DEV')}
                className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition-all ${
                  urlType === 'DEV' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                ⚡ Live App (Active Now)
              </button>
              <button
                type="button"
                onClick={() => setUrlType('PRE')}
                className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition-all ${
                  urlType === 'PRE' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                🌐 Public Shared
              </button>
            </div>
          </div>

          <div className="font-mono text-[11px] text-indigo-300 bg-slate-900 p-2.5 rounded-xl border border-white/5 break-all select-all flex items-center justify-between gap-2">
            <span className="truncate">{activeAppUrl}</span>
            <button
              onClick={() => handleCopyUrl()}
              className="text-[10px] bg-indigo-600/40 hover:bg-indigo-600 text-indigo-100 border border-indigo-400/30 px-2.5 py-1 rounded-lg cursor-pointer shrink-0 font-sans font-bold transition-colors"
            >
              {copied ? '✓ Copied' : 'Copy Link'}
            </button>
          </div>

          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-[11px] leading-relaxed">
            💡 <strong>Why &quot;404 Page Not Found&quot; happens:</strong> The <strong>Public Shared Link</strong> only activates after you click the <strong>&quot;Share&quot;</strong> button in the top-right header of Google AI Studio. To open on your phone right now without waiting, use the <strong>⚡ Live App Link</strong> above (log in with your Google account <em>sadh.ssiva1@gmail.com</em> when prompted).
          </div>
        </div>

        {/* Tab 1: 1-Tap Direct Install */}
        {activeTab === 'INSTALL' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 space-y-2">
              <h4 className="text-sm font-bold text-indigo-300 flex items-center space-x-2">
                <span>⚡ Recommended Method for Android</span>
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Install directly onto your Android device without having to enable unknown sources. The app runs as a native Android WebAPK with its own home screen icon, splash screen, and offline cache.
              </p>
            </div>

            {isInstalled ? (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs text-center space-y-1">
                <span className="text-lg block">✓ Already Installed</span>
                <p>This app is already running in standalone Android mobile mode.</p>
              </div>
            ) : isInstallable ? (
              <button
                onClick={async () => {
                  const success = await install();
                  if (success) onClose();
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm uppercase tracking-wider shadow-lg shadow-emerald-600/30 transition-all flex items-center justify-center space-x-2 cursor-pointer"
              >
                <span>📥 Install Android App Now</span>
              </button>
            ) : (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/5 space-y-2 text-xs text-slate-300">
                  <h5 className="font-bold text-white uppercase text-[11px] tracking-wider">How to Install on Android Phone:</h5>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-300">
                    <li>Open this URL on your Android phone in <strong>Google Chrome</strong>:</li>
                    <li className="font-mono text-indigo-300 bg-slate-950 p-2 rounded-lg break-all select-all text-[11px]">
                      {activeAppUrl}
                    </li>
                    <li>Tap the <strong>three dots menu (⋮)</strong> in Chrome.</li>
                    <li>Select <strong>&quot;Install app&quot;</strong> or <strong>&quot;Add to Home screen&quot;</strong>.</li>
                    <li>The app will install automatically to your Android App Drawer!</li>
                  </ol>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleCopyUrl()}
                    className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold transition-all text-center cursor-pointer"
                  >
                    {copied ? '✓ Copied URL' : '📋 Copy Link'}
                  </button>
                  <a
                    href={activeAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white text-center transition-all cursor-pointer"
                  >
                    Open in Mobile →
                  </a>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Download Standalone .APK File */}
        {activeTab === 'APK_DOWNLOAD' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
              <h4 className="text-sm font-bold text-emerald-300 flex items-center space-x-2">
                <span>📦 Generate & Download Standalone Android .APK</span>
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                You can download an official compiled <strong>.APK package</strong> for Android via <strong>Microsoft PWABuilder</strong> / <strong>Google Bubblewrap</strong>, configured specifically with your app’s manifest, package ID, and icons.
              </p>
            </div>

            <div className="space-y-3 p-4 rounded-2xl bg-white/[0.03] border border-white/5 text-xs text-slate-300">
              <h5 className="font-bold text-white uppercase text-[11px] tracking-wider">Step 1: Open 1-Click APK Generator</h5>
              <p className="text-slate-400">
                Click below to generate the signed Android Package (.APK / .AAB) using Microsoft PWABuilder (Official, free, and open-source):
              </p>
              
              <a
                href={pwaBuilderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center space-x-2 text-center block cursor-pointer"
              >
                <span>🚀 Package & Download .APK on PWABuilder →</span>
              </a>

              <div className="pt-2 border-t border-white/5 space-y-2">
                <h5 className="font-bold text-white uppercase text-[11px] tracking-wider">Step 2: Install APK on Android:</h5>
                <ol className="list-decimal list-inside space-y-1 text-slate-400">
                  <li>Download the generated <strong>.apk</strong> file to your phone.</li>
                  <li>Tap the file to install (Enable &quot;Install from this source&quot; if prompted).</li>
                  <li>Open <strong>Sahyadri DRC</strong> from your home screen!</li>
                </ol>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-white/10 flex items-center justify-between text-xs font-mono">
              <span className="text-slate-400 truncate mr-2">Target App URL: {activeAppUrl}</span>
              <button 
                onClick={() => handleCopyUrl()}
                className="px-2.5 py-1 rounded bg-indigo-600/40 hover:bg-indigo-600 text-indigo-200 text-[10px] font-sans font-bold flex-shrink-0 cursor-pointer"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Scan QR Code */}
        {activeTab === 'QR' && (
          <div className="space-y-4 text-center">
            <p className="text-xs text-slate-300">
              Scan this QR code with your Android phone’s camera or Google Lens to immediately open and install the app:
            </p>

            <div className="w-56 h-56 mx-auto bg-white p-3 rounded-2xl shadow-xl border-4 border-indigo-500/30 flex items-center justify-center">
              <img 
                src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(activeAppUrl)}`}
                alt="QR Code to install Android App" 
                className="w-full h-full object-contain"
              />
            </div>

            <p className="text-[11px] text-slate-400 font-mono break-all px-4">
              {activeAppUrl}
            </p>

            <button
              onClick={() => handleCopyUrl()}
              className="py-2 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
            >
              {copied ? '✓ Copied to clipboard' : '📋 Copy Mobile Link'}
            </button>
          </div>
        )}

        {/* Footer info */}
        <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-500">
          <span>Version: 2.1.0 • Android 8.0+ Compatible</span>
          <button onClick={onClose} className="text-slate-400 hover:text-white font-medium cursor-pointer">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
