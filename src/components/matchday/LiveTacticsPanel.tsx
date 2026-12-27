import { memo } from 'react';
import { ArrowLeftRight, Megaphone, Sliders } from 'lucide-react';
import type { TeamRuntime } from '../../engine/matchEngine';
import type { Player, TeamInstructions } from '../../types/game';

interface LiveTacticsPanelProps {
  visibleClassName?: string;
  finished: boolean;
  userTeam: TeamRuntime;
  playersById: Record<string, Player>;
  selectedOutSlot: string;
  selectedInPlayer: string;
  shoutCooldown: number;
  shoutFeedback: string | null;
  onSelectOutSlot: (slotId: string) => void;
  onSelectInPlayer: (playerId: string) => void;
  onSub: () => void;
  onSwapPositions: (slotIdA: string, slotIdB: string) => void;
  onShout: (shout: 'encourage' | 'demand_more' | 'focus' | 'calm_down' | 'praise') => void;
  onTweakTactics: (
    patch: Partial<TeamInstructions> & {
      whenLost?: 'counter_press' | 'regroup';
      whenWon?: 'counter' | 'hold_shape';
      lineOfEngagement?: 'low_block' | 'mid_block' | 'high_press';
      tackling?: 'stay_on_feet' | 'standard' | 'get_stuck_in';
      wasteTime?: boolean;
    }
  ) => void;
}

