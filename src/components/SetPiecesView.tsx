import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Flag, Shield } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { SetPieceConfig } from '../types/game';

export function SetPiecesView() {
  const { userClubId, tacticsByClub, playersById, setPieceFamiliarity, updateSetPieces } =
    useGameStore();

  const tactics = userClubId ? tacticsByClub[userClubId] : undefined;

  const starters = useMemo(() => {
    if (!tactics) return [];
    return tactics.startingXI
      .map((s) => playersById[s.playerId])
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [tactics, playersById]);

  const outfield = starters.filter((p) => p.positionGroup !== 'GK');

  const topCorners = useMemo(
    () =>
      [...outfield].sort(
        (a, b) =>
          b.attributes.technical.crossing +
          b.attributes.technical.curve -
          (a.attributes.technical.crossing + a.attributes.technical.curve)
      ),
    [outfield]
  );
  const topFk = useMemo(
    () => [...outfield].sort((a, b) => b.attributes.technical.freeKick - a.attributes.technical.freeKick),
    [outfield]
  );
  const topPen = useMemo(
    () => [...outfield].sort((a, b) => b.attributes.technical.penalties - a.attributes.technical.penalties),
    [outfield]
  );

  if (!tactics) return null;

  const cfg: SetPieceConfig = tactics.setPieces ?? {
    attackingCorner: {
      delivery: 'in_swinging',
      target: 'near_post',
      aerialThreats: 5,
      outsideBox: 2,
      stayBack: 2,
    },
    defendingCorner: {
      zonalMark: 3,
      manMark: 4,
      edgeOfArea: 1,
      stayForward: 1,
    },
    throwInStyle: 'short',
    freeKickStyle: 'best_header',
    takers: {
      cornerTakerId: topCorners[0]?.id ?? '',
      freeKickTakerId: topFk[0]?.id ?? '',
      penaltyTakerId: topPen[0]?.id ?? '',
    },
  };

  // Auto-assign by Attribute Priority (FM24+ style!)
  const nonTakers = outfield.filter((p) => p.id !== cfg.takers.cornerTakerId);
  const aerialPool = [...nonTakers].sort(
    (a, b) =>
      b.attributes.physical.jumpingReach +
      b.attributes.technical.heading -
      (a.attributes.physical.jumpingReach + a.attributes.technical.heading)
  );
  const aerialAssigned = aerialPool.slice(0, cfg.attackingCorner.aerialThreats);
  const remaining1 = nonTakers.filter((p) => !aerialAssigned.some((x) => x.id === p.id));
  const stayBackAssigned = [...remaining1]
    .sort((a, b) => b.attributes.physical.pace - a.attributes.physical.pace)
    .slice(0, cfg.attackingCorner.stayBack);
  const outsideBoxAssigned = remaining1
    .filter((p) => !stayBackAssigned.some((x) => x.id === p.id))
    .slice(0, cfg.attackingCorner.outsideBox);

  // Defending 4 layers
  const defAerial = [...outfield].sort(
    (a, b) => b.attributes.physical.jumpingReach - a.attributes.physical.jumpingReach
  );
  const zonalPlayers = defAerial.slice(0, cfg.defendingCorner.zonalMark);
  const manMarkPlayers = defAerial.slice(
    cfg.defendingCorner.zonalMark,
    cfg.defendingCorner.zonalMark + cfg.defendingCorner.manMark
  );
  const weakestZonal = zonalPlayers[zonalPlayers.length - 1];

  return (
    <div className="space-y-5">
      {/* Header + Set Piece Familiarity */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Flag className="w-5 h-5 text-emerald-400" />
            Thiết lập Tình huống Cố định (Set Pieces)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Phân bổ tự động theo năng lực thực tế (Jumping Reach, Heading, Long Shots, Pace) — không lo vỡ bài khi xoay tua đội hình.
          </p>
        </div>
        <div className="text-right text-xs">
          <div className="text-slate-400 mb-1">Độ thuộc bài cố định (Set Piece Familiarity)</div>
          <div className="flex items-center gap-2">
            <div className="w-36 h-2 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500" style={{ width: `${setPieceFamiliarity}%` }} />
            </div>
            <span className="font-bold text-emerald-400">{setPieceFamiliarity}%</span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout: Attacking Corners vs Defending Corners */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Attacking Corners */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
          <h3 className="text-sm font-bold text-emerald-400">1. Tấn công Phạt góc (Attacking Corners)</h3>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Hướng bóng (Delivery)</label>
              <select
                value={cfg.attackingCorner.delivery}
                onChange={(e) =>
                  updateSetPieces({
                    ...cfg,
                    attackingCorner: {
                      ...cfg.attackingCorner,
                      delivery: e.target.value as 'in_swinging' | 'out_swinging',
                    },
                  })
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2"
              >
                <option value="in_swinging">In-swinging (Xoáy vào trong ★)</option>
                <option value="out_swinging">Out-swinging (Xoáy ra ngoài)</option>
              </select>
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Điểm rơi mục tiêu (Target)</label>
              <select
                value={cfg.attackingCorner.target}
                onChange={(e) =>
                  updateSetPieces({
                    ...cfg,
                    attackingCorner: {
                      ...cfg.attackingCorner,
                      target: e.target.value as SetPieceConfig['attackingCorner']['target'],
                    },
                  })
                }
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2"
              >
                <option value="near_post">Near Post (Cột gần ★)</option>
                <option value="far_post">Far Post (Cột xa)</option>
                <option value="centre">Trung tâm vòng cấm</option>
                <option value="short">Phối hợp ngắn (Short Corner)</option>
                <option value="mixed">Biến hóa (Mixed)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
              <div className="text-slate-400">Mũi nhọn không chiến</div>
              <input
                type="number"
                min={3}
                max={6}
                value={cfg.attackingCorner.aerialThreats}
                onChange={(e) =>
                  updateSetPieces({
                    ...cfg,
                    attackingCorner: { ...cfg.attackingCorner, aerialThreats: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 font-bold"
              />
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
              <div className="text-slate-400">Rìa vòng cấm (Z14)</div>
              <input
                type="number"
                min={1}
                max={3}
                value={cfg.attackingCorner.outsideBox}
                onChange={(e) =>
                  updateSetPieces({
                    ...cfg,
                    attackingCorner: { ...cfg.attackingCorner, outsideBox: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 font-bold"
              />
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
              <div className="text-slate-400">Stay Back (Thủ)</div>
              <input
                type="number"
                min={1}
                max={4}
                value={cfg.attackingCorner.stayBack}
                onChange={(e) =>
                  updateSetPieces({
                    ...cfg,
                    attackingCorner: { ...cfg.attackingCorner, stayBack: Number(e.target.value) },
                  })
                }
                className="mt-1 w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 font-bold"
              />
            </div>
          </div>

          {cfg.attackingCorner.stayBack < 2 ? (
            <div className="flex items-center gap-2 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Cảnh báo: Chỉ để {cfg.attackingCorner.stayBack} người Stay Back rất dễ ăn đòn phản công khi mất bóng!</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Chốt chặn chống phản công an toàn ({cfg.attackingCorner.stayBack} cầu thủ tốc độ cao).</span>
            </div>
          )}

          {/* Auto-Assigned Preview */}
          <div className="space-y-2 text-xs border-t border-slate-800 pt-3">
            <div>
              <span className="text-emerald-400 font-semibold">Không chiến (Near/Far Post): </span>
              <span className="text-slate-300">
                {aerialAssigned.map((p) => `${p.name} (Jmp ${p.attributes.physical.jumpingReach})`).join(', ')}
              </span>
            </div>
            <div>
              <span className="text-amber-400 font-semibold">Đón bóng hai (Zone 14): </span>
              <span className="text-slate-300">{outsideBoxAssigned.map((p) => p.name).join(', ') || '—'}</span>
            </div>
            <div>
              <span className="text-sky-400 font-semibold">Stay Back: </span>
              <span className="text-slate-300">
                {stayBackAssigned.map((p) => `${p.name} (Pace ${p.attributes.physical.pace})`).join(', ')}
              </span>
            </div>
          </div>
        </div>

        {/* Defending Corners (4 Layers) */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
          <h3 className="text-sm font-bold text-sky-400 flex items-center gap-1.5">
            <Shield className="w-4 h-4" />
            2. Phòng ngự Phạt góc (Cấu trúc 4 lớp)
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            {[
              ['Zonal 5m50', 'zonalMark', 2, 4],
              ['Kèm người', 'manMark', 3, 5],
              ['Chặn Z14', 'edgeOfArea', 1, 2],
              ['Cắm phản công', 'stayForward', 0, 2],
            ].map(([label, key, min, max]) => (
              <div key={key as string} className="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5">
                <div className="text-slate-400">{label}</div>
                <input
                  type="number"
                  min={min as number}
                  max={max as number}
                  value={cfg.defendingCorner[key as keyof SetPieceConfig['defendingCorner']]}
                  onChange={(e) =>
                    updateSetPieces({
                      ...cfg,
                      defendingCorner: {
                        ...cfg.defendingCorner,
                        [key as string]: Number(e.target.value),
                      },
                    })
                  }
                  className="mt-1 w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 font-bold"
                />
              </div>
            ))}
          </div>

          {weakestZonal && weakestZonal.attributes.physical.jumpingReach < 72 && (
            <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Mắt xích yếu (Weak-Link): {weakestZonal.name} đứng Zonal 5m50 có Jumping Reach khá thấp ({weakestZonal.attributes.physical.jumpingReach}).
              </span>
            </div>
          )}

          <div className="space-y-2 text-xs border-t border-slate-800 pt-3">
            <div>
              <span className="text-sky-400 font-semibold">Zonal Marking (Vạch 5m50): </span>
              <span className="text-slate-300">
                {zonalPlayers.map((p) => `${p.name} (Jmp ${p.attributes.physical.jumpingReach})`).join(', ')}
              </span>
            </div>
            <div>
              <span className="text-emerald-400 font-semibold">Man Marking (Kèm cao to): </span>
              <span className="text-slate-300">{manMarkPlayers.map((p) => p.name).join(', ')}</span>
            </div>
          </div>

          {/* Free Kicks, Throw-ins & Takers */}
          <div className="border-t border-slate-800 pt-3 space-y-3 text-xs">
            <div className="font-bold text-slate-200">3. Đá phạt, Ném biên & Người thực hiện</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-400 block mb-1">Ném biên 1/3 cuối sân</label>
                <select
                  value={cfg.throwInStyle}
                  onChange={(e) =>
                    updateSetPieces({
                      ...cfg,
                      throwInStyle: e.target.value as SetPieceConfig['throwInStyle'],
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                >
                  <option value="short">Short (Tam giác giữ bóng)</option>
                  <option value="mixed">Mixed</option>
                  <option value="long_flat">Long Flat Throw (Ném xa vòng cấm)</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Đá phạt treo bóng</label>
                <select
                  value={cfg.freeKickStyle}
                  onChange={(e) =>
                    updateSetPieces({
                      ...cfg,
                      freeKickStyle: e.target.value as SetPieceConfig['freeKickStyle'],
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                >
                  <option value="best_header">Treo vào cầu thủ đánh đầu tốt nhất</option>
                  <option value="direct">Ưu tiên sút thẳng</option>
                  <option value="short">Phối hợp ngắn giữ bóng</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Đá phạt góc</label>
                <select
                  value={cfg.takers.cornerTakerId}
                  onChange={(e) =>
                    updateSetPieces({ ...cfg, takers: { ...cfg.takers, cornerTakerId: e.target.value } })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                >
                  {topCorners.slice(0, 6).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Cro {p.attributes.technical.crossing})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Đá phạt trực tiếp</label>
                <select
                  value={cfg.takers.freeKickTakerId}
                  onChange={(e) =>
                    updateSetPieces({ ...cfg, takers: { ...cfg.takers, freeKickTakerId: e.target.value } })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                >
                  {topFk.slice(0, 6).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (FK {p.attributes.technical.freeKick})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Sút Phạt đền (Pen)</label>
                <select
                  value={cfg.takers.penaltyTakerId}
                  onChange={(e) =>
                    updateSetPieces({ ...cfg, takers: { ...cfg.takers, penaltyTakerId: e.target.value } })
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5"
                >
                  {topPen.slice(0, 6).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Pen {p.attributes.technical.penalties})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
