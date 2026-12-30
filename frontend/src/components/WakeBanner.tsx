import { AlertTriangle, Loader2 } from 'lucide-react';

interface WakeBannerProps {
  status: 'checking' | 'waking' | 'ready' | 'error';
  onRetry: () => void;
}

export function WakeBanner({ status, onRetry }: WakeBannerProps) {
  if (status === 'ready' || status === 'checking') return null;

  return (
    <div
      className={`mx-4 mt-3 flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-xs font-mono ${
        status === 'waking'
          ? 'border-[#E6C99E] bg-[#FFF8EB] text-[#7A4E0B]'
          : 'border-[#E7B4AD] bg-[#FFF1EF] text-[#912416]'
      }`}
    >
      <div className="flex items-center gap-2">
        {status === 'waking' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F26419]" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5 text-[#D93829]" />
        )}
        <span>
          {status === 'waking'
            ? 'Waking up backend server (free-tier cold start may take ~30s)...'
            : 'Cannot reach backend server. Ensure FastAPI is running on port 8000.'}
        </span>
      </div>
      {status === 'error' && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded border border-[#912416]/30 bg-white px-2 py-0.5 font-medium hover:bg-[#FFF8F7]"
        >
          Retry
        </button>
      )}
    </div>
  );
}
