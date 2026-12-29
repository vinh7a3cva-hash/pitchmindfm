import { useState } from 'react';
import { Activity, AlertTriangle, BarChart3, Binoculars, Compass, HeartHandshake, ShieldCheck, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { getPlayerForm } from '../engine/match/matchMath';
import { PlayerAvatar } from './MediaBadges';
import type { Player } from '../types/game';

interface Props {
  player: Player;
  onClose: () => void;
}

function getScoutLabel(val: number, inverse = false): { text: string; color: string } {
  if (inverse) {
    if (val >= 15) return { text: 'Rất dễ chấn thương (Pha lê)', color: 'text-rose-400' };
    if (val >= 12) return { text: 'Nguy cơ chấn thương khá cao', color: 'text-amber-400' };
    if (val >= 8) return { text: 'Thể trạng bình thường', color: 'text-slate-300' };
    return { text: 'Bền bỉ, ít chấn thương', color: 'text-emerald-400' };
  }
  if (val >= 16) return { text: 'Xuất sắc / Mẫu mực', color: 'text-emerald-400' };
  if (val >= 12) return { text: 'Tốt / Đáng tin cậy', color: 'text-sky-400' };
  if (val >= 8) return { text: 'Trung bình', color: 'text-amber-400' };
  return { text: 'Thấp / Dễ gây vấn đề', color: 'text-rose-400' };
}

export function PlayerProfileModal({ player, onClose }: Props) {
  const { userClubId, scoutedPlayerIds, scoutPlayer } = useGameStore();
  const [scoutMsg, setScoutMsg] = useState<string | null>(null);
  const isRevealed =
    player.clubId === userClubId ||
    player.ca >= 85 ||
    scoutedPlayerIds.includes(player.id);

  const h = player.hiddenAttributes ?? {
    matchAttitude: 12,
    trainingAttitude: 12,
    dressingRoomTemperament: 12,
    tacticalObedience: 12,
    injuryProneness: 9,
    loyalty: 12,
  };

  const hiddenRows = [
    { label: 'Thái độ thi đấu', val: h.matchAttitude, inverse: false },
    { label: 'Thái độ luyện tập', val: h.trainingAttitude, inverse: false },
    { label: 'Phòng thay đồ', val: h.dressingRoomTemperament, inverse: false },
    { label: 'Tuân thủ chiến thuật', val: h.tacticalObedience, inverse: false },
    { label: 'Mức độ trung thành', val: h.loyalty, inverse: false },
    { label: 'Tỉ lệ chấn thương', val: h.injuryProneness, inverse: true },
  ];

  const injuries = player.injuryHistory ?? [];
  const career = player.careerStats ?? [];
  const style = player.playstyle;
  const form = getPlayerForm(player);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full p-4 sm:p-5 space-y-4 shadow-2xl max-h-[92dvh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur flex items-start justify-between border-b border-slate-800 pb-3 pt-1 gap-3">
          <div className="flex items-center gap-3.5">
            <PlayerAvatar player={player} size="xl" />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-xs font-bold">
                  {player.position}
                </span>
                {(player.secondaryPositions ?? []).map((sp) => (
                  <span
                    key={sp}
                    title="Vị trí phụ có thể đá tốt"
                    className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-semibold"
                  >
                    {sp}
                  </span>
                ))}
                <h3 className="text-xl font-bold text-slate-100 ml-1">{player.name}</h3>
                <span
                  title={`Phong độ gần đây: TB ${form.avgRating} (${form.multiplier >= 1 ? '+' : ''}${Math.round((form.multiplier - 1) * 100)}% hiệu suất trận đấu)`}
                  className={`px-2 py-0.5 rounded border text-[10px] font-bold ${form.badgeClass}`}
                >
                  Phong độ: {form.arrow} {form.label} ({form.avgRating})
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {player.clubName} • {player.nation} • {player.age} tuổi •{' '}
                {isRevealed ? `CA ${player.ca} / PA ${player.pa}` : `CA ước lượng ~${Math.max(50, player.ca - 3)}–${Math.min(95, player.ca + 3)} / PA ???`}{' '}
                • {player.heightCm}cm / {player.weightKg}kg
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <button onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Playstyle & Best Role Card */}
        {style && (
          <div className="bg-emerald-950/35 border border-emerald-500/30 rounded-xl p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-400">
                <Compass className="w-4 h-4" />
                <span>Lối chơi: {style.name}</span>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                Role sở trường: {style.bestRole}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {style.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 rounded-full bg-slate-900 border border-emerald-500/30 text-slate-200 text-[11px]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Career Stats (Previous Seasons) */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-sky-400">
            <BarChart3 className="w-4 h-4" />
            <span>Thống kê các mùa giải trước</span>
          </div>
          {career.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có dữ liệu thi đấu các mùa trước.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800 text-left">
                    <th className="py-1.5 pr-3">Mùa giải</th>
                    <th className="py-1.5 px-2 text-center">Trận</th>
                    <th className="py-1.5 px-2 text-center">Bàn thắng</th>
                    <th className="py-1.5 px-2 text-center">Kiến tạo</th>
                    <th className="py-1.5 px-2 text-center">Phút thi đấu</th>
                    <th className="py-1.5 px-2 text-center">Thẻ V / Đ</th>
                    <th className="py-1.5 pl-2 text-right">Điểm TB</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {career.map((st) => (
                    <tr key={st.season} className="hover:bg-slate-900/60">
                      <td className="py-1.5 pr-3 font-semibold text-slate-200">{st.season}</td>
                      <td className="py-1.5 px-2 text-center">{st.apps}</td>
                      <td className="py-1.5 px-2 text-center font-bold text-emerald-400">{st.goals}</td>
                      <td className="py-1.5 px-2 text-center font-bold text-sky-400">{st.assists}</td>
                      <td className="py-1.5 px-2 text-center text-slate-300">{st.minutes.toLocaleString()}&apos;</td>
                      <td className="py-1.5 px-2 text-center">
                        <span className="text-amber-400">{st.yellowCards}</span> /{' '}
                        <span className="text-rose-400">{st.redCards}</span>
                      </td>
                      <td className="py-1.5 pl-2 text-right font-bold text-amber-300">{st.avgRating.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Hidden Attributes — Masked if Fog of War is ON and player is unscouted */}
        {!isRevealed ? (
          <div className="bg-indigo-950/35 border border-indigo-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <div className="font-bold text-indigo-300 flex items-center gap-1.5">
                <Binoculars className="w-4 h-4" />
                Hồ sơ Trinh sát Ẩn (Fog of War)
              </div>
              <p className="text-slate-400">
                Chỉ số tiềm năng (PA) và 6 chỉ số ẩn (Thái độ, Trung thành, Tỉ lệ chấn thương...) đang được ẩn. Bấm Check để mở khóa toàn bộ báo cáo!
              </p>
              {scoutMsg && <p className="text-amber-300 font-semibold">{scoutMsg}</p>}
            </div>
            <button
              onClick={() => {
                const res = scoutPlayer(player.id);
                setScoutMsg(res.message);
              }}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer shrink-0"
            >
              Check chỉ số ngay
            </button>
          </div>
        ) : (
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Báo cáo Chỉ số Ẩn (Thang 1–20)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {hiddenRows.map((row) => {
              const scout = getScoutLabel(row.val, row.inverse);
              const pct = (row.val / 20) * 100;
              const barColor = row.inverse
                ? row.val >= 14
                  ? 'bg-rose-500'
                  : row.val >= 11
                  ? 'bg-amber-400'
                  : 'bg-emerald-500'
                : row.val >= 15
                ? 'bg-emerald-500'
                : row.val >= 11
                ? 'bg-sky-500'
                : 'bg-amber-400';

              return (
                <div key={row.label} className="bg-slate-900 border border-slate-800 rounded-lg p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-300 font-medium">{row.label}</span>
                    <span className="font-bold text-slate-100">{row.val}/20</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                  <div className={`text-[11px] ${scout.color}`}>{scout.text}</div>
                </div>
              );
            })}
          </div>
        </div>
        )}

        {/* Traits & Injury History */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-sky-400">
              <HeartHandshake className="w-4 h-4" />
              <span>Đặc điểm thi đấu (Traits)</span>
            </div>
            {player.traits.length === 0 ? (
              <p className="text-slate-500">Không có đặc điểm nổi bật.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {player.traits.map((t) => (
                  <span
                    key={t}
                    className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 text-[11px]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-amber-400">
              <Activity className="w-4 h-4" />
              <span>Tiền sử Chấn thương ({injuries.length})</span>
            </div>
            {injuries.length === 0 ? (
              <p className="text-emerald-400">Hồ sơ y tế sạch — chưa ghi nhận chấn thương lớn.</p>
            ) : (
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {injuries.map((inj, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between bg-slate-900 border border-slate-800 rounded px-2 py-1"
                  >
                    <span className="flex items-center gap-1 text-slate-200">
                      <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                      {inj.type}
                    </span>
                    <span className="text-rose-400 font-semibold whitespace-nowrap ml-2">
                      {inj.weeksOut} tuần ({inj.season})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
