import { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  GraduationCap,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { YouthTrainingFocus } from '../types/game';

const FOCUS_LABELS: { id: YouthTrainingFocus; label: string }[] = [
  { id: 'balanced', label: 'Cân bằng (Toàn diện)' },
  { id: 'technical', label: 'Kỹ thuật & Dứt điểm' },
  { id: 'physical', label: 'Thể chất & Tốc độ' },
  { id: 'mental', label: 'Tư duy & Chiến thuật' },
];

export function YouthAcademyPanel() {
  const {
    userClubId,
    clubsById,
    playersById,
    facilities,
    currentWeek,
    youthAcademy,
    lastYouthIntakeWeek,
    runYouthIntake,
    setYouthAcademyMentor,
    setYouthAcademyFocus,
    promoteYouthPlayer,
    releaseYouthPlayer,
    setActiveTab,
  } = useGameStore();

  const [toast, setToast] = useState<{ ok: boolean; message: string } | null>(null);

  const userClub = userClubId ? clubsById[userClubId] : null;
  const mentors = useMemo(() => {
    if (!userClubId) return [];
    return Object.values(playersById)
      .filter((p) => p.clubId === userClubId && p.age >= 24)
      .sort((a, b) => b.ca - a.ca);
  }, [userClubId, playersById]);

  const cooldownLeft =
    youthAcademy.length === 0 ? 0 : Math.max(0, 10 - (currentWeek - lastYouthIntakeWeek));

  if (!userClub) return null;

  return (
    <div className="space-y-4">
      {/* Academy Header & Intake Trigger */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/40 border border-indigo-500/35 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-black text-indigo-300 flex items-center gap-2">
              <GraduationCap className="w-5 h-5" />
              Học viện Đào tạo Trẻ — Lò {userClub.name} (U15–U18)
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-bold">
              Cấp Học viện: {facilities.youthLevel}/5 ★
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 text-xs font-semibold">
              Học viên: {youthAcademy.length} / 14
            </span>
          </div>
          <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
            Tuyển sinh lứa măng non 15–18 tuổi, gán <strong className="text-sky-300">Đàn anh kèm cặp (Mentoring +42% XP/tuần)</strong> để đẩy nhanh tốc độ tăng CA và kế thừa đặc điểm thi đấu (Trait), rồi đôn thẳng lên Đội một với mức lương cực rẻ!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition"
          >
            Nâng cấp Học viện ({facilities.youthLevel}/5★)
          </button>
          <button
            type="button"
            disabled={cooldownLeft > 0 || youthAcademy.length >= 14}
            onClick={() => setToast(runYouthIntake())}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-45 cursor-pointer shadow-lg shadow-indigo-950/60 transition"
          >
            <UserPlus className="w-4 h-4" />
            {cooldownLeft > 0
              ? `Tuyển sinh sau ${cooldownLeft} tuần`
              : youthAcademy.length >= 14
              ? 'Học viện đã kín (14/14)'
              : 'Tuyển sinh Khóa mới (Youth Intake)'}
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            toast.ok
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
              : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
          }`}
        >
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-white cursor-pointer ml-3">
            ✕
          </button>
        </div>
      )}

      {/* Academy Roster Grid */}
      {youthAcademy.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <Sparkles className="w-8 h-8 text-indigo-400 mx-auto" />
          <div className="text-sm font-bold text-slate-200">
            Học viện trẻ chưa có học viên nào ở khóa này
          </div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Bấm nút <strong>Tuyển sinh Khóa mới (Youth Intake)</strong> để tìm kiếm 5–6 tài năng trẻ 15–18 tuổi (tỉ lệ ra Wonderkid 5★ tăng mạnh khi nâng cấp Học viện lên 4–5★!).
          </p>
          <button
            type="button"
            onClick={() => setToast(runYouthIntake())}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Mở đợt Tuyển sinh đầu tiên ngay!
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 text-xs">
          {youthAcademy.map((yp) => {
            const mentor = yp.mentorPlayerId ? playersById[yp.mentorPlayerId] : undefined;
            return (
              <div
                key={yp.id}
                className={`bg-slate-900 border rounded-xl p-4 space-y-3 ${
                  yp.potentialStars >= 5
                    ? 'border-amber-500/45 shadow-lg shadow-amber-950/20'
                    : 'border-slate-800'
                }`}
              >
                {/* Top row: Identity + Potential Stars */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        {yp.position}
                      </span>
                      {yp.secondaryPositions.map((sp) => (
                        <span
                          key={sp}
                          className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-semibold"
                        >
                          {sp}
                        </span>
                      ))}
                      <span className="font-bold text-slate-100 text-sm truncate">{yp.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {yp.age} tuổi • {yp.nation} • {yp.heightCm}cm • Chân {yp.preferredFoot === 'Left' ? 'Trái' : 'Phải'}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="flex items-center justify-end gap-0.5 text-amber-400">
                      {Array.from({ length: yp.potentialStars }).map((_, i) => (
                        <Star key={i} className="w-3 h-3 fill-amber-400" />
                      ))}
                    </div>
                    <div className="font-black text-slate-100 mt-1">
                      CA <span className="text-sky-400">{yp.ca}</span> / PA{' '}
                      <span className="text-emerald-400">{yp.pa}</span>
                    </div>
                  </div>
                </div>

                {/* Growth XP Progress */}
                <div>
                  <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                    <span>
                      Tiến độ phát triển (+1 CA){' '}
                      {yp.levelsGained > 0 && (
                        <strong className="text-emerald-400">(Đã tăng +{yp.levelsGained})</strong>
                      )}
                    </span>
                    <span className="font-bold text-indigo-300">{yp.growthXp}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
                      style={{ width: `${Math.min(100, yp.growthXp)}%` }}
                    />
                  </div>
                </div>

                {/* Focus & Mentor Controls */}
                <div className="grid grid-cols-1 gap-2 pt-1">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Giáo án Học viện</label>
                    <select
                      value={yp.trainingFocus}
                      onChange={(e) =>
                        setYouthAcademyFocus(yp.id, e.target.value as YouthTrainingFocus)
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px]"
                    >
                      {FOCUS_LABELS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 flex items-center justify-between mb-1">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-sky-400" />
                        Đàn anh kèm cặp (Mentoring)
                      </span>
                      {mentor && <span className="text-emerald-400 font-bold">+42% XP/tuần</span>}
                    </label>
                    <select
                      value={yp.mentorPlayerId ?? ''}
                      onChange={(e) => setYouthAcademyMentor(yp.id, e.target.value || null)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px]"
                    >
                      <option value="">-- Chưa chọn đàn anh (24+ tuổi) --</option>
                      {mentors.map((m) => (
                        <option key={m.id} value={m.id}>
                          [{m.position}] {m.name} ({m.age}t • CA {m.ca})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Promote & Release Actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => releaseYouthPlayer(yp.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-rose-950/60 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Thanh lý
                  </button>
                  <button
                    type="button"
                    onClick={() => setToast(promoteYouthPlayer(yp.id))}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    Đôn lên Đội một
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
