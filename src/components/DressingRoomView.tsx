import { useMemo, useState } from 'react';
import { Crown, HeartHandshake, MessageSquare, ShieldAlert, Users } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

export function DressingRoomView() {
  const { userClubId, playersById, managerSupport, currentWeek, lastTeamMeetingWeek, holdTeamMeeting } =
    useGameStore();
  const [meetingResult, setMeetingResult] = useState<string | null>(null);

  const squad = useMemo(() => {
    if (!userClubId) return [];
    return Object.values(playersById)
      .filter((p) => p.clubId === userClubId)
      .sort((a, b) => b.ca - a.ca);
  }, [userClubId, playersById]);

  const avgMorale =
    squad.length > 0
      ? Math.round(squad.reduce((s, p) => s + (p.morale ?? 75), 0) / squad.length)
      : 75;

  const tiers = [
    {
      key: 'team_leader',
      title: 'Team Leaders (Thủ lĩnh phòng thay đồ)',
      desc: 'Ảnh hưởng lớn nhất tới tinh thần tập thể — giữ lòng nhóm này để tránh nổi loạn.',
      color: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    },
    {
      key: 'highly_influential',
      title: 'Highly Influential (Trụ cột có tiếng nói)',
      desc: 'Các ngôi sao và cựu binh nòng cốt của đội một.',
      color: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    },
    {
      key: 'influential',
      title: 'Influential (Nhóm ổn định)',
      desc: 'Cầu thủ đội một có ảnh hưởng trung bình.',
      color: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    },
    {
      key: 'other',
      title: 'Other Players (Tân binh & Cầu thủ trẻ)',
      desc: 'Chịu tác động cảm xúc từ nhóm Team Leaders.',
      color: 'border-slate-700 bg-slate-950/70 text-slate-300',
    },
  ] as const;

  const volatilePlayers = squad.filter(
    (p) => (p.hiddenAttributes?.dressingRoomTemperament ?? 12) <= 8
  );
  const cooldown = Math.max(0, 4 - (currentWeek - lastTeamMeetingWeek));

  const runMeeting = (tone: 'praise' | 'encourage' | 'demand_focus') => {
    const msg = holdTeamMeeting(tone);
    setMeetingResult(msg);
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Cards + Team Meeting */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-emerald-400" />
            Bầu không khí Phòng thay đồ
          </h2>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Tinh thần tập thể (Team Morale)</span>
                <span className="font-bold text-emerald-400">{avgMorale}%</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500" style={{ width: `${avgMorale}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Sự ủng hộ HLV (Manager Support)</span>
                <span className="font-bold text-sky-400">{managerSupport}%</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-sky-500" style={{ width: `${managerSupport}%` }} />
              </div>
            </div>
          </div>

          {volatilePlayers.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                Cầu thủ cá tính mạnh (dễ bất mãn nếu dự bị lâu):
              </div>
              <div>{volatilePlayers.map((p) => p.name).join(', ')}</div>
            </div>
          )}
        </div>

        {/* Team Meeting */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2 text-amber-400">
              <MessageSquare className="w-4 h-4" />
              Họp đội Phòng thay đồ (Team Meeting)
            </h2>
            <span className="text-xs text-slate-400">
              {cooldown > 0 ? `Chờ thêm ${cooldown} tuần` : 'Sẵn sàng tổ chức'}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Tác động trực tiếp lên tinh thần cả đội thông qua hiệu ứng lan truyền (Morale Ripple) từ nhóm Team Leaders.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <button
              disabled={cooldown > 0}
              onClick={() => runMeeting('praise')}
              className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-left disabled:opacity-40 cursor-pointer"
            >
              <div className="font-bold text-emerald-400">Khen ngợi tinh thần</div>
              <p className="text-slate-400 mt-1">Tăng hưng phấn khi đội đang có phong độ tốt.</p>
            </button>
            <button
              disabled={cooldown > 0}
              onClick={() => runMeeting('encourage')}
              className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-left disabled:opacity-40 cursor-pointer"
            >
              <div className="font-bold text-sky-400">Động viên vượt khó</div>
              <p className="text-slate-400 mt-1">Xốc lại tinh thần sau chuỗi kết quả không tốt.</p>
            </button>
            <button
              disabled={cooldown > 0}
              onClick={() => runMeeting('demand_focus')}
              className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-left disabled:opacity-40 cursor-pointer"
            >
              <div className="font-bold text-amber-400">Nhắc nhở mục tiêu</div>
              <p className="text-slate-400 mt-1">Giữ kỷ luật phòng thay đồ và sự tập trung cao.</p>
            </button>
          </div>

          {meetingResult && (
            <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-medium">
              {meetingResult}
            </div>
          )}
        </div>
      </div>

      {/* 4-Tier Dressing Room Hierarchy */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-400" />
          Phân cấp Phòng thay đồ (Dressing Room Hierarchy)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tiers.map((tier) => {
            const members = squad.filter((p) => p.hierarchyTier === tier.key);
            return (
              <div key={tier.key} className={`rounded-xl border p-3.5 space-y-2 ${tier.color}`}>
                <div className="flex items-center justify-between">
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    {tier.key === 'team_leader' && <Crown className="w-3.5 h-3.5" />}
                    {tier.title}
                  </div>
                  <span className="text-[11px] font-bold">{members.length} người</span>
                </div>
                <p className="text-[11px] opacity-80">{tier.desc}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {members.length === 0 ? (
                    <span className="text-[11px] text-slate-500">Chưa có cầu thủ nào ở bậc này.</span>
                  ) : (
                    members.map((p) => (
                      <span
                        key={p.id}
                        className="px-2 py-0.5 rounded bg-slate-950/80 border border-slate-700/80 text-[11px] text-slate-100"
                      >
                        {p.name}{' '}
                        <span className="text-emerald-400">({p.morale ?? 75}%)</span>
                      </span>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
