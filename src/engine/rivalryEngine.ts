import type { Club, StandingRow } from '../types/game';

export interface DerbyInfo {
  name: string;
  tier: 'iconic' | 'fierce' | 'title_clash' | 'relegation_six_pointer';
  intensity: number; // 1.0 - 1.35
  foulBoost: number; // extra foul probability multiplier
  repReward: number; // extra manager reputation on victory
  supportReward: number; // extra dressing-room support swing
}

export type PressStanceId = 'confident' | 'humble' | 'mind_games' | 'rally_fans';

export interface PressConferenceBonus {
  week: number;
  fixtureKey: string;
  stance: PressStanceId;
  headline: string;
  userBonusDelta: number;
  oppBonusDelta: number;
  moraleDelta: number;
  foulBoost: number;
  repDeltaOnWin: number;
}

export interface PressOption {
  id: PressStanceId;
  label: string;
  quote: string;
  effectSummary: string;
  userBonusDelta: number;
  oppBonusDelta: number;
  moraleDelta: number;
  foulBoost: number;
  repDeltaOnWin: number;
}

const KNOWN_DERBIES: [string, string, string, 'iconic' | 'fierce'][] = [
  // Spain
  ['Real Madrid', 'FC Barcelona', 'EL CLÁSICO', 'iconic'],
  ['Real Madrid', 'Atlético de Madrid', 'DERBI MADRILEÑO', 'iconic'],
  ['Real Betis', 'Sevilla FC', 'EL GRAN DERBI', 'fierce'],
  ['Athletic Club', 'Real Sociedad', 'DERBI XỨ BASQUE', 'fierce'],
  // England
  ['Liverpool', 'Manchester United', 'DERBY NƯỚC ANH (NORTH-WEST)', 'iconic'],
  ['Arsenal', 'Tottenham Hotspur', 'NORTH LONDON DERBY', 'iconic'],
  ['Manchester City', 'Manchester United', 'MANCHESTER DERBY', 'iconic'],
  ['Liverpool', 'Everton', 'MERSEYSIDE DERBY', 'fierce'],
  ['Arsenal', 'Chelsea', 'ĐẠI CHIẾN THÀNH LONDON', 'fierce'],
  ['Chelsea', 'Tottenham Hotspur', 'LONDON DERBY', 'fierce'],
  ['Manchester City', 'Liverpool', 'ĐẠI CHIẾN ĐỈNH CAO NGOẠI HẠNG', 'iconic'],
  ['Newcastle United', 'Aston Villa', 'ĐẠI CHIẾN TOP 4', 'fierce'],
  // Italy
  ['Inter', 'AC Milan', 'DERBY DELLA MADONNINA', 'iconic'],
  ['Juventus', 'Inter', "DERBY D'ITALIA", 'iconic'],
  ['AS Roma', 'Lazio', 'DERBY DELLA CAPITALE', 'iconic'],
  ['Juventus', 'Torino', 'DERBY DELLA MOLE', 'fierce'],
  ['Napoli', 'Juventus', 'ĐẠI CHIẾN BẮC - NAM Ý', 'fierce'],
  ['AC Milan', 'Juventus', 'ĐẠI CHIẾN TRUYỀN THỐNG SERIE A', 'fierce'],
  // Germany
  ['FC Bayern München', 'Borussia Dortmund', 'DER KLASSIKER', 'iconic'],
  ['FC Bayern München', 'Bayer 04 Leverkusen', 'ĐẠI CHIẾN BUNDESLIGA', 'fierce'],
  ['Borussia Dortmund', 'RB Leipzig', 'ĐẠI CHIẾN TOP ĐẦU ĐỨC', 'fierce'],
  // France
  ['Paris SG', 'OM', 'LE CLASSIQUE', 'iconic'],
  ['Paris SG', 'Olympique de Marseille', 'LE CLASSIQUE', 'iconic'],
  ['OL', 'OM', 'CHOC DES OLYMPIQUES', 'fierce'],
  ['Paris SG', 'AS Monaco', 'ĐẠI CHIẾN LIGUE 1', 'fierce'],
  // Portugal
  ['SL Benfica', 'FC Porto', 'O CLÁSSICO BỒ ĐÀO NHA', 'iconic'],
  ['SL Benfica', 'Sporting CP', 'DERBY DE LISBOA', 'iconic'],
  ['FC Porto', 'Sporting CP', 'ĐẠI CHIẾN BỒ ĐÀO NHA', 'fierce'],
  // Netherlands
  ['Ajax', 'Feyenoord', 'DE KLASSIEKER', 'iconic'],
  ['Ajax', 'PSV', 'DE TOPPER HÀ LAN', 'iconic'],
  ['PSV', 'Feyenoord', 'ĐẠI CHIẾN EREDIVISIE', 'fierce'],
  // Belgium
  ['Club Brugge', 'RSC Anderlecht', 'DE TOPPER BỈ', 'iconic'],
  ['RSC Anderlecht', 'Standard Liège', 'BELGIAN CLASICO', 'fierce'],
  // Turkey
  ['Galatasaray', 'Fenerbahçe', 'DERBY LIÊN LỤC ĐỊA (ISTANBUL)', 'iconic'],
  ['Galatasaray', 'Beşiktaş', 'ISTANBUL DERBY', 'iconic'],
  ['Fenerbahçe', 'Beşiktaş', 'ISTANBUL DERBY', 'iconic'],
  ['Trabzonspor', 'Fenerbahçe', 'ĐẠI CHIẾN BIỂN ĐEN - ISTANBUL', 'iconic'],
  ['Trabzonspor', 'Galatasaray', 'ĐẠI CHIẾN SÜPER LİG', 'fierce'],
  // Saudi Pro League
  ['Al Hilal', 'Al Nassr', 'RIYADH DERBY', 'iconic'],
  ['Al Hilal', 'Al Ittihad', 'SAUDI CLASICO', 'iconic'],
  ['Al Ittihad', 'Al Ahli', 'JEDDAH DERBY', 'fierce'],
  // MLS
  ['LAFC', 'LA Galaxy', 'EL TRÁFICO', 'iconic'],
  ['Inter Miami CF', 'Orlando City', 'FLORIDA DERBY', 'fierce'],
  ['New York City FC', 'New York Red Bulls', 'HUDSON RIVER DERBY', 'fierce'],
  ['Seattle Sounders FC', 'Portland Timbers', 'CASCADIA CUP DERBY', 'fierce'],
];