export const LiveTacticsPanel = memo(function LiveTacticsPanel({
  visibleClassName = '',
  finished,
  userTeam,
  playersById,
  selectedOutSlot,
  selectedInPlayer,
  shoutCooldown,
  shoutFeedback,
  onSelectOutSlot,
  onSelectInPlayer,
  onSub,
  onSwapPositions,
  onShout,
  onTweakTactics,
}: LiveTacticsPanelProps) {
  const ins = userTeam.tactics.instructions;

  return (
    <div
      className={`${visibleClassName} bg-slate-900 border border-emerald-500/30 rounded-xl p-4 space-y-4`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-bold text-emerald-400">
          <Sliders className="w-4 h-4" />
          <span>Chỉ đạo &amp; Chiến thuật</span>
        </div>
        <span className="text-[11px] text-slate-400">
          Thay người: {userTeam.subsUsed} / 5
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div>
          <span className="text-slate-400 block mb-1">Tâm lý (Mentality)</span>
          <select
            disabled={finished}
            value={ins.mentality}
            onChange={(e) =>
              onTweakTactics({
                mentality: e.target.value as typeof ins.mentality,
              })
            }
            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
          >
            <option value="very_defensive">Siêu thủ (Bus)</option>
            <option value="defensive">Phòng ngự</option>
            <option value="balanced">Cân bằng</option>
            <option value="positive">Chủ động</option>
            <option value="attacking">Tấn công tổng lực</option>
          </select>
        </div>
        <div>
          <span className="text-slate-400 block mb-1">Khối phòng ngự</span>
          <select
            disabled={finished}
            value={ins.outOfPossession.lineOfEngagement}
            onChange={(e) =>
              onTweakTactics({
                lineOfEngagement: e.target.value as 'low_block' | 'mid_block' | 'high_press',
              })
            }
            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
          >
            <option value="high_press">High Press</option>
            <option value="mid_block">Mid Block</option>
            <option value="low_block">Low Block</option>
          </select>
        </div>
        <div>
          <span className="text-slate-400 block mb-1">Khi mất bóng</span>
          <select
            disabled={finished}
            value={ins.inTransition.whenLost}
            onChange={(e) =>
              onTweakTactics({
                whenLost: e.target.value as 'counter_press' | 'regroup',
              })
            }
            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
          >
            <option value="counter_press">Counter-Press</option>
            <option value="regroup">Regroup</option>
          </select>
        </div>
        <div>
          <span className="text-slate-400 block mb-1">Vào bóng / Câu giờ</span>
          <div className="flex gap-1.5">
            <select
              disabled={finished}
              value={ins.outOfPossession.tackling}
              onChange={(e) =>
                onTweakTactics({
                  tackling: e.target.value as 'stay_on_feet' | 'standard' | 'get_stuck_in',
                })
              }
              className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1.5"
            >
              <option value="stay_on_feet">An toàn</option>
              <option value="standard">Thường</option>
              <option value="get_stuck_in">Rát</option>
            </select>
            <button
              disabled={finished}
              onClick={() => onTweakTactics({ wasteTime: !userTeam.wasteTime })}
              className={`px-2 py-1 rounded border text-[10px] font-bold whitespace-nowrap cursor-pointer ${
                userTeam.wasteTime
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-950 text-slate-400 border-slate-700'
              }`}
              title="Câu giờ bóng chết"
            >
              Câu giờ
            </button>
          </div>
        </div>
      </div>

      {/* Live 11-Player Quick Status, 1-Click Sub & Live Position Swap */}
      <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-emerald-400">
            Đội hình 11 người (Bấm chọn để thay hoặc đảo vị trí)
          </span>
          <span className="text-[10px] text-slate-500">Điểm • Thể lực</span>
        </div>
        <div className="max-h-[210px] overflow-y-auto pr-1 space-y-1">
          {userTeam.tactics.startingXI.map((s) => {
            const p = playersById[s.playerId];
            const isRed = userTeam.redCardIds.includes(s.playerId);
            const isYellow = userTeam.yellowCards.includes(s.playerId);
            const stam = Math.round(userTeam.stamina[s.playerId] ?? 100);
            const rat = (userTeam.ratings[s.playerId] ?? 6.5).toFixed(1);
            const isPicked = selectedOutSlot === s.slotId;
            const canSwapWithPicked = !finished && !isRed && Boolean(selectedOutSlot) && !isPicked;
            return (
              <div
                key={s.slotId}
                className={`w-full px-2 py-1 rounded-md border flex items-center justify-between gap-1.5 transition ${
                  isPicked
                    ? 'bg-sky-500/20 border-sky-400 text-white'
                    : 'bg-slate-950/75 border-slate-800 hover:border-slate-700 text-slate-200'
                }`}
              >
                <button
                  type="button"
                  disabled={finished || isRed}
                  onClick={() => onSelectOutSlot(isPicked ? '' : s.slotId)}
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer disabled:opacity-45"
                >
                  <span className="px-1 py-0.5 rounded bg-slate-800 text-[9px] font-bold text-emerald-400 w-7 text-center shrink-0">
                    {s.label}
                  </span>
                  <span className="truncate font-medium">
                    {p?.name.split(' ').slice(-1)[0] ?? ''}
                  </span>
                  {isYellow && <span title="Thẻ vàng">🟨</span>}
                  {isRed && <span title="Thẻ đỏ">🟥</span>}
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canSwapWithPicked && (
                    <button
                      type="button"
                      onClick={() => {
                        onSwapPositions(selectedOutSlot, s.slotId);
                        onSelectOutSlot('');
                      }}
                      className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-[10px] font-bold cursor-pointer transition"
                      title="Đảo vị trí ngay trên sân với cầu thủ đang chọn"
                    >
                      ⇄ Đổi
                    </button>
                  )}
                  <span
                    className={`font-bold text-[11px] ${
                      Number(rat) >= 7.2
                        ? 'text-emerald-400'
                        : Number(rat) < 6.2
                        ? 'text-rose-400'
                        : 'text-slate-300'
                    }`}
                  >
                    {rat}
                  </span>
                  <div className="w-10 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        stam >= 70 ? 'bg-emerald-500' : stam >= 50 ? 'bg-amber-400' : 'bg-rose-500'
                      }`}
                      style={{ width: `${stam}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 w-7 text-right">{stam}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Substitutions */}
      <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-sky-400">
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>Thay người nhanh</span>
        </div>
        <select
          disabled={finished || userTeam.subsUsed >= 5}
          value={selectedOutSlot}
          onChange={(e) => onSelectOutSlot(e.target.value)}
          className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
        >
          <option value="">-- Chọn cầu thủ ra sân --</option>
          {userTeam.tactics.startingXI
            .filter((s) => !userTeam.redCardIds.includes(s.playerId))
            .map((s) => {
              const p = playersById[s.playerId];
              const stam = Math.round(userTeam.stamina[s.playerId] ?? 100);
              const yc = userTeam.yellowCards.includes(s.playerId) ? ' 🟨' : '';
              return (
                <option key={s.slotId} value={s.slotId}>
                  [{s.label}] {p?.name} ({stam}% thể lực){yc}
                </option>
              );
            })}
        </select>
        <div className="flex gap-2">
          <select
            disabled={finished || userTeam.subsUsed >= 5}
            value={selectedInPlayer}
            onChange={(e) => onSelectInPlayer(e.target.value)}
            className="flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
          >
            <option value="">-- Chọn cầu thủ dự bị vào --</option>
            {userTeam.tactics.substitutes.map((pid) => {
              const p = playersById[pid];
              return (
                <option key={pid} value={pid}>
                  [{p?.position}] {p?.name} (CA {p?.ca})
                </option>
              );
            })}
          </select>
          <button
            disabled={finished || !selectedOutSlot || !selectedInPlayer || userTeam.subsUsed >= 5}
            onClick={onSub}
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold disabled:opacity-40 cursor-pointer shrink-0"
          >
            Thay
          </button>
        </div>
      </div>

      {/* Touchline Shouts */}
      <div className="pt-3 border-t border-slate-800">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="flex items-center gap-1.5 font-semibold text-amber-400">
            <Megaphone className="w-3.5 h-3.5" />
            Hô ngoài đường biên
          </span>
          <span className="text-[11px] text-slate-400">
            {shoutFeedback ?? (shoutCooldown > 0 ? `Hồi chiêu: ${shoutCooldown}'` : 'Sẵn sàng')}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['encourage', 'Encourage'],
              ['demand_more', 'Demand More'],
              ['focus', 'Focus'],
              ['calm_down', 'Calm Down'],
              ['praise', 'Praise'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              disabled={finished || shoutCooldown > 0}
              onClick={() => onShout(key)}
              className="px-2.5 py-1 rounded-md bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs disabled:opacity-40 cursor-pointer"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
});
