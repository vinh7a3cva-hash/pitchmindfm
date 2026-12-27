import { useState } from 'react';
import { MonitorDown, WifiOff, X } from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';

interface InstallAppButtonProps {
  compact?: boolean;
}

export function InstallAppButton({ compact = false }: InstallAppButtonProps) {
  const { canPrompt, isStandalone, isOnline, triggerInstall } = usePwaInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleClick = async () => {
    if (canPrompt) {
      const outcome = await triggerInstall();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide((prev) => !prev);
  };

  return (
    <div className="relative inline-flex items-center gap-2">
      {!isOnline && (
        <span
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold"
          title="Đang chạy bằng dữ liệu đã lưu sẵn trên máy"
        >
          <WifiOff className="w-3.5 h-3.5" />
          Chế độ Offline
        </span>
      )}

      {!isStandalone && (
        <button
          type="button"
          onClick={() => void handleClick()}
          className={
            compact
              ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-300 text-xs font-semibold cursor-pointer transition'
              : 'inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer shadow-lg shadow-indigo-950/50 transition'
          }
          title="Cài đặt PitchMind FM thành ứng dụng Windows chạy độc lập & offline"
        >
          <MonitorDown className="w-3.5 h-3.5" />
          <span>Cài App Windows</span>
        </button>
      )}

      {showGuide && !isStandalone && (
        <div
          className={`absolute ${compact ? 'right-0' : 'left-0'} top-full mt-2 w-80 z-50 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-4 text-left text-xs text-slate-200 space-y-2`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-indigo-300">Cài PitchMind FM lên Windows</span>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer"
              aria-label="Đóng hướng dẫn"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-slate-400 leading-relaxed">
            Mở bằng <strong>Microsoft Edge</strong> hoặc <strong>Google Chrome</strong> trên Windows rồi thực hiện 1 trong 2 cách:
          </p>
          <ol className="list-decimal list-inside space-y-1 text-slate-300">
            <li>
              Nhấn biểu tượng <strong>Cài đặt ứng dụng</strong> (hình màn hình + dấu cộng) ở góc phải thanh địa chỉ.
            </li>
            <li>
              Hoặc mở Menu trình duyệt → <strong>Ứng dụng (Apps)</strong> → <strong>Cài đặt PitchMind FM</strong>.
            </li>
          </ol>
          <p className="text-[11px] text-emerald-400 pt-1 border-t border-slate-800">
            Sau khi cài, game có icon riêng ngoài Desktop / Start Menu và chơi được hoàn toàn Offline.
          </p>
        </div>
      )}
    </div>
  );
}