function normName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function getDerbyInfo(
  homeClub?: Club | null,
  awayClub?: Club | null,
  standings?: StandingRow[],
  currentWeek = 1
): DerbyInfo | null {
  if (!homeClub || !awayClub) return null;
  const h = normName(homeClub.name);
  const a = normName(awayClub.name);

  for (const [n1, n2, label, tier] of KNOWN_DERBIES) {
    const k1 = normName(n1);
    const k2 = normName(n2);
    const matchDirect =
      (h.includes(k1) || k1.includes(h)) && (a.includes(k2) || k2.includes(a));
    const matchSwap =
      (h.includes(k2) || k2.includes(h)) && (a.includes(k1) || k1.includes(a));
    if (matchDirect || matchSwap) {
      return {
        name: label,
        tier,
        intensity: tier === 'iconic' ? 1.32 : 1.18,
        foulBoost: tier === 'iconic' ? 1.38 : 1.22,
        repReward: tier === 'iconic' ? 2 : 1,
        supportReward: tier === 'iconic' ? 5 : 3,
      };
    }
  }

  // Dynamic Title 6-Pointer / Relegation 6-Pointer in second half of season
  if (standings && standings.length >= 10 && currentWeek >= 12) {
    const hRank = standings.findIndex((s) => s.clubId === homeClub.id) + 1;
    const aRank = standings.findIndex((s) => s.clubId === awayClub.id) + 1;
    if (hRank > 0 && aRank > 0) {
      if (hRank <= 3 && aRank <= 3) {
        return {
          name: 'ĐẠI CHIẾN NGÔI ĐẦU (TRẬN CẦU 6 ĐIỂM)',
          tier: 'title_clash',
          intensity: 1.24,
          foulBoost: 1.22,
          repReward: 2,
          supportReward: 4,
        };
      }
      if (hRank > standings.length - 4 && aRank > standings.length - 4) {
        return {
          name: 'CHUNG KẾT NGƯỢC TRỤ HẠNG',
          tier: 'relegation_six_pointer',
          intensity: 1.2,
          foulBoost: 1.28,
          repReward: 1,
          supportReward: 4,
        };
      }
    }
  }

  return null;
}

