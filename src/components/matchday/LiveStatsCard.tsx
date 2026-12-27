import { memo } from 'react';

interface LiveStatsCardProps {
  visibleClassName?: string;
  homePossPct: number;
  homeXg: number;
  awayXg: number;
  homeShots: number;
  homeShotsOnTarget: number;
  awayShots: number;
  awayShotsOnTarget: number;
  homeCorners: number;
  awayCorners: number;
  homeFouls: number;
  awayFouls: number;
}

export const LiveStatsCard = memo(function LiveStatsCard({
  visibleClassName = '',
  homePossPct,
  homeXg,
  awayXg,
  homeShots,
  homeShotsOnTarget,
  awayShots,
  awayShotsOnTarget,
  homeCorners,
  awayCorners,
  homeFouls,
  awayFouls,
}: LiveStatsCardProps) {
  const rows = [
    {
      label: 'Kiểm soát bóng',
      hVal: `${homePossPct}%`,
      aVal: `${100 - homePossPct}%`,
      hNum: homePossPct,
      aNum: 100 - homePossPct,
    },
    {
      label: 'Bàn thắng kỳ vọng (xG)',
      hVal: homeXg.toFixed(2),
      aVal: awayXg.toFixed(2),
      hNum: homeXg,
      aNum: awayXg,
    },
    {
      label: 'Cú sút (Trúng đích)',
      hVal: `${homeShots} (${homeShotsOnTarget})`,
      aVal: `${awayShots} (${awayShotsOnTarget})`,
      hNum: homeShots,
      aNum: awayShots,
    },
    {
      label: 'Phạt góc',
      hVal: `${homeCorners}`,
      aVal: `${awayCorners}`,
      hNum: homeCorners,
      aNum: awayCorners,
    },
    {
      label: 'Phạm lỗi',
      hVal: `${homeFouls}`,
      aVal: `${awayFouls}`,
      hNum: homeFouls,
      aNum: awayFouls,
    },
  ];

  return (
    <div
      className={`${visibleClassName} bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-3`}
    >
      <h3 className="font-bold text-sm">Thống kê trực tiếp</h3>
      {rows.map((row) => {
        const total = row.hNum + row.aNum;
        const hPct = total > 0 ? Math.round((row.hNum / total) * 100) : 50;
        return (
          <div key={row.label} className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sky-400">{row.hVal}</span>
              <span className="text-slate-400 text-[11px]">{row.label}</span>
              <span className="font-bold text-rose-400">{row.aVal}</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden flex">
              <div className="bg-sky-500 transition-all duration-300" style={{ width: `${hPct}%` }} />
              <div className="bg-rose-500 transition-all duration-300" style={{ width: `${100 - hPct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
});
