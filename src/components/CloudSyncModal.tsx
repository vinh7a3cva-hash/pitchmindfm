import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import {
  getLeaderboard,
  submitLeaderboard,
  type LeaderboardEntry,
} from '../services/backendClient';
import { useGameStore } from '../store/gameStore';
import { playSuccessChime } from '../engine/soundEngine';

interface Props {
  onClose: () => void;
}

export function CloudSyncModal({ onClose }: Props) {
  const {
    currentAccount,
    userClubId,
    clubsById,
    activeSlotId,
    saveSlots,
    managerName,
    seasonYear,
    trophies,
    managerReputation,
    saveGame,
    logoutAccountSession,
  } = useGameStore();

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const isCloud = currentAccount?.mode === 'cloud';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!isCloud) return;
    let active = true;
    getLeaderboard().then((lb) => {
      if (active) setLeaderboard(lb);
    });
    return () => {
      active = false;
    };
  }, [isCloud]);

  const handleForceSync = async () => {
    if (!userClubId) return;
    setBusy(true);
    await saveGame(activeSlotId);
    setBusy(false);
    playSuccessChime();
    setStatusMsg({
      ok: true,
      text: isCloud
        ? `Đã đồng bộ tức thì Ô #${activeSlotId.replace('slot_', '')} lên Máy chủ Tài khoản (SHA-256 ✓).`
        : `Đã lưu an toàn Ô #${activeSlotId.replace('slot_', '')} vào Tài khoản @${currentAccount?.username}.`,
    });
  };

  const handleSubmitLeaderboard = async () => {
    if (!userClubId || !isCloud) return;
    setBusy(true);
    const clubName = clubsById[userClubId]?.name ?? 'CLB';
    const userTrophies = trophies.filter((t) => t.clubId === userClubId).length;
    const res = await submitLeaderboard({
      managerName,
      clubName,
      seasonYear,
      trophiesCount: userTrophies,
      managerReputation,
    });
    setBusy(false);
    if (res.ok && res.entries) {
      playSuccessChime();
      setLeaderboard(res.entries);
      setStatusMsg({ ok: true, text: 'Đã ghi danh thành công lên Bảng Vàng HLV Toàn cầu!' });
    } else {
      setStatusMsg({ ok: false, text: res.error ?? 'Không thể gửi thành tích.' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88vh] overflow-y-auto fm-surface rounded-2xl border-emerald-500/40 p-5 space-y-4 text-xs text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">
                Tài khoản @{currentAccount?.username ?? 'HLV'}
              </h2>
              <p className="text-[11px] text-slate-400">
                Tiến trình tự động lưu theo tài khoản • Bảo mật PBKDF2 + SHA-256
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Account Sync Status */}
        <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-white">
              {isCloud ? (
                <Cloud className="w-4 h-4 text-emerald-400" />
              ) : (
                <CloudOff className="w-4 h-4 text-sky-400" />
              )}
              <span>
                {isCloud
                  ? 'Đã kết nối Máy chủ Tài khoản (Đồng bộ Cloud tự động)'
                  : 'Kho Tài khoản Cục bộ (Tự động lưu trên trình duyệt)'}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
              {saveSlots.length}/5 ô đang dùng
            </span>
          </div>

          {statusMsg && (
            <div
              className={`rounded-lg px-3 py-2 border font-medium ${
                statusMsg.ok
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {userClubId && (
              <button
                disabled={busy}
                onClick={handleForceSync}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Lưu &amp; Đồng bộ ngay
              </button>
            )}
            {userClubId && isCloud && (
              <button
                disabled={busy}
                onClick={handleSubmitLeaderboard}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trophy className="w-3.5 h-3.5" />
                Ghi danh Bảng Vàng HLV
              </button>
            )}
            <button
              onClick={async () => {
                await logoutAccountSession();
                onClose();
              }}
              className="ml-auto px-3 py-2 rounded-xl bg-slate-900 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/45 text-slate-300 hover:text-rose-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          </div>
        </div>

        {/* Security Guarantees */}
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          {[
            ['Cô lập theo Tài khoản', 'Mỗi tài khoản có 5 ô sự nghiệp tách biệt'],
            ['Chữ ký SHA-256', 'Kiểm tra toàn vẹn dữ liệu chống sửa trái phép'],
            ['Xác thực PBKDF2 + HMAC', 'Mật khẩu băm muối + Cookie HttpOnly & CSRF'],
            ['Lọc XSS & CSP', 'Chặn mã độc, Prototype Pollution & Clickjacking'],
          ].map(([title, sub]) => (
            <div key={title} className="bg-slate-950/70 border border-emerald-500/20 rounded-xl p-2.5">
              <div className="font-bold text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>{title}</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">{sub}</div>
            </div>
          ))}
        </div>

        {/* Global Hall of Fame Leaderboard (when Cloud server online) */}
        {isCloud && (
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="font-bold text-amber-300 flex items-center gap-1.5">
              <Trophy className="w-4 h-4" />
              <span>Bảng Vàng HLV Toàn cầu</span>
            </div>
            {leaderboard.length === 0 ? (
              <p className="text-slate-400">Chưa có HLV nào ghi danh. Hãy là người đầu tiên!</p>
            ) : (
              <div className="space-y-1.5">
                {leaderboard.slice(0, 10).map((row, idx) => (
                  <div
                    key={row.userId}
                    className="flex items-center justify-between bg-slate-900/75 rounded-lg px-3 py-1.5"
                  >
                    <div>
                      <span className="text-slate-500 mr-2">#{idx + 1}</span>
                      <strong className="text-white">{row.managerName}</strong>
                      <span className="text-slate-400 ml-1.5">
                        ({row.clubName} • {row.trophiesCount} cúp • Uy tín {row.managerReputation})
                      </span>
                    </div>
                    <span className="font-black text-emerald-400">{row.score} đ</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
