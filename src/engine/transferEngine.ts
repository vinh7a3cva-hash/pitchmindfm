import type { Club, IncomingBid, Manager, NewsItem, Player, PositionGroup } from '../types/game';

export type TransferWindowState = 'summer' | 'winter' | 'closed';

export interface TransferRecord {
  id: string;
  week: number;
  seasonYear: number;
  playerId: string;
  playerName: string;
  fromClubId: string;
  fromClubName: string;
  toClubId: string;
  toClubName: string;
  feeEur: number;
  weeklyWageEur: number;
}

export interface ClubNegotiationResult {
  status: 'accepted' | 'counter' | 'rejected';
  counterFee?: number;
  patienceLeft: number;
  message: string;
}

export interface ContractNegotiationResult {
  status: 'accepted' | 'rejected';
  message: string;
}

export function getTransferWindowState(week: number): TransferWindowState {
  if (week <= 4) return 'summer';
  if (week >= 19 && week <= 21) return 'winter';
  return 'closed';
}

export function computeAskingPrice(
  player: Player,
  sellerClub: Club,
  buyerClub: Club,
  windowState: TransferWindowState,
  seasonYear: number
): number {
  const base = player.marketValueEur;
  const yearsLeft = Math.max(0, player.contractUntilYear - seasonYear);
  const contractMod = yearsLeft <= 1 ? 0.72 : yearsLeft === 2 ? 1.0 : 1.15;
  const keyMod = player.ca >= sellerClub.avgOvrTop11 ? 1.35 : 1.05;
  const rivalryMod = sellerClub.leagueId === buyerClub.leagueId ? 1.15 : 1.0;
  const winterTax = windowState === 'winter' ? 1.18 : 1.0;
  const raw = base * contractMod * keyMod * rivalryMod * winterTax;
  const rounded = Math.round(raw / 100_000) * 100_000;
  return Math.min(player.releaseClauseEur, Math.max(250_000, rounded));
}

export function evaluateClubOffer(
  player: Player,
  sellerClub: Club,
  buyerClub: Club,
  offerFee: number,
  sellOnPct: number,
  currentPatience: number,
  windowState: TransferWindowState,
  seasonYear: number
): ClubNegotiationResult {
  // Release Clause bypasses Step 1 immediately!
  if (offerFee >= player.releaseClauseEur) {
    return {
      status: 'accepted',
      patienceLeft: currentPatience,
      message: `${sellerClub.name} buộc phải chấp nhận vì bạn đã kích hoạt điều khoản phá vỡ hợp đồng!`,
    };
  }

  const asking = computeAskingPrice(player, sellerClub, buyerClub, windowState, seasonYear);
  const effectiveOffer = offerFee * (1 + sellOnPct * 0.004);

  if (effectiveOffer >= asking * 0.97) {
    return {
      status: 'accepted',
      patienceLeft: currentPatience,
      message: `${sellerClub.name} đồng ý mức giá! Bạn có thể tiến hành đàm phán hợp đồng với ${player.name}.`,
    };
  }

  if (effectiveOffer >= asking * 0.76 && currentPatience > 25) {
    const counter = Math.round(((asking + offerFee) / 2) / 100_000) * 100_000;
    return {
      status: 'counter',
      counterFee: Math.max(offerFee + 500_000, counter),
      patienceLeft: Math.max(0, currentPatience - 30),
      message: `${sellerClub.name} từ chối nhưng đưa ra giá mặc cả. Hãy cân nhắc nâng giá hoặc thêm % bán lại.`,
    };
  }

  return {
    status: 'rejected',
    patienceLeft: 0,
    message: `${sellerClub.name} cho rằng đề nghị quá thấp và đã đóng bàn đàm phán!`,
  };
}

export function evaluatePlayerContract(
  player: Player,
  buyerClub: Club,
  offeredWage: number,
  squadRole: 'star' | 'important' | 'regular' | 'squad',
  contractYears: number
): ContractNegotiationResult {
  const loyalty = player.hiddenAttributes?.loyalty ?? 11;
  const loyaltyRepPenalty = loyalty >= 16 ? 5 : 0;
  const playerRep = Math.min(96, Math.max(50, player.ca + 4 + loyaltyRepPenalty));
  if (buyerClub.reputation < playerRep - 18) {
    return {
      status: 'rejected',
      message:
        loyalty >= 16
          ? `${player.name} rất trung thành với ${player.clubName} (Loyalty ${loyalty}/20) và chỉ rời đi nếu nhận lời mời từ CLB đẳng cấp vượt trội.`
          : `${player.name} từ chối đàm phán vì uy tín CLB (${buyerClub.reputation}) chưa tương xứng với đẳng cấp của anh ấy.`,
    };
  }

  const roleMod =
    squadRole === 'star' ? 0.92 : squadRole === 'important' ? 1.0 : squadRole === 'regular' ? 1.12 : 1.28;
  const loyaltyWageMod = loyalty >= 15 ? 1.12 : 1.0;
  const expectedWage =
    Math.round((Math.max(player.weeklyWageEur * 1.1, 15_000) * roleMod * loyaltyWageMod) / 500) * 500;

  if (offeredWage < expectedWage * 0.9) {
    return {
      status: 'rejected',
      message: `Người đại diện của ${player.name} từ chối mức lương này (kỳ vọng tối thiểu ~€${Math.round(expectedWage / 1000)}K/tuần cho vai trò đã chọn).`,
    };
  }

  if (contractYears < 2 || contractYears > 5) {
    return {
      status: 'rejected',
      message: 'Thời hạn hợp đồng phải từ 2 đến 5 năm.',
    };
  }

  return {
    status: 'accepted',
    message: `${player.name} đã đồng ý gia nhập ${buyerClub.name}!`,
  };
}

