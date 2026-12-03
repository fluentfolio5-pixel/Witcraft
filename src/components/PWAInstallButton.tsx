import { CheckCircle2, Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
  showGuideWhenUnavailable?: boolean;
}

export function PWAInstallButton({
  compact = false,
  showGuideWhenUnavailable = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    if (!showGuideWhenUnavailable) return null;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
        <CheckCircle2 className="w-4 h-4" />
        Installed as Standalone App
      </span>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS || showGuideWhenUnavailable) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          {isIOS ? 'Install on iOS' : 'Install App Guide'}
        </button>

        {showGuideModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {isIOS ? 'Install WitCraft on iPhone / iPad' : 'Install WitCraft App'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                  aria-label="Close install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {isIOS ? (
                <ol className="space-y-2 text-sm text-slate-600 leading-relaxed mb-5">
                  <li>
                    1. Tap the <span className="inline-flex items-center gap-1 font-semibold text-slate-900"><Share className="w-3.5 h-3.5" /> Share</span> button in Safari’s toolbar.
                  </li>
                  <li>
                    2. Scroll down and select <span className="font-semibold text-slate-900">Add to Home Screen</span>.
                  </li>
                  <li>3. Launch WitCraft offline anytime from your home screen.</li>
                </ol>
              ) : (
                <ol className="space-y-2 text-sm text-slate-600 leading-relaxed mb-5">
                  <li>1. Open your browser’s address bar or menu (<span className="font-semibold text-slate-900">⋮</span>).</li>
                  <li>2. Choose <span className="font-semibold text-slate-900">Install WitCraft</span> or <span className="font-semibold text-slate-900">Create Shortcut / App</span>.</li>
                  <li>3. Daily riddles and downloaded packs stay cached for offline solving.</li>
                </ol>
              )}
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
