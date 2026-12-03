import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall.ts';

interface OfflineIndicatorProps {
  queuedCount?: number;
}

export function OfflineIndicator({ queuedCount = 0 }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 shadow-sm">
      <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
      <span>
        Offline Mode — Cached packs &amp; daily riddles active
        {queuedCount > 0 ? ` (${queuedCount} run${queuedCount === 1 ? '' : 's'} queued to sync)` : ''}
      </span>
    </div>
  );
}