/**
 * Weekly AI Transfer Market simulation (runs during Summer & Winter windows).
 */
export function simulateWeeklyAiTransfers(
  week: number,
  seasonYear: number,
  activeLeagueId: string,
  userClubId: string,
  clubsById: Record<string, Club>,
  playersById: Record<string, Player>,
  managersById: Record<string, Manager>
): { transfers: TransferRecord[]; news: NewsItem[] } {
  const windowState = getTransferWindowState(week);
  if (windowState === 'closed') return { transfers: [], news: [] };

  const transfers: TransferRecord[] = [];
  const news: NewsItem[] = [];
  const aiClubs = Object.values(clubsById).filter(
    (c) => c.leagueId === activeLeagueId && c.id !== userClubId && c.transferBudgetEur >= 4_000_000
  );

  // Pick 2-4 active AI buyers per week during transfer window
  const shuffled = [...aiClubs].sort(() => Math.random() - 0.5).slice(0, windowState === 'summer' ? 4 : 2);
  const groups: PositionGroup[] = ['GK', 'DEF', 'DM', 'CM', 'W', 'ST'];

  for (const buyer of shuffled) {
    const squad = Object.values(playersById).filter((p) => p.clubId === buyer.id);
    // Squad Audit: find group with lowest average CA
    let weakestGroup: PositionGroup = 'ST';
    let lowestAvg = 999;
    for (const g of groups) {
      const gp = squad.filter((p) => p.positionGroup === g);
      const avg = gp.length === 0 ? 40 : gp.reduce((s, p) => s + p.ca, 0) / gp.length;
      if (avg < lowestAvg) {
        lowestAvg = avg;
        weakestGroup = g;
      }
    }

    const mgr = buyer.coachId ? managersById[buyer.coachId] : undefined;
    const isGegenpress = mgr?.tacticalProfile.preferredStyle === 'gegenpress';

    const candidates = Object.values(playersById)
      .filter(
        (p) =>
          !p.loanInfo &&
          p.clubId !== buyer.id &&
          p.clubId !== userClubId &&
          p.positionGroup === weakestGroup &&
          p.marketValueEur <= buyer.transferBudgetEur * 0.85 &&
          p.ca >= Math.max(68, buyer.avgOvrTop11 - 6) &&
          p.ca <= buyer.avgOvrTop11 + 4
      )
      .sort((a, b) => {
        const dnaA = isGegenpress ? a.attributes.mental.workRate + a.attributes.physical.stamina : a.ca * 2;
        const dnaB = isGegenpress ? b.attributes.mental.workRate + b.attributes.physical.stamina : b.ca * 2;
        return dnaB - dnaA;
      });

    const target = candidates[0];
    if (!target) continue;
    const seller = target.clubId ? clubsById[target.clubId] : undefined;

    const fee = seller
      ? Math.min(
          buyer.transferBudgetEur,
          Math.round((target.marketValueEur * (windowState === 'winter' ? 1.2 : 1.05)) / 100_000) * 100_000
        )
      : 0;

    buyer.transferBudgetEur -= fee;
    buyer.balanceEur -= fee;
    if (seller) {
      seller.balanceEur += fee;
      seller.transferBudgetEur += Math.round(fee * 0.7);
    }

    const prevClubName = target.clubName;
    target.clubId = buyer.id;
    target.clubName = buyer.name;
    target.leagueId = buyer.leagueId;
    target.contractUntilYear = seasonYear + 4;

    const rec: TransferRecord = {
      id: `tr_${seasonYear}_w${week}_${target.id}`,
      week,
      seasonYear,
      playerId: target.id,
      playerName: target.name,
      fromClubId: seller?.id ?? 'free',
      fromClubName: prevClubName,
      toClubId: buyer.id,
      toClubName: buyer.name,
      feeEur: fee,
      weeklyWageEur: target.weeklyWageEur,
    };
    transfers.push(rec);

    if (fee >= 12_000_000) {
      news.push({
        id: `news_tr_${rec.id}`,
        week,
        title: `Bom tấn chuyển nhượng: ${buyer.name} chiêu mộ ${target.name}`,
        body: `${buyer.name} hoàn tất thương vụ ${target.name} (${target.position}, CA ${target.ca}) từ ${prevClubName} với mức phí €${(fee / 1_000_000).toFixed(1)}M.`,
        category: 'finance',
      });
    }
  }

  return { transfers, news };
}

