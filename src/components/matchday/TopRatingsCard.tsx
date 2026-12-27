import { memo } from 'react';
import { Award } from 'lucide-react';
import type { Player } from '../../types/game';

interface TopRatingsCardProps {
  visibleClassName?: string;
  topRatedPlayers: { id: string; rat: number; clubName: string }[];
  playersById: Record<string, Player>;
}

export const TopRatingsCard = memo(function TopRatingsCard({
  visibleClassName = '',
  topRatedPlayers,
  playersById,
}: TopRatingsCardProps) {
  return (
    <div
      className={`${visibleClassName} bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-2`}
    >
      <div className="flex items-center gap-1.5 font-bold text-sm text-amber-400">
        <Award className="w-4 h-4" />
        <span>Data Hub — Chấm điểm xuất sắc</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {topRatedPlayers.map((item, idx) => {
          const p = playersById[item.id];
          return (
            <div
              key={item.id}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 border ${
                idx === 0
                  ? 'bg-amber-500/15 border-amber-500/40'
                  : 'bg-slate-950/70 border-slate-800'
              }`}
            >
              <div className="truncate pr-1">
                <span className="font-semibold text-slate-100">
                  {idx === 0 ? '★ ' : ''}
                  {p?.name.split(' ').slice(-1)[0] ?? ''}
                </span>
                <span className="text-[10px] text-slate-400 block truncate">{item.clubName}</span>
              </div>
              <span className="font-black text-emerald-400">{item.rat.toFixed(1)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
});
