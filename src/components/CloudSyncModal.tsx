import { useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  KeyRound,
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
import { changeAccountPassword } from '../services/accountService';
import { useGameStore } from '../store/gameStore';
import { playSuccessChime } from '../engine/soundEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';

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

  // Change Password form state
  const [showPwForm, setShowPwForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const isCloud = currentAccount?.mode === 'cloud';

  useEscapeKey(onClose);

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
    const synced = useGameStore
      .getState()
      .saveSlots.find((s) => s.slotId === activeSlotId)?.syncedCloud;
    setStatusMsg({
      ok: true,
      text: synced
        ? `Đã đồng bộ tức thì Ô #${activeSlotId.replace('slot_', '')} lên Cloud (sẵn sàng mở trên mọi thiết bị).`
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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setStatusMsg({ ok: false, text: 'Mật khẩu mới phải dài tối thiểu 8 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatusMsg({ ok: false, text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setBusy(true);
    const res = await changeAccountPassword(currentAccount, currentPassword, newPassword);
    setBusy(false);
    if (res.ok) {
      playSuccessChime();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPwForm(false);
      setStatusMsg({ ok: true, text: 'Đã đổi mật khẩu tài khoản thành công!' });
    } else {
      setStatusMsg({ ok: false, text: res.error ?? 'Đổi mật khẩu thất bại.' });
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
                5 ô sự nghiệp riêng biệt • Đồng bộ đa thiết bị qua Cloud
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
              onClick={() => setShowPwForm((v) => !v)}
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-sky-400" />
              Đổi mật khẩu
            </button>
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

          {showPwForm && (
            <form
              onSubmit={handleChangePassword}
              className="pt-3 mt-2 border-t border-slate-800 space-y-2.5"
            >
              <div className="font-bold text-slate-200">Đổi mật khẩu tài khoản</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Mật khẩu hiện tại"
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:border-emerald-400 focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mật khẩu mới (≥8 ký tự)"
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:border-emerald-400 focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPwForm(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-white cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  Cập nhật mật khẩu
                </button>
              </div>
            </form>
          )}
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
