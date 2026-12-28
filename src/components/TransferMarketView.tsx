import { useMemo, useState } from 'react';
import { ArrowRightLeft, Binoculars, Globe, Handshake, RefreshCw, Search, SlidersHorizontal, Sparkles, Star, Wallet } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import {
  computeAskingPrice,
  evaluateClubOffer,
  evaluatePlayerContract,
  getLoanAvailability,
  getTransferWindowState,
} from '../engine/transferEngine';
import type { Player } from '../types/game';
import { PlayerProfileModal } from './PlayerProfileModal';
import { ClubBadge, PlayerAvatar } from './MediaBadges';

function formatMoney(eur: number): string {
  if (eur >= 1_000_000) return `€${(eur / 1_000_000).toFixed(1)}M`;
  return `€${Math.round(eur / 1000)}K`;
}

export function TransferMarketView() {
  const {
    userClubId,
    clubsById,
    playersById,
    currentWeek,
    seasonYear,
    ffpTransferBanActive,
    transferHistory,
    incomingBids,
    staff,
    scoutedPlayerIds,
    scoutsUsedThisWeek,
    scoutPlayer,
    completeUserPurchase,
    sellUserPlayer,
    loanInPlayer,
    respondToIncomingBid,
    adjustBudgetSlider,
  } = useGameStore();

  const [subTab, setSubTab] = useState<'market' | 'youth_scout' | 'bids' | 'sell' | 'history'>('market');
  const [actionToast, setActionToast] = useState<{ ok: boolean; message: string } | null>(null);
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');
  const [maxAge, setMaxAge] = useState(35);
  const [minCa, setMinCa] = useState(72);
  const [sortBy, setSortBy] = useState<'ca_desc' | 'value_desc' | 'value_asc' | 'pa_desc' | 'age_asc'>('ca_desc');
  const [onlyLoanable, setOnlyLoanable] = useState(false);

  // Youth Scout Mode (16-23yo) state
  const [youthRegion, setYouthRegion] = useState<'all' | 'europe' | 'south_america' | 'africa' | 'asia_other'>('all');
  const [youthPos, setYouthPos] = useState('ALL');
  const [youthMaxAge, setYouthMaxAge] = useState(21);
  const [youthSearch, setYouthSearch] = useState('');
  const [youthBatchSeed, setYouthBatchSeed] = useState(1);
  const [youthOnlyExternal, setYouthOnlyExternal] = useState(false);

  // 2-Step Negotiation Modal State
  const [inspectPlayer, setInspectPlayer] = useState<Player | null>(null);
  const [targetPlayer, setTargetPlayer] = useState<Player | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [offerFee, setOfferFee] = useState(0);
  const [sellOnPct, setSellOnPct] = useState(0);
  const [patience, setPatience] = useState(100);
  const [negMsg, setNegMsg] = useState<string | null>(null);
  const [agreedFee, setAgreedFee] = useState(0);
  const [offeredWage, setOfferedWage] = useState(50_000);
  const [squadRole, setSquadRole] = useState<'star' | 'important' | 'regular' | 'squad'>('important');
  const [contractYears, setContractYears] = useState(4);

  const userClub = userClubId ? clubsById[userClubId] : null;
  const windowState = getTransferWindowState(currentWeek);
  const scoutStars = staff.find((s) => s.role === 'scout')?.stars ?? 3;
  const scoutQuota = scoutStars * 2 + 1;
  const scoutSet = useMemo(() => new Set(scoutedPlayerIds), [scoutedPlayerIds]);

  const isPlayerRevealed = (p: Player) =>
    p.clubId === userClubId || p.ca >= 85 || scoutSet.has(p.id);

  const squadByClub = useMemo(() => {
    const map: Record<string, Player[]> = {};
    for (const p of Object.values(playersById)) {
      if (p.clubId) {
        if (!map[p.clubId]) map[p.clubId] = [];
        map[p.clubId].push(p);
      }
    }
    return map;
  }, [playersById]);

  const marketPlayers = useMemo(() => {
    if (!userClubId) return [];
    const q = query.trim().toLowerCase();
    return Object.values(playersById)
      .filter((p) => p.clubId !== userClubId)
      .filter((p) => (posFilter === 'ALL' ? true : p.positionGroup === posFilter))
      .filter((p) => p.age <= maxAge && p.ca >= minCa)
      .filter((p) =>
        onlyLoanable
          ? Boolean(p.clubId) &&
            getLoanAvailability(p, clubsById[p.clubId!], squadByClub[p.clubId!] ?? []).available
          : true
      )
      .filter((p) =>
        q === '' ? true : p.name.toLowerCase().includes(q) || p.clubName.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (sortBy === 'value_desc') return b.marketValueEur - a.marketValueEur || b.ca - a.ca;
        if (sortBy === 'value_asc') return a.marketValueEur - b.marketValueEur || b.ca - a.ca;
        if (sortBy === 'pa_desc') return b.pa - a.pa || b.ca - a.ca;
        if (sortBy === 'age_asc') return a.age - b.age || b.ca - a.ca;
        return b.ca - a.ca || b.marketValueEur - a.marketValueEur;
      })
      .slice(0, 60);
  }, [playersById, clubsById, squadByClub, userClubId, query, posFilter, maxAge, minCa, sortBy, onlyLoanable]);

  const userSquad = useMemo(() => {
    if (!userClubId) return [];
    return Object.values(playersById)
      .filter((p) => p.clubId === userClubId)
      .sort((a, b) => b.marketValueEur - a.marketValueEur);
  }, [playersById, userClubId]);

  const youthRegionMatches = (nation: string, region: typeof youthRegion) => {
    if (region === 'all') return true;
    const n = (nation || '').toLowerCase();
    const sa = ['brazil', 'argentina', 'uruguay', 'colombia', 'ecuador', 'chile', 'paraguay', 'peru', 'venezuela', 'bolivia'];
    const af = ['nigeria', 'morocco', 'senegal', 'ivory coast', 'côte', 'ghana', 'cameroon', 'egypt', 'algeria', 'mali', 'tunisia', 'south africa', 'guinea', 'burkina', 'congo', 'gambia', 'angola', 'zambia', 'kenya'];
    const eu = ['england', 'france', 'spain', 'germany', 'italy', 'portugal', 'netherlands', 'belgium', 'croatia', 'serbia', 'poland', 'denmark', 'sweden', 'norway', 'switzerland', 'austria', 'czech', 'turkey', 'ukraine', 'scotland', 'wales', 'ireland', 'greece', 'romania', 'hungary', 'slovakia', 'slovenia', 'finland', 'iceland', 'georgia', 'albania', 'bosnia', 'bulgaria', 'russia', 'united kingdom'];
    if (region === 'south_america') return sa.some((k) => n.includes(k));
    if (region === 'africa') return af.some((k) => n.includes(k));
    if (region === 'europe') return eu.some((k) => n.includes(k));
    return !sa.some((k) => n.includes(k)) && !af.some((k) => n.includes(k)) && !eu.some((k) => n.includes(k));
  };

  const youthPoolStats = useMemo(() => {
    const allU23 = Object.values(playersById).filter((p) => p.age >= 16 && p.age <= 23 && p.clubId !== userClubId);
    const externalU23 = allU23.filter((p) => p.leagueId === 'youth_pool');
    return { total: allU23.length, external: externalU23.length };
  }, [playersById, userClubId]);

  const scoutedYouthBatch = useMemo(() => {
    if (!userClubId) return [];
    const q = youthSearch.trim().toLowerCase();
    const candidates = Object.values(playersById)
      .filter((p) => p.clubId !== userClubId && p.age >= 16 && p.age <= youthMaxAge)
      .filter((p) => (youthOnlyExternal ? p.leagueId === 'youth_pool' : true))
      .filter((p) => (youthPos === 'ALL' ? true : p.positionGroup === youthPos))
      .filter((p) => youthRegionMatches(p.nation, youthRegion))
      .filter((p) =>
        q === ''
          ? true
          : p.name.toLowerCase().includes(q) ||
            p.nation.toLowerCase().includes(q) ||
            p.clubName.toLowerCase().includes(q)
      );

    // Deterministic seeded shuffle weighted by PA + Chief Scout stars so every Scout Mission discovers fresh gems!
    const scored = candidates.map((p) => {
      let h = 2166136261 ^ youthBatchSeed * 374761393;
      for (let i = 0; i < p.id.length; i++) {
        h ^= p.id.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      const rand = ((h >>> 0) % 1000) / 1000;
      const scoutSkillWeight = 0.35 + scoutStars * 0.1;
      const gemScore = (p.pa - 72) * scoutSkillWeight + (p.leagueId === 'youth_pool' ? 2.5 : 0) + rand * 14;
      return { p, gemScore };
    });

    return scored
      .sort((a, b) => (q ? b.p.pa - a.p.pa : b.gemScore - a.gemScore))
      .slice(0, 24)
      .map((x) => x.p);
  }, [playersById, userClubId, youthMaxAge, youthOnlyExternal, youthPos, youthRegion, youthSearch, youthBatchSeed, scoutStars]);

  if (!userClub || !userClubId) return null;

  const openNegotiation = (p: Player) => {
    const seller = p.clubId ? clubsById[p.clubId] : undefined;
    setTargetPlayer(p);
    setSellOnPct(0);
    setPatience(100);
    setOfferedWage(Math.round((p.weeklyWageEur * 1.15) / 500) * 500);
    setSquadRole(p.ca >= userClub.avgOvrTop11 ? 'star' : 'important');
    setContractYears(4);

    if (!seller) {
      // Free Agent: skip Step 1 Club Negotiation and jump straight to Step 2 Contract (€0 fee)!
      setStep(2);
      setAgreedFee(0);
      setOfferFee(0);
      setNegMsg(`${p.name} đang là cầu thủ Tự do (Free Agent) — bạn có thể ký hợp đồng miễn phí (€0)!`);
      return;
    }

    const asking = computeAskingPrice(p, seller, userClub, windowState, seasonYear);
    setStep(1);
    setOfferFee(Math.round((asking * 0.9) / 100_000) * 100_000);
    setNegMsg(null);
  };

  const submitClubOffer = (forceReleaseClause = false) => {
    if (!targetPlayer) return;
    const seller = targetPlayer.clubId ? clubsById[targetPlayer.clubId] : undefined;
    if (!seller) return;
    const feeToUse = forceReleaseClause ? targetPlayer.releaseClauseEur : offerFee;

    if (feeToUse > userClub.transferBudgetEur) {
      setNegMsg('Không đủ ngân sách chuyển nhượng! Hãy kéo thanh Budget Slider hoặc bán cầu thủ.');
      return;
    }

    const res = evaluateClubOffer(
      targetPlayer,
      seller,
      userClub,
      feeToUse,
      sellOnPct,
      patience,
      windowState,
      seasonYear
    );
    setPatience(res.patienceLeft);
    setNegMsg(res.message);

    if (res.status === 'accepted') {
      setAgreedFee(feeToUse);
      setStep(2);
    } else if (res.status === 'counter' && res.counterFee) {
      setOfferFee(res.counterFee);
    }
  };

  const submitContractOffer = () => {
    if (!targetPlayer) return;
    const res = evaluatePlayerContract(
      targetPlayer,
      userClub,
      offeredWage,
      squadRole,
      contractYears
    );
    setNegMsg(res.message);
    if (res.status === 'accepted') {
      completeUserPurchase(targetPlayer.id, agreedFee, offeredWage, contractYears);
      setTargetPlayer(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Transfer Window Status + Budget Slider */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                windowState === 'summer'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : windowState === 'winter'
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
              }`}
            >
              {windowState === 'summer'
                ? 'KỲ CHUYỂN NHƯỢNG HÈ ĐANG MỞ (Tuần 1–4)'
                : windowState === 'winter'
                ? 'KỲ CHUYỂN NHƯỢNG ĐÔNG (Thuế mùa đông +18%)'
                : 'THỊ TRƯỜNG ĐANG ĐÓNG CỬA (Mở lại Kỳ Đông Tuần 19–21)'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-300">
            <span className="flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5 text-emerald-400" />
              Ngân sách CN: <strong className="text-emerald-400">{formatMoney(userClub.transferBudgetEur)}</strong>
            </span>
            <span>
              Quỹ lương/tuần: <strong className="text-sky-400">{formatMoney(userClub.wageBudgetWeeklyEur)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/35 text-sky-300 font-semibold">
              <Binoculars className="w-3.5 h-3.5 text-indigo-300" />
              Lượt Check tuần này: {Math.max(0, scoutQuota - scoutsUsedThisWeek)}/{scoutQuota}
            </span>
          </div>
        </div>

        {/* Budget Slider Controls */}
        <div className="flex items-center gap-2 text-xs">
          <SlidersHorizontal className="w-4 h-4 text-slate-400" />
          <span className="text-slate-400">Chuyển quỹ:</span>
          <button
            onClick={() => adjustBudgetSlider(5_000_000)}
            className="px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 cursor-pointer"
          >
            +€5M CN / -€100K Lương
          </button>
          <button
            onClick={() => adjustBudgetSlider(-5_000_000)}
            className="px-2.5 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 cursor-pointer"
          >
            -€5M CN / +€100K Lương
          </button>
        </div>
      </div>

      {/* FFP Transfer Ban Notice */}
      {ffpTransferBanActive && windowState === 'summer' && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/50 text-rose-200 text-xs font-semibold">
          Án phạt FFP / PSR đang hiệu lực: CLB bị cấm mua cầu thủ trong kỳ chuyển nhượng Hè (Tuần 1–4). Bạn vẫn có thể bán cầu thủ để cân bằng tài chính!
        </div>
      )}

      {/* Action Toast Feedback (Loan In / Incoming Bids) */}
      {actionToast && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            actionToast.ok
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
          }`}
        >
          <span>{actionToast.message}</span>
          <button
            onClick={() => setActionToast(null)}
            className="text-slate-400 hover:text-white cursor-pointer ml-3"
          >
            ✕
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 text-xs">
        {[
          ['market', 'Thị trường, Mua & Mượn'],
          ['youth_scout', `Scout Cầu thủ Trẻ 16–23t (${youthPoolStats.total})`],
          [
            'bids',
            `Lời hỏi mua từ AI (${incomingBids.filter((b) => b.status === 'pending').length})`,
          ],
          ['sell', 'Bán cầu thủ đội nhà'],
          ['history', `Lịch sử Chuyển nhượng (${transferHistory.length})`],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setSubTab(id as typeof subTab)}
            className={`px-3.5 py-2 rounded-lg font-semibold cursor-pointer transition ${
              subTab === id
                ? id === 'youth_scout'
                  ? 'bg-sky-600 text-white'
                  : 'bg-emerald-600 text-white'
                : id === 'youth_scout'
                ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40 hover:bg-sky-500/25'
                : id === 'bids' && incomingBids.some((b) => b.status === 'pending')
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/45 hover:bg-amber-500/30'
                : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Sub-tab NEW: Youth Scouting Mode (16-23yo Real-World Prospects) */}
      {subTab === 'youth_scout' && (
        <div className="bg-slate-900 border border-sky-500/35 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-sky-400 flex items-center gap-2">
                <Sparkles className="w-5 h-5" />
                Chế độ Scout Cầu thủ Trẻ Toàn cầu (16–23 tuổi)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Khám phá kho dữ liệu <strong className="text-slate-200">{youthPoolStats.total.toLocaleString()}</strong> cầu thủ U23 (gồm <strong className="text-sky-300">{youthPoolStats.external.toLocaleString()}</strong> tài năng trẻ quốc tế 16–23t bổ sung ngoài các giải chính). Cử Trưởng Tuyển trạch ({scoutStars}★) săn ngọc thô, sau đó bấm <strong className="text-emerald-300">Check</strong> để mở khóa chính xác CA/PA!
              </p>
            </div>
            <button
              type="button"
              onClick={() => setYouthBatchSeed((s) => s + 1)}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-sky-950/50 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Cử Scout tìm đợt mới (24 tài năng)
            </button>
          </div>

          {/* Youth Scout Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={youthSearch}
                onChange={(e) => setYouthSearch(e.target.value)}
                placeholder="Tìm tên, quốc tịch, CLB..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-2"
              />
            </div>

            <div className="relative">
              <Globe className="w-3.5 h-3.5 text-sky-400 absolute left-3 top-2.5" />
              <select
                value={youthRegion}
                onChange={(e) => setYouthRegion(e.target.value as typeof youthRegion)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-2"
              >
                <option value="all">Khu vực: Toàn cầu</option>
                <option value="europe">Châu Âu (Europe)</option>
                <option value="south_america">Nam Mỹ (South America)</option>
                <option value="africa">Châu Phi (Africa)</option>
                <option value="asia_other">Châu Á, Bắc Mỹ &amp; Khác</option>
              </select>
            </div>

            <select
              value={youthPos}
              onChange={(e) => setYouthPos(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2"
            >
              <option value="ALL">Mọi vị trí</option>
              <option value="GK">Thủ môn (GK)</option>
              <option value="DEF">Hậu vệ (DEF)</option>
              <option value="DM">Tiền vệ trụ (DM)</option>
              <option value="CM">Tiền vệ trung tâm (CM)</option>
              <option value="AM">Tiền vệ công (AM)</option>
              <option value="W">Chạy cánh (W)</option>
              <option value="ST">Tiền đạo (ST)</option>
            </select>

            <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5">
              <span className="text-slate-400 whitespace-nowrap">Tuổi ≤ {youthMaxAge}</span>
              <input
                type="range"
                min={16}
                max={23}
                value={youthMaxAge}
                onChange={(e) => setYouthMaxAge(Number(e.target.value))}
                className="w-full accent-sky-500"
              />
            </div>

            <button
              type="button"
              onClick={() => setYouthOnlyExternal((v) => !v)}
              className={`px-3 py-2 rounded-lg border font-semibold cursor-pointer transition ${
                youthOnlyExternal
                  ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {youthOnlyExternal ? '✓ Chỉ nguồn Học viện Quốc tế' : 'Lọc: Nguồn Học viện Quốc tế'}
            </button>
          </div>

          {/* Youth Scout Discovered Cards */}
          {scoutedYouthBatch.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500">
              Không tìm thấy cầu thủ trẻ nào khớp bộ lọc. Hãy mở rộng khu vực hoặc độ tuổi!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 text-xs">
              {scoutedYouthBatch.map((p) => {
                const revealed = isPlayerRevealed(p);
                const starRating = p.pa >= 90 ? 5 : p.pa >= 85 ? 4 : p.pa >= 80 ? 3 : 2;
                const isExternal = p.leagueId === 'youth_pool';
                const canSignNow =
                  isExternal ||
                  !p.clubId ||
                  !clubsById[p.clubId] ||
                  (windowState !== 'closed' && !(ffpTransferBanActive && windowState === 'summer'));
                return (
                  <div
                    key={p.id}
                    className="bg-slate-950/85 border border-slate-800 hover:border-sky-500/45 rounded-xl p-3.5 space-y-2.5 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PlayerAvatar player={p} size="md" />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-100 truncate flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 text-[10px] font-bold">
                              {p.position}
                            </span>
                            <span className="truncate">{p.name}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {p.age} tuổi • {p.nation}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {isExternal ? 'Học viện / Tự do (Ký €0)' : p.clubName}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="flex items-center justify-end gap-0.5 text-amber-400" title="Đánh giá tiềm năng sơ bộ của Scout">
                          {Array.from({ length: starRating }).map((_, idx) => (
                            <Star key={idx} className="w-3 h-3 fill-amber-400" />
                          ))}
                        </div>
                        <div className="text-[11px] font-bold mt-1">
                          {revealed ? (
                            <span className="text-emerald-400">
                              CA {p.ca} / PA {p.pa}
                            </span>
                          ) : (
                            <span className="text-amber-300">
                              ~{Math.max(50, p.ca - 3)}–{Math.min(95, p.ca + 3)} / PA ???
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                      <span className="text-[11px] text-emerald-400 font-semibold">
                        {isExternal ? 'Miễn phí (€0)' : formatMoney(p.marketValueEur)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {!revealed && (
                          <button
                            onClick={() => setActionToast(scoutPlayer(p.id))}
                            className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Check chính xác CA, PA & chỉ số ẩn"
                          >
                            <Binoculars className="w-3 h-3" />
                            Check
                          </button>
                        )}
                        <button
                          onClick={() => setInspectPlayer(p)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        >
                          Hồ sơ
                        </button>
                        <button
                          disabled={!canSignNow}
                          onClick={() => openNegotiation(p)}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          {isExternal ? 'Ký ngay' : 'Mua'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 1: Scout & Buy */}
      {subTab === 'market' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên cầu thủ hoặc CLB..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-2"
              />
            </div>
            <select
              value={posFilter}
              onChange={(e) => setPosFilter(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2"
            >
              <option value="ALL">Mọi vị trí</option>
              <option value="GK">Thủ môn (GK)</option>
              <option value="DEF">Hậu vệ (DEF)</option>
              <option value="DM">Tiền vệ trụ (DM)</option>
              <option value="CM">Tiền vệ trung tâm (CM)</option>
              <option value="AM">Tiền vệ công (AM)</option>
              <option value="W">Chạy cánh (W)</option>
              <option value="ST">Tiền đạo (ST)</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="bg-slate-950 border border-emerald-500/40 rounded-lg px-3 py-2 text-emerald-300 font-semibold"
              aria-label="Sắp xếp cầu thủ"
            >
              <option value="ca_desc">Xếp: Chỉ số (Cao → Thấp)</option>
              <option value="value_desc">Xếp: Giá trị (Cao → Thấp)</option>
              <option value="value_asc">Xếp: Giá trị (Thấp → Cao)</option>
              <option value="pa_desc">Xếp: Tiềm năng PA (Cao → Thấp)</option>
              <option value="age_asc">Xếp: Tuổi (Trẻ → Già)</option>
            </select>
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5">
              <span className="text-slate-400 whitespace-nowrap">Tuổi ≤ {maxAge}</span>
              <input
                type="range"
                min={18}
                max={38}
                value={maxAge}
                onChange={(e) => setMaxAge(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5">
              <span className="text-slate-400 whitespace-nowrap">CA ≥ {minCa}</span>
              <input
                type="range"
                min={60}
                max={90}
                value={minCa}
                onChange={(e) => setMinCa(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setOnlyLoanable((v) => !v);
                if (!onlyLoanable && minCa > 76) setMinCa(68);
              }}
              className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition ${
                onlyLoanable
                  ? 'bg-indigo-600 border-indigo-400 text-white'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {onlyLoanable ? '✓ Đang lọc: Chỉ cầu thủ CLB đồng ý cho mượn' : 'Lọc: Chỉ hiện cầu thủ cho mượn'}
            </button>
            <span className="text-[11px] text-slate-400">
              CLB chủ quản chỉ cho mượn cầu thủ trẻ hoặc dự bị — không cho mượn trụ cột đá chính.
            </span>
          </div>

          {/* Mobile Native Card List (< md) — Zero horizontal table scrolling! */}
          <div className="md:hidden space-y-2.5 text-xs">
            {marketPlayers.map((p) => {
              const revealed = isPlayerRevealed(p);
              const estLow = Math.max(50, p.ca - 3);
              const estHigh = Math.min(95, p.ca + 3);
              const isFree = !p.clubId || !clubsById[p.clubId];
              const loanStatus =
                p.clubId && clubsById[p.clubId] && !p.loanInfo
                  ? getLoanAvailability(p, clubsById[p.clubId], squadByClub[p.clubId] ?? [])
                  : null;
              const canBuyNow =
                isFree || (windowState !== 'closed' && !(ffpTransferBanActive && windowState === 'summer'));
              return (
                <div
                  key={p.id}
                  className="mobile-card-item bg-slate-950/85 border border-slate-800 rounded-xl p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectPlayer(p)}
                      className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                    >
                      <PlayerAvatar player={p} size="md" />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-100 truncate flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 text-[10px] font-bold">
                            {p.position}
                          </span>
                          <span className="truncate">{p.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {p.clubName} • {p.age}t
                        </div>
                      </div>
                    </button>
                    <div className="text-right shrink-0">
                      <div className="font-bold">
                        {revealed ? (
                          <span className="text-slate-100">
                            {p.ca} <span className="text-slate-500">/ {p.pa}</span>
                          </span>
                        ) : (
                          <span className="text-amber-300">~{estLow}-{estHigh}</span>
                        )}
                      </div>
                      <div className="text-emerald-400 font-bold mt-0.5">
                        {isFree ? '€0 (Tự do)' : formatMoney(p.marketValueEur)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-2 border-t border-slate-800/80">
                    {!revealed && (
                      <button
                        onClick={() => setActionToast(scoutPlayer(p.id))}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-sky-600/85 active:bg-sky-500 text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Binoculars className="w-3.5 h-3.5" />
                        Check
                      </button>
                    )}
                    <button
                      onClick={() => setInspectPlayer(p)}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 active:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                    >
                      Hồ sơ
                    </button>
                    {loanStatus && loanStatus.available && (
                      <button
                        disabled={windowState === 'closed' || (ffpTransferBanActive && windowState === 'summer')}
                        onClick={() => setActionToast(loanInPlayer(p.id))}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-indigo-600/85 active:bg-indigo-500 text-white font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Mượn
                      </button>
                    )}
                    <button
                      disabled={!canBuyNow}
                      onClick={() => openNegotiation(p)}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-emerald-600 active:bg-emerald-500 text-white font-bold disabled:opacity-40 cursor-pointer"
                    >
                      {isFree ? 'Ký €0' : 'Mua'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-800 text-left">
                  <th className="py-2 pr-3">Cầu thủ</th>
                  <th className="py-2 pr-3">CLB</th>
                  <th className="py-2 pr-3">Vị trí & Lối chơi</th>
                  <th className="py-2 pr-3">
                    <button
                      type="button"
                      onClick={() => setSortBy('age_asc')}
                      className={`cursor-pointer hover:text-white ${sortBy === 'age_asc' ? 'text-emerald-400 font-bold' : ''}`}
                    >
                      Tuổi {sortBy === 'age_asc' ? '↑' : ''}
                    </button>
                  </th>
                  <th className="py-2 pr-3">
                    <button
                      type="button"
                      onClick={() => setSortBy(sortBy === 'ca_desc' ? 'pa_desc' : 'ca_desc')}
                      className={`cursor-pointer hover:text-white ${sortBy === 'ca_desc' || sortBy === 'pa_desc' ? 'text-emerald-400 font-bold' : ''}`}
                    >
                      CA / PA {sortBy === 'ca_desc' ? '↓' : sortBy === 'pa_desc' ? '★' : ''}
                    </button>
                  </th>
                  <th className="py-2 pr-3">Mùa trước (Tr / B / KT)</th>
                  <th className="py-2 pr-3">
                    <button
                      type="button"
                      onClick={() => setSortBy(sortBy === 'value_desc' ? 'value_asc' : 'value_desc')}
                      className={`cursor-pointer hover:text-white ${sortBy === 'value_desc' || sortBy === 'value_asc' ? 'text-emerald-400 font-bold' : ''}`}
                    >
                      Giá trị {sortBy === 'value_desc' ? '↓' : sortBy === 'value_asc' ? '↑' : ''}
                    </button>
                  </th>
                  <th className="py-2 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {marketPlayers.map((p) => {
                  const lastSz = p.careerStats?.[0];
                  const revealed = isPlayerRevealed(p);
                  const estLow = Math.max(50, p.ca - 3);
                  const estHigh = Math.min(95, p.ca + 3);
                  return (
                    <tr key={p.id} className="hover:bg-slate-800/40">
                      <td className="py-2 pr-3 font-semibold text-slate-100">
                        <button
                          onClick={() => setInspectPlayer(p)}
                          className="hover:text-emerald-400 text-left cursor-pointer flex items-center gap-2"
                          title="Xem chi tiết lối chơi, thống kê các mùa trước & hồ sơ y tế"
                        >
                          <PlayerAvatar player={p} size="sm" />
                          <span>{p.name}</span>
                        </button>
                      </td>
                      <td className="py-2 pr-3 text-slate-300">
                        {p.clubId ? (
                          <div className="flex items-center gap-1.5">
                            <ClubBadge club={clubsById[p.clubId]} size="xs" />
                            <span>{p.clubName}</span>
                          </div>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                            Free Agent
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 font-semibold">
                            {p.position}
                          </span>
                          <span className="text-slate-300 truncate max-w-[180px]">
                            {p.playstyle?.name ?? p.positionGroup}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 pr-3">{p.age}</td>
                      <td className="py-2 pr-3 font-bold">
                        {revealed ? (
                          <>
                            {p.ca} <span className="text-slate-500">/ {p.pa}</span>
                          </>
                        ) : (
                          <span className="text-amber-300" title="Bấm Check để xem chính xác CA & PA">
                            ~{estLow}-{estHigh} <span className="text-slate-500">/ ???</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        {lastSz ? (
                          <span className="text-slate-200">
                            <span className="text-slate-400">{lastSz.season}:</span>{' '}
                            <strong>{lastSz.apps}</strong>tr /{' '}
                            <strong className="text-emerald-400">{lastSz.goals}</strong>B /{' '}
                            <strong className="text-sky-400">{lastSz.assists}</strong>KT
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-emerald-400 font-semibold">
                        {formatMoney(p.marketValueEur)}
                      </td>
                      <td className="py-2 text-right">
                        <div className="inline-flex gap-1.5">
                          {!revealed && (
                            <button
                              onClick={() => setActionToast(scoutPlayer(p.id))}
                              className="px-2 py-1 rounded bg-sky-600/80 hover:bg-sky-500 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Check báo cáo đầy đủ CA, PA & chỉ số ẩn"
                            >
                              <Binoculars className="w-3 h-3" />
                              Check
                            </button>
                          )}
                          <button
                            onClick={() => setInspectPlayer(p)}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                          >
                            Hồ sơ
                          </button>
                          {p.clubId && !p.loanInfo && (() => {
                            const loanStatus = getLoanAvailability(
                              p,
                              clubsById[p.clubId],
                              squadByClub[p.clubId] ?? []
                            );
                            return loanStatus.available ? (
                              <button
                                disabled={windowState === 'closed' || (ffpTransferBanActive && windowState === 'summer')}
                                onClick={() => setActionToast(loanInPlayer(p.id))}
                                className="px-2 py-1 rounded bg-indigo-600/85 hover:bg-indigo-500 text-white font-semibold disabled:opacity-40 cursor-pointer"
                                title={loanStatus.reason}
                              >
                                Mượn
                              </button>
                            ) : (
                              <span
                                className="px-2 py-1 rounded bg-slate-900/90 border border-slate-800 text-slate-500 text-[10px] font-medium select-none"
                                title={loanStatus.reason}
                              >
                                Không cho mượn
                              </span>
                            );
                          })()}
                          <button
                            disabled={
                              Boolean(p.clubId) &&
                              (windowState === 'closed' || (ffpTransferBanActive && windowState === 'summer'))
                            }
                            onClick={() => openNegotiation(p)}
                            className={`px-2.5 py-1 rounded text-white font-semibold disabled:opacity-40 cursor-pointer ${
                              !p.clubId
                                ? 'bg-amber-600 hover:bg-amber-500'
                                : 'bg-emerald-600 hover:bg-emerald-500'
                            }`}
                            title={!p.clubId ? 'Cầu thủ tự do — Ký miễn phí €0 bất cứ lúc nào!' : undefined}
                          >
                            {!p.clubId ? 'Ký tự do €0' : 'Đàm phán'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 1b: Incoming AI Transfer Bids */}
      {subTab === 'bids' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <p className="text-xs text-slate-400">
            Các CLB lớn sẽ gửi lời hỏi mua chính thức cho ngôi sao của bạn trong các kỳ chuyển nhượng Hè &amp; Đông. Bạn có thể bán ngay, đòi tăng giá +15% hoặc từ chối giữ người.
          </p>
          {incomingBids.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Chưa có lời hỏi mua nào từ các CLB khác. Hãy tiếp tục thi đấu trong kỳ chuyển nhượng để nhận đề nghị!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {incomingBids.map((bid) => {
                const pl = playersById[bid.playerId];
                const buyer = clubsById[bid.buyerClubId];
                return (
                  <div
                    key={bid.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      bid.status === 'pending'
                        ? 'bg-slate-950/80 border-amber-500/45'
                        : 'bg-slate-950/40 border-slate-800 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <ClubBadge club={buyer} size="sm" />
                        <div>
                          <div className="font-bold text-sm text-slate-100">{bid.buyerClubName}</div>
                          <div className="text-[11px] text-slate-400">Tuần {bid.week} • Hỏi mua trụ cột</div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          bid.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-300'
                            : bid.status === 'accepted'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {bid.status === 'pending'
                          ? 'Đang chờ quyết định'
                          : bid.status === 'accepted'
                          ? 'Đã chốt bán'
                          : 'Đã từ chối / Hủy'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between bg-slate-900 rounded-lg p-2.5">
                      <div className="flex items-center gap-2">
                        <PlayerAvatar player={pl} size="sm" />
                        <div>
                          <div className="font-bold text-slate-100">{bid.playerName}</div>
                          <div className="text-[10px] text-slate-400">
                            {pl ? `${pl.position} • CA ${pl.ca}/PA ${pl.pa} • Giá trị ${formatMoney(pl.marketValueEur)}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-slate-400">Giá đề nghị</div>
                        <div className="font-black text-base text-emerald-400">{formatMoney(bid.offerFeeEur)}</div>
                      </div>
                    </div>

                    {bid.status === 'pending' && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => setActionToast(respondToIncomingBid(bid.id, 'accept'))}
                          className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                        >
                          Chấp nhận bán
                        </button>
                        {!bid.countered && (
                          <button
                            onClick={() => setActionToast(respondToIncomingBid(bid.id, 'counter'))}
                            className="flex-1 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer"
                          >
                            Đòi +15%
                          </button>
                        )}
                        <button
                          onClick={() => setActionToast(respondToIncomingBid(bid.id, 'reject'))}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-slate-200 font-semibold cursor-pointer"
                        >
                          Từ chối
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: Sell Players */}
      {subTab === 'sell' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-400 mb-3">
            Chuyển nhượng cầu thủ không nằm trong kế hoạch để bổ sung ngân sách.
          </p>
          {/* Mobile Sell Card List (< md) */}
          <div className="md:hidden space-y-2 text-xs">
            {userSquad.map((p) => (
              <div
                key={p.id}
                className="bg-slate-950/85 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => setInspectPlayer(p)}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <PlayerAvatar player={p} size="sm" />
                  <div className="min-w-0">
                    <div className="font-bold text-slate-100 truncate">
                      <span className="text-emerald-400 mr-1">[{p.position}]</span>
                      {p.name}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {p.age}t • CA {p.ca}/{p.pa} • {formatMoney(p.marketValueEur)}
                    </div>
                  </div>
                </button>
                <button
                  disabled={windowState === 'closed' || userSquad.length <= 15 || Boolean(p.loanInfo)}
                  onClick={() => sellUserPlayer(p.id)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-600/85 active:bg-rose-500 text-white font-bold disabled:opacity-35 cursor-pointer shrink-0"
                >
                  Bán
                </button>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-800 text-left">
                  <th className="py-2 pr-3">Cầu thủ</th>
                  <th className="py-2 pr-3">Vị trí</th>
                  <th className="py-2 pr-3">Tuổi</th>
                  <th className="py-2 pr-3">CA / PA</th>
                  <th className="py-2 pr-3">Giá trị</th>
                  <th className="py-2 pr-3">Lương/tuần</th>
                  <th className="py-2 text-right">Bán ngay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {userSquad.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/40">
                    <td className="py-2 pr-3 font-semibold text-slate-100">
                      <button
                        onClick={() => setInspectPlayer(p)}
                        className="hover:text-emerald-400 text-left cursor-pointer"
                        title="Xem chỉ số ẩn & Tiền sử chấn thương"
                      >
                        {p.name}
                      </button>
                    </td>
                    <td className="py-2 pr-3 text-emerald-400 font-semibold">{p.position}</td>
                    <td className="py-2 pr-3">{p.age}</td>
                    <td className="py-2 pr-3 font-bold">
                      {p.ca} / {p.pa}
                    </td>
                    <td className="py-2 pr-3">{formatMoney(p.marketValueEur)}</td>
                    <td className="py-2 pr-3">{formatMoney(p.weeklyWageEur)}</td>
                    <td className="py-2 text-right">
                      <button
                        disabled={windowState === 'closed' || userSquad.length <= 15 || Boolean(p.loanInfo)}
                        onClick={() => sellUserPlayer(p.id)}
                        className="px-2.5 py-1 rounded bg-rose-600/80 hover:bg-rose-500 text-white font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Bán (~{formatMoney(p.marketValueEur * 0.9)})
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Completed Transfers Feed */}
      {subTab === 'history' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2 text-xs">
          {transferHistory.length === 0 ? (
            <p className="text-slate-500">Chưa có thương vụ nào hoàn tất trong mùa giải.</p>
          ) : (
            transferHistory.map((tr) => (
              <div
                key={tr.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="font-bold text-slate-100">{tr.playerName}</span>
                  <span className="text-slate-400">
                    {tr.fromClubName} → <strong className="text-sky-400">{tr.toClubName}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-emerald-400">{formatMoney(tr.feeEur)}</span>
                  <span className="text-slate-500">Tuần {tr.week}</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 2-Step Negotiation Modal */}
      {targetPlayer && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                  <Handshake className="w-4 h-4" />
                  <span>ĐÀM PHÁN BƯỚC {step} / 2 — {step === 1 ? 'CLB CHỦ QUẢN' : 'HỢP ĐỒNG CẦU THỦ'}</span>
                </div>
                <h3 className="text-lg font-bold mt-1">
                  {targetPlayer.name} ({targetPlayer.position}, {targetPlayer.age}t, CA {targetPlayer.ca}/PA {targetPlayer.pa})
                </h3>
                <p className="text-xs text-slate-400">
                  CLB hiện tại: {targetPlayer.clubName} • Giá trị: {formatMoney(targetPlayer.marketValueEur)} • Phá vỡ HĐ: {formatMoney(targetPlayer.releaseClauseEur)}
                </p>
              </div>
              <button
                onClick={() => setTargetPlayer(null)}
                className="text-slate-400 hover:text-white text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {negMsg && (
              <div className="p-3 rounded-lg bg-slate-950 border border-amber-500/40 text-amber-300 text-xs">
                {negMsg}
              </div>
            )}

            {step === 1 ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Độ kiên nhẫn của {targetPlayer.clubName}</span>
                  <span className={patience > 40 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                    {patience}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${patience > 40 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                    style={{ width: `${patience}%` }}
                  />
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">
                    Phí chuyển nhượng đề nghị: <strong className="text-emerald-400">{formatMoney(offerFee)}</strong>
                  </label>
                  <input
                    type="number"
                    step={500_000}
                    value={offerFee}
                    onChange={(e) => setOfferFee(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">
                    Điều khoản % bán lại (Sell-on Clause): <strong>{sellOnPct}%</strong>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={5}
                    value={sellOnPct}
                    onChange={(e) => setSellOnPct(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    disabled={patience <= 0}
                    onClick={() => submitClubOffer(false)}
                    className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-40 cursor-pointer"
                  >
                    Gửi đề nghị
                  </button>
                  <button
                    onClick={() => submitClubOffer(true)}
                    className="px-3 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-semibold cursor-pointer"
                  >
                    Phá vỡ HĐ ({formatMoney(targetPlayer.releaseClauseEur)})
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                  Đã chốt phí chuyển nhượng: <strong>{formatMoney(agreedFee)}</strong>. Hãy đề xuất hợp đồng cá nhân!
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">
                    Lương tuần đề nghị: <strong className="text-sky-400">{formatMoney(offeredWage)}/tuần</strong>
                  </label>
                  <input
                    type="number"
                    step={2500}
                    value={offeredWage}
                    onChange={(e) => setOfferedWage(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-400 block mb-1">Lời hứa vai trò (Squad Role)</label>
                    <select
                      value={squadRole}
                      onChange={(e) => setSquadRole(e.target.value as typeof squadRole)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2"
                    >
                      <option value="star">Star Player (Ngôi sao)</option>
                      <option value="important">Important Player (Trụ cột)</option>
                      <option value="regular">Regular Starter (Đá chính)</option>
                      <option value="squad">Squad Player (Xoay tua)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Thời hạn hợp đồng</label>
                    <select
                      value={contractYears}
                      onChange={(e) => setContractYears(Number(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2"
                    >
                      <option value={2}>2 năm</option>
                      <option value={3}>3 năm</option>
                      <option value={4}>4 năm</option>
                      <option value={5}>5 năm</option>
                    </select>
                  </div>
                </div>
                <button
                  onClick={submitContractOffer}
                  className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                >
                  Ký hợp đồng & Hoàn tất thương vụ
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {inspectPlayer && (
        <PlayerProfileModal player={inspectPlayer} onClose={() => setInspectPlayer(null)} />
      )}
    </div>
  );
}