/**
 * Generates realistic Incoming AI Transfer Bids for the user's squad players during transfer windows.
 */
export function generateIncomingAiBids(
  week: number,
  userClubId: string,
  clubsById: Record<string, Club>,
  playersById: Record<string, Player>,
  existingBids: IncomingBid[]
): { newBids: IncomingBid[]; news: NewsItem[] } {
  const windowState = getTransferWindowState(week);
  if (windowState === 'closed') return { newBids: [], news: [] };

  const activePending = existingBids.filter((b) => b.status === 'pending');
  if (activePending.length >= 3) return { newBids: [], news: [] };

  const userSquad = Object.values(playersById).filter(
    (p) =>
      p.clubId === userClubId &&
      !p.loanInfo &&
      !activePending.some((b) => b.playerId === p.id) &&
      p.marketValueEur >= 3_000_000
  );
  if (userSquad.length <= 17) return { newBids: [], news: [] };

  // 55% chance per transfer window week to receive 1 realistic bid
  if (Math.random() > 0.55) return { newBids: [], news: [] };

  const targetPool = [...userSquad]
    .sort((a, b) => b.ca - a.ca)
    .slice(0, Math.min(12, userSquad.length));
  const target = targetPool[Math.floor(Math.random() * targetPool.length)];
  if (!target) return { newBids: [], news: [] };

  const buyers = Object.values(clubsById).filter(
    (c) =>
      c.id !== userClubId &&
      c.transferBudgetEur >= target.marketValueEur * 0.85 &&
      c.reputation >= Math.max(60, target.ca - 12)
  );
  if (buyers.length === 0) return { newBids: [], news: [] };

  const buyer = buyers[Math.floor(Math.random() * buyers.length)];
  const multiplier = (windowState === 'winter' ? 1.15 : 1.0) * (0.95 + Math.random() * 0.25);
  const offerFeeEur = Math.min(
    buyer.transferBudgetEur,
    Math.max(1_000_000, Math.round((target.marketValueEur * multiplier) / 100_000) * 100_000)
  );

  const bid: IncomingBid = {
    id: `bid_w${week}_${buyer.id}_${target.id}`,
    week,
    buyerClubId: buyer.id,
    buyerClubName: buyer.name,
    playerId: target.id,
    playerName: target.name,
    offerFeeEur,
    status: 'pending',
  };

  const newsItem: NewsItem = {
    id: `news_bid_${bid.id}`,
    week,
    title: `Lời hỏi mua mới: ${buyer.name} ra giá €${(offerFeeEur / 1_000_000).toFixed(1)}M cho ${target.name}!`,
    body: `${buyer.name} vừa gửi đề nghị chính thức hỏi mua ${target.name} (${target.position}, CA ${target.ca}). Hãy vào mục Chuyển nhượng → Lời hỏi mua để Chấp nhận, Đòi tăng giá (+15%) hoặc Từ chối.`,
    category: 'finance',
  };

  return { newBids: [bid], news: [newsItem] };
}

/**
 * Determines whether a player's parent club is realistically willing to loan them out.
 * Key starters, team leaders, superstars (CA >= 83), or thin squads are NEVER available for loan.
 */
export function getLoanAvailability(
  player: Player,
  parentClub: Club | undefined,
  clubSquadPlayers: Player[]
): { available: boolean; reason: string } {
  if (!player.clubId || !parentClub) {
    return { available: false, reason: 'Cầu thủ tự do (ký miễn phí, không cần mượn)' };
  }
  if (player.loanInfo) {
    return { available: false, reason: 'Đang trong hợp đồng cho mượn' };
  }
  if (player.ca >= 83) {
    return { available: false, reason: `${parentClub.name} không cho mượn ngôi sao đẳng cấp (CA ${player.ca})` };
  }
  if (player.hierarchyTier === 'team_leader' || player.hierarchyTier === 'highly_influential') {
    return { available: false, reason: `Trụ cột phòng thay đồ của ${parentClub.name} — không cho mượn` };
  }
  if (clubSquadPlayers.length <= 18) {
    return { available: false, reason: `${parentClub.name} đang thiếu quân số — không cho mượn` };
  }

  const sortedByCa = [...clubSquadPlayers].sort((a, b) => b.ca - a.ca);
  const rankInClub = sortedByCa.findIndex((p) => p.id === player.id) + 1;
  if (rankInClub > 0 && rankInClub <= 10) {
    return { available: false, reason: `Đá chính quan trọng (#${rankInClub}) của ${parentClub.name} — không cho mượn` };
  }
  if (rankInClub > 0 && rankInClub <= 13 && player.age > 21) {
    return { available: false, reason: `Nhân tố xoay tua chính của ${parentClub.name} — không cho mượn` };
  }

  return {
    available: true,
    reason:
      player.age <= 22
        ? 'Tài năng trẻ — CLB chủ quản sẵn sàng cho mượn tích lũy kinh nghiệm'
        : 'Dự bị / ít được ra sân — CLB chủ quản đồng ý cho mượn',
  };
}
