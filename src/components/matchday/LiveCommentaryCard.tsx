import { memo } from 'react';
import { MessageSquareText } from 'lucide-react';
import type { MatchEvent } from '../../types/game';

export type CommentaryFilter = 'all' | 'highlights' | 'tactics';

interface LiveCommentaryCardProps {
  visibleClassName?: string;
  totalEventsCount: number;
  events: MatchEvent[];
  homeClubId: string;
  homeClubName: string;
  awayClubName: string;
  commentaryFilter: CommentaryFilter;
  onChangeFilter: (next: CommentaryFilter) => void;
  getEventBadge: (type: MatchEvent['type']) => { tag: string; cls: string };
}

export const LiveCommentaryCard = memo(function LiveCommentaryCard({
  visibleClassName = '',
  totalEventsCount,
  events,
  homeClubId,
  homeClubName,
  awayClubName,
  commentaryFilter,
  onChangeFilter,
  getEventBadge,
}: LiveCommentaryCardProps) {
  return (
    <div
      className={`${visibleClassName} bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="w-4 h-4 text-emerald-400" />
          <h3 className="font-bold text-sm">Diễn biến &amp; Bình luận trực tiếp</h3>
          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[11px] font-semibold">
            {totalEventsCount} tình huống
          </span>
        </div>
        <div className="flex items-center gap-1 text-[11px]">
          {(
            [
              ['all', 'Tất cả'],
              ['highlights', 'Điểm nhấn'],
              ['tactics', 'Chiến thuật'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onChangeFilter(key)}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${
                commentaryFilter === key
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1 text-xs">
        {events.map((ev, idx) => {
          const badge = getEventBadge(ev.type);
          const isHomeEv = ev.teamId === homeClubId;
          return (
            <div
              key={`${ev.minute}-${ev.type}-${idx}`}
              className={`p-2.5 rounded-lg border flex items-start gap-2.5 ${
                ev.type === 'goal'
                  ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-100 font-semibold'
                  : ev.type === 'red' || ev.type === 'injury'
                  ? 'bg-rose-500/15 border-rose-500/45 text-rose-100 font-semibold'
                  : ev.type === 'yellow' || ev.type === 'halftime'
                  ? 'bg-amber-500/10 border-amber-500/35 text-amber-100'
                  : ev.type === 'save' || ev.type === 'shot' || ev.type === 'block' || ev.type === 'counter'
                  ? 'bg-slate-950 border-slate-700/80 text-slate-100'
                  : ev.type === 'shout' || ev.type === 'sub'
                  ? 'bg-sky-500/10 border-sky-500/35 text-sky-200'
                  : 'bg-slate-950/65 border-slate-800/80 text-slate-300'
              }`}
            >
              <span
                className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                  isHomeEv ? 'bg-sky-400' : 'bg-rose-400'
                }`}
                title={isHomeEv ? homeClubName : awayClubName}
              />
              <span className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold ${badge.cls}`}>
                {badge.tag}
              </span>
              <div className="flex-1 leading-relaxed">
                <span>{ev.text}</span>
                {ev.xg !== undefined && (
                  <span className="ml-2 inline-block px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 text-[10px] font-bold">
                    xG {ev.xg.toFixed(2)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
