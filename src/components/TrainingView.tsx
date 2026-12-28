import { useMemo, useState } from 'react';
import { Compass, Dumbbell, Flame, GraduationCap, Sparkles, TrendingUp } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import {
  getDefaultTrackForPlayer,
  LEARNABLE_TRAITS,
  SKILL_TRACKS,
  TRAINABLE_POSITIONS,
} from '../engine/developmentEngine';
import { YouthAcademyPanel } from './YouthAcademyPanel';
import type { SkillTrackId, TrainingFocus } from '../types/game';

export function TrainingView() {
  const {
    userClubId,
    playersById,
    tacticalFamiliarity,
    setPieceFamiliarity,
    trainingFocus,
    individualTraining,
    skillTrainingPlans,
    positionTrainingPlans,
    youthAcademy,
    setTrainingFocus,
    assignIndividualTraitTraining,
    assignSkillTraining,
    assignPositionTraining,
  } = useGameStore();

  const [sectionTab, setSectionTab] = useState<'first_team' | 'academy'>('first_team');

  const [selectedTraitPlayerId, setSelectedTraitPlayerId] = useState('');
  const [selectedTrait, setSelectedTrait] = useState(LEARNABLE_TRAITS[0].id);

  const [selectedSkillPlayerId, setSelectedSkillPlayerId] = useState('');
  const [selectedSkillTrack, setSelectedSkillTrack] = useState<SkillTrackId>('finishing_attack');

  const [selectedPosPlayerId, setSelectedPosPlayerId] = useState('');
  const [selectedTargetPos, setSelectedTargetPos] = useState('CM');

  const squad = useMemo(() => {
    if (!userClubId) return [];
    return Object.values(playersById)
      .filter((p) => p.clubId === userClubId)
      .sort((a, b) => (b.pa - b.ca) - (a.pa - a.ca) || b.ca - a.ca);
  }, [userClubId, playersById]);

  const famBars = [
    { label: 'Vị trí / Role / Duty', val: tacticalFamiliarity.positionRoleDuty },
    { label: 'Tâm lý (Mentality)', val: tacticalFamiliarity.mentality },
    { label: 'Lối chuyền (Passing Style)', val: tacticalFamiliarity.passingStyle },
    { label: 'Tự do sáng tạo (Creative Freedom)', val: tacticalFamiliarity.creativeFreedom },
    { label: 'Pressing (Closing Down)', val: tacticalFamiliarity.closingDown },
    { label: 'Kèm người (Marking)', val: tacticalFamiliarity.marking },
    { label: 'Độ rộng (Width)', val: tacticalFamiliarity.width },
    { label: 'Nhịp độ (Tempo)', val: tacticalFamiliarity.tempo },
  ];

  const avgFam = Math.round(famBars.reduce((s, b) => s + b.val, 0) / famBars.length);
  const famStatus =
    avgFam >= 85
      ? { text: 'Fluid (Nhuần nhuyễn +4% hiệu suất)', color: 'text-emerald-400' }
      : avgFam >= 50
      ? { text: 'Accomplished (Ổn định)', color: 'text-sky-400' }
      : { text: 'Awkward (Chưa khớp bài -7%)', color: 'text-amber-400' };

  const focuses: { id: TrainingFocus; title: string; desc: string }[] = [
    { id: 'match_tactics', title: 'Match Tactics & Teamwork', desc: 'Đẩy nhanh toàn bộ 8 thanh Tactical Familiarity (+5/tuần).' },
    { id: 'attacking', title: 'Tấn công & Chuyền bóng', desc: 'Ưu tiên Passing Style, phối hợp 1/3 cuối sân & dứt điểm.' },
    { id: 'defending', title: 'Phòng ngự Khối (Blocks)', desc: 'Ưu tiên Marking, giữ cự ly Compactness & Zone 14.' },
    { id: 'physical_press', title: 'Thể lực & Gegenpress', desc: 'Đẩy nhanh Closing Down, sức bền pressing cường độ cao.' },
    { id: 'set_pieces', title: 'Tình huống Cố định', desc: 'Tăng mạnh Set Piece Familiarity (+7/tuần) cho phạt góc & đá phạt.' },
    { id: 'recovery', title: 'Hồi phục Thể lực', desc: 'Giảm tải, hồi thêm +12% thể lực cho toàn bộ cầu thủ cuối tuần.' },
  ];

  const trackList = Object.values(SKILL_TRACKS);
  const activeTrackDef = SKILL_TRACKS[selectedSkillTrack];

  return (
    <div className="space-y-5">
      {/* Top Mode Switcher: First-Team Training vs Youth Academy */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setSectionTab('first_team')}
          className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-2 cursor-pointer transition ${
            sectionTab === 'first_team'
              ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-950/40'
              : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
          }`}
        >
          <Dumbbell className="w-4 h-4" />
          Tập luyện Đội một &amp; Vị trí Mới
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('academy')}
          className={`px-4 py-2 rounded-xl font-bold inline-flex items-center gap-2 cursor-pointer transition ${
            sectionTab === 'academy'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/40'
              : 'bg-indigo-500/15 border border-indigo-500/40 text-indigo-300 hover:bg-indigo-500/25'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          Học viện Đào tạo Trẻ (U15–U18)
          <span className="px-1.5 py-0.5 rounded-full bg-slate-950/60 text-[10px]">
            {youthAcademy.length}/14
          </span>
        </button>
      </div>

      {sectionTab === 'academy' ? (
        <YouthAcademyPanel />
      ) : (
        <>
      {/* NEW: Developable Skills & Weekly Attribute Growth */}
      <div className="bg-slate-900 border border-emerald-500/35 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2 text-emerald-400">
              <TrendingUp className="w-5 h-5" />
              Phát triển Kỹ năng &amp; Chỉ số Cầu thủ (Skill Development)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Chọn giáo án kỹ năng chuyên sâu cho từng cầu thủ (đặc biệt là cầu thủ trẻ còn tiềm năng PA). Mỗi khi đầy 100% XP sẽ tăng thẳng +1 chỉ số thực &amp; CA ngay trong mùa!
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
            Đang rèn: {skillTrainingPlans.length} cầu thủ
          </span>
        </div>

        {/* 6 Developable Skill Track Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {trackList.map((tr) => {
            const active = selectedSkillTrack === tr.id;
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => setSelectedSkillTrack(tr.id)}
                className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                  active
                    ? 'bg-emerald-500/15 border-emerald-500 text-slate-100'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="font-bold text-sm flex items-center justify-between">
                  <span>{tr.title}</span>
                  {active && <Sparkles className="w-3.5 h-3.5 text-emerald-400" />}
                </div>
                <p className="text-slate-400 text-[11px] mt-1 leading-relaxed">{tr.desc}</p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {tr.targets.map((t) => (
                    <span
                      key={t.key}
                      className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 text-[10px] font-semibold"
                    >
                      +{t.label}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Assign Skill Plan Bar */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs pt-2 border-t border-slate-800">
          <select
            value={selectedSkillPlayerId}
            onChange={(e) => {
              const pid = e.target.value;
              setSelectedSkillPlayerId(pid);
              const pl = playersById[pid];
              if (pl) setSelectedSkillTrack(getDefaultTrackForPlayer(pl));
            }}
            className="flex-1 min-w-[240px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-2"
          >
            <option value="">-- Chọn cầu thủ cần phát triển kỹ năng --</option>
            {squad.map((p) => {
              const room = Math.max(0, p.pa - p.ca);
              return (
                <option key={p.id} value={p.id}>
                  [{p.position}] {p.name} ({p.age}t • CA {p.ca}/PA {p.pa}
                  {room > 0 ? ` • Tiềm năng +${room}` : ''})
                </option>
              );
            })}
          </select>
          <span className="text-slate-400">
            Giáo án đang chọn: <strong className="text-emerald-300">{activeTrackDef.title}</strong>
          </span>
          <button
            disabled={!selectedSkillPlayerId}
            onClick={() => {
              assignSkillTraining(selectedSkillPlayerId, selectedSkillTrack);
              setSelectedSkillPlayerId('');
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-40 cursor-pointer"
          >
            Gán giáo án kỹ năng
          </button>
        </div>

        {/* Active Skill Development Progress List */}
        {skillTrainingPlans.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1 text-xs">
            {skillTrainingPlans.map((plan) => {
              const p = playersById[plan.playerId];
              if (!p) return null;
              const tr = SKILL_TRACKS[plan.trackId];
              const isLoaned = p.loanInfo?.parentClubId === userClubId;
              return (
                <div
                  key={plan.playerId}
                  className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-100 flex items-center gap-1.5">
                        <span>{p.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400">
                          {p.position}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {p.age} tuổi • CA <strong className="text-slate-100">{p.ca}</strong> / PA {p.pa}
                        {(p.recentGrowth?.ca ?? 0) > 0 && (
                          <span className="ml-1.5 text-emerald-400 font-bold">
                            (+{p.recentGrowth?.ca} mùa này)
                          </span>
                        )}
                      </div>
                    </div>
                    {!isLoaned && (
                      <button
                        onClick={() => assignSkillTraining(plan.playerId, null)}
                        className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                      >
                        Dừng
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-sky-300 font-semibold">{tr.title}</span>
                    {isLoaned && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                        Cho mượn • 1.6x XP
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                      <span>Tiến độ lên cấp kỹ năng (+1 chỉ số)</span>
                      <span className="font-bold text-emerald-400">{plan.xp}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all duration-300"
                        style={{ width: `${Math.min(100, plan.xp)}%` }}
                      />
                    </div>
                  </div>

                  {plan.levelsGained > 0 && (
                    <div className="text-[10px] text-emerald-300">
                      Đã thăng cấp {plan.levelsGained} lần
                      {plan.lastLeveledAttr ? ` (Mới nhất: +1 ${plan.lastLeveledAttr})` : ''}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* NEW: Position Training (Multi-Position Versatility) */}
      <div className="bg-slate-900 border border-sky-500/35 rounded-xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2 text-sky-400">
              <Compass className="w-5 h-5" />
              Huấn luyện Vị trí Mới (Đa năng hóa cầu thủ — Position Training)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Rèn cho cầu thủ có thể đá thêm vị trí mới (VD: CM học thêm CDM/CAM, LW học thêm RW/ST, CB học thêm LB/RB). Khi hoàn thành, vị trí mới sẽ được thêm vĩnh viễn vào hồ sơ cầu thủ và không bị phạt OVR khi xếp đá trái sở trường!
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-semibold">
            Đang tập vị trí: {positionTrainingPlans.length} cầu thủ
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={selectedPosPlayerId}
            onChange={(e) => setSelectedPosPlayerId(e.target.value)}
            className="flex-1 min-w-[230px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-2"
          >
            <option value="">-- Chọn cầu thủ cần học vị trí mới (trừ GK) --</option>
            {squad
              .filter((p) => p.positionGroup !== 'GK')
              .map((p) => {
                const sec = p.secondaryPositions?.length ? ` + ${p.secondaryPositions.join(', ')}` : '';
                return (
                  <option key={p.id} value={p.id}>
                    [{p.position}{sec}] {p.name} ({p.age}t • CA {p.ca})
                  </option>
                );
              })}
          </select>

          <select
            value={selectedTargetPos}
            onChange={(e) => setSelectedTargetPos(e.target.value)}
            className="min-w-[210px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-2"
          >
            {TRAINABLE_POSITIONS.map((tp) => {
              const selP = selectedPosPlayerId ? playersById[selectedPosPlayerId] : null;
              const alreadyKnown = selP
                ? [selP.position, ...(selP.secondaryPositions ?? [])]
                    .map((x) => x.toUpperCase())
                    .includes(tp.pos)
                : false;
              return (
                <option key={tp.pos} value={tp.pos} disabled={alreadyKnown}>
                  {tp.label} {alreadyKnown ? '(Đã thông thạo)' : ''}
                </option>
              );
            })}
          </select>

          <button
            disabled={
              !selectedPosPlayerId ||
              (() => {
                const selP = playersById[selectedPosPlayerId];
                if (!selP) return true;
                return [selP.position, ...(selP.secondaryPositions ?? [])]
                  .map((x) => x.toUpperCase())
                  .includes(selectedTargetPos.toUpperCase());
              })()
            }
            onClick={() => {
              assignPositionTraining(selectedPosPlayerId, selectedTargetPos);
              setSelectedPosPlayerId('');
            }}
            className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold disabled:opacity-40 cursor-pointer"
          >
            Bắt đầu tập vị trí mới
          </button>
        </div>

        {positionTrainingPlans.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1 text-xs">
            {positionTrainingPlans.map((plan) => {
              const p = playersById[plan.playerId];
              if (!p) return null;
              const pct = Math.min(100, Math.round((plan.weeksCompleted / plan.weeksRequired) * 100));
              return (
                <div
                  key={plan.playerId}
                  className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-100 flex items-center gap-1.5">
                        <span>{p.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {p.position}
                        </span>
                        <span className="text-slate-500">→</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">
                          +{plan.targetPosition}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Vị trí hiện có:{' '}
                        <span className="text-slate-200 font-medium">
                          {[p.position, ...(p.secondaryPositions ?? [])].join(', ')}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => assignPositionTraining(plan.playerId, null)}
                      className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                      <span>Tiến độ làm quen vị trí {plan.targetPosition}</span>
                      <span className="font-bold text-sky-400">
                        {plan.weeksCompleted}/{plan.weeksRequired} tuần
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Top 2 Columns: 8-Bar Tactical Familiarity + Weekly Focus */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Flame className="w-4 h-4 text-emerald-400" />
              8 Thanh Thông thạo Chiến thuật (Tactical Familiarity)
            </h2>
            <span className={`text-xs font-bold ${famStatus.color}`}>
              {avgFam}% — {famStatus.text}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            {famBars.map((b) => (
              <div key={b.label}>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300">{b.label}</span>
                  <span className="font-bold text-slate-100">{b.val}%</span>
                </div>
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      b.val >= 85 ? 'bg-emerald-500' : b.val >= 50 ? 'bg-sky-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${b.val}%` }}
                  />
                </div>
              </div>
            ))}
            <div className="pt-2 border-t border-slate-800">
              <div className="flex justify-between mb-1">
                <span className="text-amber-400 font-semibold">Độ thuộc bài Cố định (Set Pieces)</span>
                <span className="font-bold text-amber-300">{setPieceFamiliarity}%</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${setPieceFamiliarity}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* Weekly Training Focus */}
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-sky-400" />
            Trọng tâm Tập luyện Tuần này
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {focuses.map((f) => {
              const active = trainingFocus === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setTrainingFocus(f.id)}
                  className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-500 text-slate-100'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="font-bold text-sm">{f.title}</div>
                  <p className="text-slate-400 mt-1 leading-relaxed">{f.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Individual Trait Training */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-amber-400">
          <GraduationCap className="w-4 h-4" />
          <span>Huấn luyện Đặc điểm Thi đấu (Player Traits — 4 tuần)</span>
        </div>

        <div className="flex flex-wrap gap-2.5 text-xs">
          <select
            value={selectedTraitPlayerId}
            onChange={(e) => setSelectedTraitPlayerId(e.target.value)}
            className="flex-1 min-w-[200px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-2"
          >
            <option value="">-- Chọn cầu thủ cần rèn Trait --</option>
            {squad.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.position}, Thái độ tập: {p.hiddenAttributes?.trainingAttitude ?? 12}/20)
              </option>
            ))}
          </select>
          <select
            value={selectedTrait}
            onChange={(e) => setSelectedTrait(e.target.value)}
            className="flex-1 min-w-[260px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-2"
          >
            <optgroup label="Phòng ngự & Tranh chấp">
              {LEARNABLE_TRAITS.filter((t) => t.category === 'defense').map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Tấn công & Kiến thiết">
              {LEARNABLE_TRAITS.filter((t) => t.category === 'attack').map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Thủ môn">
              {LEARNABLE_TRAITS.filter((t) => t.category === 'gk').map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          </select>
          <button
            disabled={!selectedTraitPlayerId}
            onClick={() => {
              assignIndividualTraitTraining(selectedTraitPlayerId, selectedTrait);
              setSelectedTraitPlayerId('');
            }}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-40 cursor-pointer"
          >
            Bắt đầu rèn (4 tuần)
          </button>
        </div>

        {individualTraining.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 text-xs">
            {individualTraining.map((plan) => {
              const p = playersById[plan.playerId];
              return (
                <div
                  key={plan.playerId}
                  className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-slate-100">{p?.name}</div>
                    <div className="text-emerald-400">
                      Đang học:{' '}
                      {LEARNABLE_TRAITS.find((t) => t.id === plan.targetTrait)?.label ?? plan.targetTrait}
                    </div>
                    <div className="text-slate-400">
                      Tiến độ: {plan.weeksCompleted} / {plan.weeksRequired} tuần
                    </div>
                  </div>
                  <button
                    onClick={() => assignIndividualTraitTraining(plan.playerId, '')}
                    className="text-rose-400 hover:underline cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
