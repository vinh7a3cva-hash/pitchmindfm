import { useMemo, useState } from 'react';
import { Briefcase, Building2, CheckCircle2, ShieldAlert, Star, Users, Wallet } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { ClubBadge } from './MediaBadges';

function fmt(eur: number): string {
  const sign = eur < 0 ? '-' : '';
  const abs = Math.abs(eur);
  if (abs >= 1_000_000) return `${sign}€${(abs / 1_000_000).toFixed(1)}M`;
  return `${sign}€${Math.round(abs / 1000)}K`;
}

export function StaffFinanceView() {
  const {
    userClubId,
    clubsById,
    staff,
    facilities,
    ffpNetHistory,
    seasonRevenueEur,
    seasonExpenseEur,
    managerReputation,
    sackedReason,
    trophies,
    upgradeStaffRole,
    upgradeFacility,
    switchUserClub,
  } = useGameStore();
  const [feedback, setFeedback] = useState<string | null>(null);

  const club = userClubId ? clubsById[userClubId] : null;
  const jobOffers = useMemo(() => {
    if (!userClubId) return [];
    const maxAllowedRep = Math.min(99, managerReputation + 8);
    return Object.values(clubsById)
      .filter((c) => c.id !== userClubId && c.reputation <= maxAllowedRep)
      .sort((a, b) => Math.abs(a.reputation - managerReputation) - Math.abs(b.reputation - managerReputation))
      .slice(0, 6);
  }, [clubsById, userClubId, managerReputation]);

  if (!club) return null;

  const currentSeasonNet = seasonRevenueEur - seasonExpenseEur;
  const rolling3YearNet = ffpNetHistory.reduce((s, v) => s + v, 0) + currentSeasonNet;
  const ffpOk = rolling3YearNet >= -30_000_000;

  return (
    <div className="space-y-5">
      {sackedReason && (
        <div className="p-4 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-100 text-xs space-y-1">
          <div className="font-black text-sm text-rose-300">THÔNG BÁO SA THẢI TỪ BAN LÃNH ĐẠO</div>
          <p>{sackedReason}</p>
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-semibold">
          {feedback}
        </div>
      )}

      {/* Top: FFP & Season Finance Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2 text-amber-400">
            <Wallet className="w-4 h-4" />
            Tài chính Mùa giải & Luật Công bằng Tài chính (FFP / PSR)
          </h2>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Doanh thu mùa</div>
              <div className="font-bold text-emerald-400 text-sm mt-0.5">{fmt(seasonRevenueEur)}</div>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Chi phí mùa</div>
              <div className="font-bold text-rose-400 text-sm mt-0.5">{fmt(seasonExpenseEur)}</div>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Lợi nhuận ròng</div>
              <div className={`font-bold text-sm mt-0.5 ${currentSeasonNet >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {fmt(currentSeasonNet)}
              </div>
            </div>
          </div>

          <div
            className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
              ffpOk
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}
          >
            {ffpOk ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />}
            <div>
              <div className="font-bold">
                Trạng thái FFP 3 mùa gần nhất: {ffpOk ? 'AN TOÀN' : 'CẢNH BÁO VI PHẠM (-€30M)'} ({fmt(rolling3YearNet)})
              </div>
              <div className="opacity-80 mt-0.5">
                Ngưỡng lỗ tối đa trong chu kỳ 3 mùa liên tiếp là -€30.0M. Vi phạm sẽ bị <strong>trừ 6 điểm khởi đầu mùa mới</strong> và <strong>cấm mua cầu thủ kỳ Hè</strong>. Số dư hiện tại: {fmt(club.balanceEur)}.
              </div>
            </div>
          </div>
        </div>

        {/* Facilities Level 1-5 */}
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2 text-sky-400">
            <Building2 className="w-4 h-4" />
            Nâng cấp Cơ sở vật chất (Facilities Level 1–5)
          </h2>
          <div className="space-y-2.5 text-xs">
            {(
              [
                ['stadiumLevel', `Sân vận động (${club.stadiumSeats.toLocaleString()} chỗ)`, 'Mở rộng +8.000 chỗ ngồi -> tăng mạnh tiền vé sân nhà.'],
                ['trainingLevel', 'Trung tâm Tập luyện', 'Tăng tốc độ phát triển chỉ số cầu thủ & độ thông thạo.'],
                ['youthLevel', 'Học viện Đào tạo Trẻ', 'Tăng +3 trần PA mỗi cấp cho lứa Newgen 17 tuổi cuối mùa (từ Cấp 4 ra 3 Newgen/mùa).'],
              ] as const
            ).map(([key, title, desc]) => {
              const lvl = facilities[key];
              const cost = lvl * 12_000_000;
              return (
                <div
                  key={key}
                  className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-slate-100">
                      {title} — <span className="text-sky-400">Cấp {lvl} / 5</span>
                    </div>
                    <div className="text-slate-400 mt-0.5">{desc}</div>
                  </div>
                  <button
                    disabled={lvl >= 5}
                    onClick={() => setFeedback(upgradeFacility(key))}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold whitespace-nowrap disabled:opacity-40 cursor-pointer"
                  >
                    {lvl >= 5 ? 'Tối đa' : `Nâng cấp (${fmt(cost)})`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Backroom Staff (5 roles) */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <h2 className="text-sm font-bold flex items-center gap-2 text-emerald-400">
          <Users className="w-4 h-4" />
          Hệ sinh thái Ban huấn luyện (Backroom Staff)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {staff.map((s) => {
            const cost = s.stars * 2_500_000;
            return (
              <div
                key={s.role}
                className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="text-[11px] text-slate-400 font-semibold">{s.title}</div>
                  <div className="font-bold text-sm text-slate-100 mt-0.5">{s.name}</div>
                  <div className="flex items-center gap-0.5 mt-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className={`w-3.5 h-3.5 ${
                          n <= s.stars ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="text-slate-400 mt-1.5">Lương tuần: {fmt(s.weeklyWageEur)}</div>
                </div>
                <button
                  disabled={s.stars >= 5}
                  onClick={() => setFeedback(upgradeStaffRole(s.role))}
                  className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-40 cursor-pointer"
                >
                  {s.stars >= 5 ? 'Đẳng cấp 5★' : `Thuê HLV ${s.stars + 1}★ (${fmt(cost)})`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      {/* Manager Career Profile & Job Market (Journeyman Mode) */}
      <div className="bg-slate-900 border border-indigo-500/35 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2 text-indigo-300">
              <Briefcase className="w-4 h-4" />
              Hồ sơ HLV &amp; Thị trường Việc làm (Job Market — Chuyển CLB)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Uy tín HLV càng cao càng nhận được lời mời từ các đại gia châu Âu. Chuyển sang CLB mới vẫn giữ nguyên toàn bộ phòng truyền thống, Quả Bóng Vàng và báo cáo Scout!
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 font-bold">
              Uy tín HLV: {managerReputation}/99
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 font-bold">
              Danh hiệu: {trophies.length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {jobOffers.map((offer) => (
            <div
              key={offer.id}
              className="bg-slate-950/75 border border-slate-800 hover:border-indigo-500/50 rounded-xl p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <ClubBadge club={offer} size="md" />
                <div className="min-w-0">
                  <div className="font-bold text-sm text-slate-100 truncate">{offer.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {offer.leagueName} • OVR {offer.avgOvrTop11}
                  </div>
                  <div className="text-[11px] text-emerald-400">
                    Ngân sách CN: {fmt(offer.transferBudgetEur)}
                  </div>
                </div>
              </div>
              <button
                onClick={() => switchUserClub(offer.id)}
                className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
              >
                Nhận lời dẫn dắt CLB này
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