export function buildPressConferencePrompt(
  userClub: Club,
  oppClub: Club,
  derby: DerbyInfo | null,
  isHome: boolean,
  compLabel: string
): { question: string; options: PressOption[] } {
  const venue = isHome ? `sân nhà ${userClub.stadiumName}` : `sân khách của ${oppClub.name}`;
  const question = derby
    ? `Trước thềm ${derby.name} rực lửa trên ${venue} (${compLabel}), giới truyền thông đang đặt câu hỏi về tâm thế của ${userClub.name}. Ông muốn gửi thông điệp gì tới học trò và đối thủ?`
    : `Cuối tuần này ${userClub.name} sẽ chạm trán ${oppClub.name} tại ${venue} (${compLabel}). Ông đánh giá thế nào về cơ hội giành trọn điểm số của đội nhà?`;

  const options: PressOption[] = [
    {
      id: 'confident',
      label: 'Tự tin áp đảo',
      quote: `"Chúng tôi biết rõ sức mạnh của ${userClub.name}. Toàn đội sẽ nhập cuộc chủ động và áp đặt lối chơi ngay từ phút đầu!"`,
      effectSummary: '+1.6 phong độ tấn công • +4 tinh thần toàn đội • (Nếu thua bị trừ uy tín nhẹ)',
      userBonusDelta: 1.6,
      oppBonusDelta: 0.3,
      moraleDelta: 4,
      foulBoost: 1.05,
      repDeltaOnWin: 1,
    },
    {
      id: 'humble',
      label: 'Khiêm tốn & Kỷ luật',
      quote: `"${oppClub.name} là đối thủ rất đáng tôn trọng. Chìa khóa của chúng tôi là giữ cự ly đội hình thật kín kẽ và tuân thủ tuyệt đối chiến thuật."`,
      effectSummary: '+1.1 ổn định chiến thuật • Không kích động đối thủ • Giảm rủi ro thẻ phạt',
      userBonusDelta: 1.1,
      oppBonusDelta: 0,
      moraleDelta: 2,
      foulBoost: 0.92,
      repDeltaOnWin: 0,
    },
    {
      id: 'mind_games',
      label: 'Đòn tâm lý (Mind Games)',
      quote: `"Áp lực đang đè nặng lên ${oppClub.name}, không phải chúng tôi. Hãy xem hàng thủ của họ chịu nhiệt được bao lâu trước sức ép trận đấu này!"`,
      effectSummary: '-1.3 sự bình tĩnh đối thủ • Tăng độ căng & thẻ phạt đôi bên • +2 uy tín nếu thắng',
      userBonusDelta: 0.7,
      oppBonusDelta: -1.3,
      moraleDelta: 3,
      foulBoost: 1.2,
      repDeltaOnWin: 2,
    },
    {
      id: 'rally_fans',
      label: isHome ? 'Kêu gọi chảo lửa khán đài' : 'Đoàn kết sân khách',
      quote: isHome
        ? `"Tôi muốn các khán đài ${userClub.stadiumName} biến thành chảo lửa thực sự. Người hâm mộ sẽ là cầu thủ thứ 12 của chúng tôi!"`
        : `"Dù đá sân khách, tinh thần đoàn kết của phòng thay đồ sẽ giúp chúng tôi đứng vững trước mọi sức ép!"`,
      effectSummary: isHome
        ? '+1.9 lợi thế sân nhà • +5 tinh thần & ủng hộ phòng thay đồ'
        : '+1.3 bản lĩnh sân khách • +4 tinh thần phòng thay đồ',
      userBonusDelta: isHome ? 1.9 : 1.3,
      oppBonusDelta: isHome ? -0.4 : 0,
      moraleDelta: isHome ? 5 : 4,
      foulBoost: 1.04,
      repDeltaOnWin: 1,
    },
  ];

  return { question, options };
}
