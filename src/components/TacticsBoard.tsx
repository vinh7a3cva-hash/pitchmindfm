import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Layers, Move, Play, RefreshCw } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import {
  computeIpZone,
  FORMATIONS,
  getPositionFit,
  ROLES,
  runSpatialAudit,
  TACTICAL_PRESETS,
} from '../engine/formations';
import { getPlayerForm } from '../engine/match/matchMath';
import type { Duty, Player, TacticalStyleId, ZoneCoord } from '../types/game';
import { PlayerProfileModal } from './PlayerProfileModal';

export function TacticsBoard() {
  const {
    userClubId,
    tacticsByClub,
    playersById,
    currentWeek,
    maxWeeks,
    liveSession,
    setActiveTab,
    playCurrentWeek,
    setFormation,
    applyStylePreset,
    updateTactics,
    swapStarterPlayer,
    moveStarterSlotZone,
    resetCustomIpZones,
    toggleSubPlayer,
    autoPickUserLineup,
  } = useGameStore();
  const [pitchMode, setPitchMode] = useState<'oop' | 'ip'>('oop');
  const [selectedMoveSlotId, setSelectedMoveSlotId] = useState<string | null>(null);
  const [draggingSlotId, setDraggingSlotId] = useState<string | null>(null);
  const [inspectPlayer, setInspectPlayer] = useState<Player | null>(null);

  const tactics = userClubId ? tacticsByClub[userClubId] : undefined;
  const audit = useMemo(() => (tactics ? runSpatialAudit(tactics) : null), [tactics]);

  const clubSquad = useMemo(() => {
    if (!userClubId) return [];
    return Object.values(playersById)
      .filter((p) => p.clubId === userClubId)
      .sort((a, b) => b.ca - a.ca);
  }, [playersById, userClubId]);

  if (!tactics || !userClubId) return null;

  const ins = tactics.instructions;
  const starterIds = new Set(tactics.startingXI.map((s) => s.playerId));
  const nonStarters = clubSquad.filter((p) => !starterIds.has(p.id));

  const updateSlotRole = (slotId: string, roleId: string) => {
    const roleDef = ROLES[roleId];
    const nextXI = tactics.startingXI.map((s) => {
      if (s.slotId !== slotId) return s;
      const duty: Duty = roleDef?.allowedDuties.includes(s.duty)
        ? s.duty
        : (roleDef?.allowedDuties[0] ?? 'support');
      const copy = { ...s, roleId, duty };
      delete copy.customIpZone; // Let the new Role immediately update IP pitch position!
      return copy;
    });
    updateTactics({ ...tactics, startingXI: nextXI });
  };

  const updateSlotDuty = (slotId: string, duty: Duty) => {
    const nextXI = tactics.startingXI.map((s) => {
      if (s.slotId !== slotId) return s;
      const copy = { ...s, duty };
      delete copy.customIpZone; // Let the new Duty immediately update IP pitch position!
      return copy;
    });
    updateTactics({ ...tactics, startingXI: nextXI });
  };

  const hasCustomIp = tactics.startingXI.some((s) => Boolean(s.customIpZone));

  return (
    <div className="space-y-5">
      {/* Pre-Match Lineup Confirmation Bar */}
      {currentWeek <= maxWeeks && !liveSession && (
        <div className="bg-gradient-to-r from-slate-900 via-emerald-950/35 to-slate-900 border border-emerald-500/35 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <button
            onClick={() => setActiveTab('prematch')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Sảnh Họp báo</span>
          </button>
          <button
            onClick={playCurrentWeek}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow-lg shadow-emerald-950/50 transition"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Bắt đầu Trận đấu 2D</span>
          </button>
        </div>
      )}

      {/* Top Bar: Formation & Tactical Style Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <label className="text-xs uppercase tracking-wider text-slate-400 font-semibold block mb-2">
            Sơ đồ Đội hình
          </label>
          <select
            value={FORMATIONS.some((f) => f.id === tactics.formationId) ? tactics.formationId : 'Custom'}
            onChange={(e) => {
              if (e.target.value !== 'Custom') setFormation(e.target.value);
            }}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-medium focus:outline-none focus:border-emerald-500"
          >
            {!FORMATIONS.some((f) => f.id === tactics.formationId) && (
              <option value="Custom">★ Custom (Tự kéo chỉnh vị trí)</option>
            )}
            {FORMATIONS.map((f) => (
              <option key={f.id} value={f.id}>
                [{f.category}] {f.name} {f.hasDM ? '★ (Có DM bảo vệ Zone 14)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <label className="text-xs uppercase tracking-wider text-slate-400 font-semibold block mb-2">
            Phong cách Chiến thuật
          </label>
          <select
            value={tactics.styleId}
            onChange={(e) => applyStylePreset(e.target.value as TacticalStyleId)}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-medium focus:outline-none focus:border-emerald-500"
          >
            {Object.entries(TACTICAL_PRESETS).map(([id, preset]) => (
              <option key={id} value={id}>
                {preset.name} — {preset.description}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Grid: Dual-State Pitch + Spatial Audit + 3-Phase Instructions + Editable XI */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Dual-State Pitch (5 cols) */}
        <div className="xl:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Sa bàn 2 Bản thể (5×5)</span>
            </div>
            <div className="inline-flex bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-xs">
              <button
                onClick={() => setPitchMode('oop')}
                className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  pitchMode === 'oop' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Không bóng (OOP)
              </button>
              <button
                onClick={() => setPitchMode('ip')}
                className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  pitchMode === 'ip' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Có bóng (IP)
              </button>
            </div>
          </div>

          {(selectedMoveSlotId || (pitchMode === 'ip' && hasCustomIp)) && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 mb-2">
              <span className="flex items-center gap-1">
                <Move className="w-3 h-3 text-emerald-400 shrink-0" />
                {selectedMoveSlotId
                  ? `${playersById[tactics.startingXI.find((x) => x.slotId === selectedMoveSlotId)?.playerId ?? '']?.name ?? ''}`
                  : ''}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {pitchMode === 'ip' && hasCustomIp && (
                  <button
                    onClick={resetCustomIpZones}
                    className="px-2 py-1 rounded-md bg-sky-500/15 border border-sky-500/35 text-sky-300 font-semibold cursor-pointer"
                  >
                    Reset IP
                  </button>
                )}
                {selectedMoveSlotId && (
                  <>
                    <button
                      onClick={() => {
                        const sl = tactics.startingXI.find((x) => x.slotId === selectedMoveSlotId);
                        if (sl && playersById[sl.playerId]) setInspectPlayer(playersById[sl.playerId]);
                      }}
                      className="px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-slate-200 font-semibold cursor-pointer"
                    >
                      Hồ sơ
                    </button>
                    <button
                      onClick={() => setSelectedMoveSlotId(null)}
                      className="px-2 py-1 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-300 font-semibold cursor-pointer"
                    >
                      Bỏ chọn
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="relative w-full aspect-[4/5] rounded-xl overflow-hidden border-2 border-emerald-900/70 bg-gradient-to-b from-emerald-950 via-emerald-900/80 to-emerald-950">
            <div className="absolute inset-x-0 top-1/2 border-t border-emerald-500/25 pointer-events-none" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-emerald-500/25 pointer-events-none" />
            <div className="absolute inset-x-[22%] top-0 h-[14%] border-b border-x border-emerald-500/25 pointer-events-none" />
            <div className="absolute inset-x-[22%] bottom-0 h-[14%] border-t border-x border-emerald-500/25 pointer-events-none" />

            {/* Interactive 5x4 Outfield Drop Grid (WORKS IN BOTH OOP AND IP MODES!) */}
            <div className="absolute inset-x-0 top-[2%] bottom-[19%] grid grid-cols-5 grid-rows-4 z-10">
              {([4, 3, 2, 1] as const).map((tier) =>
                ([0, 1, 2, 3, 4] as const).map((lane) => {
                  const activeTarget = Boolean(selectedMoveSlotId || draggingSlotId);
                  return (
                    <div
                      key={`${lane}-${tier}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const sid = draggingSlotId || e.dataTransfer.getData('text/plain');
                        if (sid) {
                          moveStarterSlotZone(sid, { lane, tier } as ZoneCoord, pitchMode);
                        }
                        setDraggingSlotId(null);
                        setSelectedMoveSlotId(null);
                      }}
                      onClick={() => {
                        if (selectedMoveSlotId) {
                          moveStarterSlotZone(selectedMoveSlotId, { lane, tier } as ZoneCoord, pitchMode);
                          setSelectedMoveSlotId(null);
                        }
                      }}
                      className={`border transition ${
                        activeTarget
                          ? 'bg-emerald-400/10 border-emerald-300/40 active:bg-emerald-400/35 hover:bg-emerald-400/25 hover:border-emerald-300/70 cursor-pointer'
                          : 'border-emerald-400/10'
                      }`}
                    />
                  );
                })
              )}
            </div>

            {(() => {
              // Group slots by rendered (lane, tier) so overlapping players fan out instead of hiding behind each other!
              const cellGroups = new Map<string, string[]>();
              for (const s of tactics.startingXI) {
                const c = pitchMode === 'ip' ? computeIpZone(s, playersById[s.playerId]) : s.oopZone;
                const k = `${c.lane}-${c.tier}`;
                const arr = cellGroups.get(k) ?? [];
                arr.push(s.slotId);
                cellGroups.set(k, arr);
              }

              return tactics.startingXI.map((slot) => {
                const p = playersById[slot.playerId];
                const coord = pitchMode === 'ip' ? computeIpZone(slot, p) : slot.oopZone;
                const grp = cellGroups.get(`${coord.lane}-${coord.tier}`) ?? [slot.slotId];
                const idxInCell = grp.indexOf(slot.slotId);
                const spreadX = grp.length > 1 ? (idxInCell - (grp.length - 1) / 2) * 9.5 : 0;
                const spreadY = grp.length > 1 ? (idxInCell % 2 === 0 ? -2.8 : 2.8) : 0;
                const leftPct = Math.max(6, Math.min(94, 10 + coord.lane * 20 + spreadX));
                const topPct = Math.max(7, Math.min(93, 90 - coord.tier * 19.5 + spreadY));
                const unavailable = (p?.suspendedMatches ?? 0) > 0 || (p?.injuredWeeks ?? 0) > 0;
                const isSelected = selectedMoveSlotId === slot.slotId;
                const canMove = slot.positionGroup !== 'GK';

                return (
                  <div
                    key={slot.slotId}
                    draggable={canMove}
                    onDragStart={(e) => {
                      if (!canMove) return;
                      setDraggingSlotId(slot.slotId);
                      e.dataTransfer.setData('text/plain', slot.slotId);
                    }}
                    onDragEnd={() => setDraggingSlotId(null)}
                    onDragOver={(e) => {
                      if (canMove) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      if (!canMove) return;
                      e.preventDefault();
                      e.stopPropagation();
                      const sid = draggingSlotId || e.dataTransfer.getData('text/plain');
                      if (sid && sid !== slot.slotId) {
                        const targetCoord = pitchMode === 'ip' ? computeIpZone(slot) : slot.oopZone;
                        moveStarterSlotZone(sid, targetCoord, pitchMode);
                      }
                      setDraggingSlotId(null);
                      setSelectedMoveSlotId(null);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canMove) {
                        if (selectedMoveSlotId && selectedMoveSlotId !== slot.slotId) {
                          const targetCoord = pitchMode === 'ip' ? computeIpZone(slot) : slot.oopZone;
                          moveStarterSlotZone(selectedMoveSlotId, targetCoord, pitchMode);
                          setSelectedMoveSlotId(null);
                        } else if (selectedMoveSlotId === slot.slotId) {
                          setSelectedMoveSlotId(null);
                        } else {
                          setSelectedMoveSlotId(slot.slotId);
                        }
                      } else if (p) {
                        setInspectPlayer(p);
                      }
                    }}
                    onDoubleClick={() => p && setInspectPlayer(p)}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 transition-all duration-300 ease-out flex flex-col items-center select-none ${
                      canMove ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    }`}
                    title={canMove ? 'Kéo thả hoặc bấm để di vị trí (nhấp đúp xem hồ sơ)' : 'Nhấp đúp xem hồ sơ'}
                  >
                    <div
                      className={`w-10 h-10 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs font-bold shadow-lg border-2 transition ${
                        isSelected
                          ? 'scale-125 ring-4 ring-amber-400/60 bg-amber-400 border-white text-slate-950'
                          : unavailable
                          ? 'bg-rose-600 border-rose-300 text-white'
                          : slot.positionGroup === 'GK'
                          ? 'bg-amber-500 border-amber-200 text-slate-950'
                          : pitchMode === 'ip'
                          ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                          : 'bg-sky-500 border-sky-200 text-slate-950'
                      }`}
                    >
                      {p?.ca ?? '—'}
                    </div>
                    <div className="mt-1 px-1.5 py-0.5 rounded bg-slate-950/90 border border-slate-700/80 text-[10px] leading-tight text-center whitespace-nowrap">
                      <div className="font-semibold text-slate-100 max-w-[82px] truncate">
                        {p?.name.split(' ').slice(-1)[0] ?? slot.label}
                      </div>
                      <div className="text-emerald-400 font-medium">
                        {slot.roleId} ({slot.duty[0].toUpperCase()})
                      </div>
                      {(() => {
                        const stam = Math.round(p?.stamina ?? 100);
                        return (
                          <div
                            className="mt-0.5 w-full h-1 rounded-full bg-slate-800 overflow-hidden"
                            title={`Thể lực: ${stam}%`}
                          >
                            <div
                              className={`h-full ${
                                stam >= 80 ? 'bg-emerald-400' : stam >= 60 ? 'bg-amber-400' : 'bg-rose-500'
                              }`}
                              style={{ width: `${stam}%` }}
                            />
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                );
              });
            })()}
          </div>

          {audit && (
            <div className="mt-4 bg-slate-950/80 border border-slate-800 rounded-lg p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between font-semibold text-slate-200">
                <span>Kiểm toán Không gian</span>
                <span className="text-emerald-400">Rest Defence: {audit.restDefenceCount} người</span>
              </div>
              {audit.warnings.length === 0 ? (
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Cấu trúc cân bằng tốt! Khối 3-2 / 2-3 và Zone 14 đều được bảo vệ.</span>
                </div>
              ) : (
                audit.warnings.map((w, idx) => (
                  <div key={idx} className="flex items-start gap-1.5 text-amber-400">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right: 3-Phase Team Instructions + Editable 11 Starters + 7 Subs */}
        <div className="xl:col-span-7 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">Chỉ đạo 3 Pha Bóng</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-2.5">
                <div className="font-semibold text-emerald-400">1. In Possession (Có bóng)</div>
                <div>
                  <span className="text-slate-400 block mb-1">Cự ly chuyền</span>
                  <select
                    value={ins.inPossession.passingDirectness}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          inPossession: {
                            ...ins.inPossession,
                            passingDirectness: e.target.value as 'shorter' | 'standard' | 'direct',
                          },
                        },
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="shorter">Ngắn (Tiki-Taka)</option>
                    <option value="standard">Cân bằng</option>
                    <option value="direct">Trực diện / Bóng dài</option>
                  </select>
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Nhịp độ (Tempo)</span>
                  <select
                    value={ins.inPossession.tempo}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          inPossession: {
                            ...ins.inPossession,
                            tempo: e.target.value as 'lower' | 'standard' | 'higher',
                          },
                        },
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="lower">Chậm (La Pausa)</option>
                    <option value="standard">Tiêu chuẩn</option>
                    <option value="higher">Nhanh (Tốc độ cao)</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ins.inPossession.playOutOfDefence}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          inPossession: { ...ins.inPossession, playOutOfDefence: e.target.checked },
                        },
                      })
                    }
                    className="accent-emerald-500"
                  />
                  <span>Play Out of Defence</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ins.inPossession.workBallIntoBox}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          inPossession: { ...ins.inPossession, workBallIntoBox: e.target.checked },
                        },
                      })
                    }
                    className="accent-emerald-500"
                  />
                  <span>Work Ball Into Box</span>
                </label>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-2.5">
                <div className="font-semibold text-amber-400">2. In Transition (Chuyển đổi)</div>
                <div>
                  <span className="text-slate-400 block mb-1">Tâm lý (Mentality)</span>
                  <select
                    value={ins.mentality}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          mentality: e.target.value as typeof ins.mentality,
                        },
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="very_defensive">Siêu phòng ngự (Bus)</option>
                    <option value="defensive">Phòng ngự</option>
                    <option value="balanced">Cân bằng</option>
                    <option value="positive">Chủ động (Positive)</option>
                    <option value="attacking">Tấn công tổng lực</option>
                  </select>
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Khi vừa mất bóng</span>
                  <select
                    value={ins.inTransition.whenLost}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          inTransition: {
                            ...ins.inTransition,
                            whenLost: e.target.value as 'counter_press' | 'regroup',
                          },
                        },
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="counter_press">Counter-Press (Gegenpress)</option>
                    <option value="regroup">Regroup (Lùi lập khối)</option>
                  </select>
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Khi vừa đoạt bóng</span>
                  <select
                    value={ins.inTransition.whenWon}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          inTransition: {
                            ...ins.inTransition,
                            whenWon: e.target.value as 'counter' | 'hold_shape',
                          },
                        },
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="counter">Counter (Phản công nhanh)</option>
                    <option value="hold_shape">Hold Shape (Giữ nhịp)</option>
                  </select>
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-2.5">
                <div className="font-semibold text-sky-400">3. Out of Possession (Phòng ngự)</div>
                <div>
                  <span className="text-slate-400 block mb-1">Tầng khối (Block)</span>
                  <select
                    value={ins.outOfPossession.lineOfEngagement}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          outOfPossession: {
                            ...ins.outOfPossession,
                            lineOfEngagement: e.target.value as 'low_block' | 'mid_block' | 'high_press',
                          },
                        },
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="high_press">High Press (Khối cao)</option>
                    <option value="mid_block">Mid Block (Khối trung bình)</option>
                    <option value="low_block">Low Block (Khối thấp)</option>
                  </select>
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Hướng bẫy (Pressing Trap)</span>
                  <select
                    value={ins.outOfPossession.trapDirection}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          outOfPossession: {
                            ...ins.outOfPossession,
                            trapDirection: e.target.value as 'none' | 'outside' | 'inside',
                          },
                        },
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="outside">Trap Outside (Ép ra biên)</option>
                    <option value="inside">Trap Inside (Ép trung lộ)</option>
                    <option value="none">Tự do</option>
                  </select>
                </div>
                <div>
                  <span className="text-slate-400 block mb-1">Vào bóng (Tackling)</span>
                  <select
                    value={ins.outOfPossession.tackling}
                    onChange={(e) =>
                      updateTactics({
                        ...tactics,
                        instructions: {
                          ...ins,
                          outOfPossession: {
                            ...ins.outOfPossession,
                            tackling: e.target.value as 'stay_on_feet' | 'standard' | 'get_stuck_in',
                          },
                        },
                      })
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1"
                  >
                    <option value="stay_on_feet">Stay On Feet (An toàn)</option>
                    <option value="standard">Tiêu chuẩn</option>
                    <option value="get_stuck_in">Get Stuck In (Rát, dễ thẻ)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* EDITABLE STARTING XI */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Đội hình xuất phát — Chọn cầu thủ, Role & Duty</h3>
              <button
                onClick={autoPickUserLineup}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 text-emerald-400 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Tự chọn XI mạnh nhất
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800 text-left">
                    <th className="py-2 pr-2">Vị trí</th>
                    <th className="py-2 pr-2">Cầu thủ</th>
                    <th className="py-2 pr-2">Playstyle</th>
                    <th className="py-2 pr-2">Phong độ</th>
                    <th className="py-2 pr-2">Thể lực</th>
                    <th className="py-2 pr-2">Fit</th>
                    <th className="py-2 pr-2">Role</th>
                    <th className="py-2">Duty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {tactics.startingXI.map((slot) => {
                    const p = playersById[slot.playerId];
                    const form = p ? getPlayerForm(p) : null;
                    const stam = Math.round(p?.stamina ?? 100);
                    const fitPct = p ? Math.round(getPositionFit(p, slot.positionGroup, slot.label) * 100) : 0;
                    const matchingRoles = Object.values(ROLES).filter(
                      (r) => r.group === slot.positionGroup
                    );
                    const currentRoleDef = ROLES[slot.roleId];
                    return (
                      <tr key={slot.slotId} className="hover:bg-slate-800/40">
                        <td className="py-1.5 pr-2 font-semibold text-emerald-400">{slot.label}</td>
                        <td className="py-1.5 pr-2">
                          <select
                            value={slot.playerId}
                            onChange={(e) => swapStarterPlayer(slot.slotId, e.target.value)}
                            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs max-w-[215px]"
                          >
                            {clubSquad.map((cand) => {
                              const cFit = Math.round(getPositionFit(cand, slot.positionGroup, slot.label) * 100);
                              const cStam = Math.round(cand.stamina ?? 100);
                              const isBanned = (cand.suspendedMatches ?? 0) > 0;
                              const isInjured = (cand.injuredWeeks ?? 0) > 0;
                              const isOut = isBanned || isInjured;
                              const tag =
                                cand.id === slot.playerId
                                  ? ''
                                  : starterIds.has(cand.id)
                                  ? ' [Đá chính]'
                                  : tactics.substitutes.includes(cand.id)
                                  ? ' [Dự bị]'
                                  : '';
                              const ban = isBanned ? ` 🟥 Treo giò (${cand.suspendedMatches}t)` : '';
                              const inj = isInjured ? ` 🏥 Chấn thương (${cand.injuredWeeks}t)` : '';
                              return (
                                <option key={cand.id} value={cand.id} disabled={isOut && cand.id !== slot.playerId}>
                                  {cand.name} ({cand.position}, CA {cand.ca}, TL {cStam}%, Fit {cFit}%){tag}{ban}{inj}
                                </option>
                              );
                            })}
                          </select>
                        </td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">
                          <span className="text-[10px] text-sky-300/90 font-medium truncate max-w-[140px] block" title={p?.playstyle?.name ?? 'Cân bằng'}>
                            {p?.playstyle?.name?.replace(/\s*\([^)]*\)/g, '') ?? 'Cân bằng'}
                          </span>
                        </td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">
                          {form && (
                            <span
                              title={`Phong độ ${form.label} (TB ${form.avgRating} • ${form.multiplier >= 1 ? '+' : ''}${Math.round((form.multiplier - 1) * 100)}% hiệu suất)`}
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-bold ${form.badgeClass}`}
                            >
                              <span>{form.arrow}</span>
                              <span>{form.label}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 pr-2 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <div className="w-11 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full ${
                                  stam >= 80 ? 'bg-emerald-500' : stam >= 60 ? 'bg-amber-400' : 'bg-rose-500'
                                }`}
                                style={{ width: `${stam}%` }}
                              />
                            </div>
                            <span
                              className={`text-[10px] font-bold ${
                                stam >= 80 ? 'text-emerald-400' : stam >= 60 ? 'text-amber-300' : 'text-rose-400'
                              }`}
                            >
                              {stam}%
                            </span>
                          </div>
                        </td>
                        <td className="py-1.5 pr-2">
                          <span
                            className={`font-bold ${
                              fitPct >= 90 ? 'text-emerald-400' : fitPct >= 80 ? 'text-amber-400' : 'text-rose-400'
                            }`}
                          >
                            {fitPct}%
                          </span>
                        </td>
                        <td className="py-1.5 pr-2">
                          <select
                            value={slot.roleId}
                            onChange={(e) => updateSlotRole(slot.slotId, e.target.value)}
                            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs"
                          >
                            {matchingRoles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.id} — {r.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1.5">
                          <select
                            value={slot.duty}
                            onChange={(e) => updateSlotDuty(slot.slotId, e.target.value as Duty)}
                            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs capitalize"
                          >
                            {(currentRoleDef?.allowedDuties ?? ['support']).map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* EDITABLE 7-MAN BENCH (Also supports direct click-to-swap into selected starter!) */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold">
                Ghế dự bị đăng ký thi đấu ({tactics.substitutes.length} / 7)
              </h3>
              <span className="text-[11px] text-slate-400">
                {selectedMoveSlotId
                  ? 'Bấm cầu thủ bất kỳ dưới đây để đưa thẳng lên đá chính vào vị trí đang chọn!'
                  : 'Bấm cầu thủ để thêm/bỏ khỏi ghế dự bị (hoặc chọn 1 cầu thủ trên sân trước để thay người)'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {nonStarters.map((p) => {
                const isSub = tactics.substitutes.includes(p.id);
                const stam = Math.round(p.stamina ?? 100);
                const isInjured = (p.injuredWeeks ?? 0) > 0;
                const isBanned = (p.suspendedMatches ?? 0) > 0;
                const isOut = isInjured || isBanned;
                return (
                  <button
                    key={p.id}
                    disabled={isOut}
                    onClick={() => {
                      if (isOut) return;
                      if (selectedMoveSlotId) {
                        swapStarterPlayer(selectedMoveSlotId, p.id);
                        setSelectedMoveSlotId(null);
                      } else {
                        toggleSubPlayer(p.id);
                      }
                    }}
                    title={
                      isInjured
                        ? `Đang chấn thương (nghỉ ${p.injuredWeeks} tuần) — không thể ra sân`
                        : isBanned
                        ? `Đang bị treo giò (${p.suspendedMatches} trận) — không thể ra sân`
                        : undefined
                    }
                    className={`px-2.5 py-1 rounded-lg border transition inline-flex items-center gap-1.5 ${
                      isOut
                        ? 'bg-rose-950/40 border-rose-500/35 text-rose-300/70 opacity-65 cursor-not-allowed'
                        : selectedMoveSlotId
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-100 hover:bg-emerald-600/30 hover:border-emerald-400 cursor-pointer'
                        : isSub
                        ? 'bg-sky-600/25 border-sky-500 text-sky-200 font-semibold cursor-pointer'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600 cursor-pointer'
                    }`}
                  >
                    <span className="text-emerald-400">{p.position}</span>
                    <span>
                      {p.name} ({p.ca})
                    </span>
                    {isInjured ? (
                      <span className="text-[10px] font-bold text-rose-400">🏥 {p.injuredWeeks}t</span>
                    ) : isBanned ? (
                      <span className="text-[10px] font-bold text-rose-400">🟥 {p.suspendedMatches}t</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 ml-0.5">
                        <span className="w-7 h-1.5 rounded-full bg-slate-800 overflow-hidden inline-block">
                          <span
                            className={`block h-full ${
                              stam >= 80 ? 'bg-emerald-500' : stam >= 60 ? 'bg-amber-400' : 'bg-rose-500'
                            }`}
                            style={{ width: `${stam}%` }}
                          />
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            stam >= 80 ? 'text-emerald-400' : stam >= 60 ? 'text-amber-300' : 'text-rose-400'
                          }`}
                        >
                          {stam}%
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {inspectPlayer && (
        <PlayerProfileModal player={inspectPlayer} onClose={() => setInspectPlayer(null)} />
      )}
    </div>
  );
}
