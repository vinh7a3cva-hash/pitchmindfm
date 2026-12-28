import type {
  Club,
  NewsItem,
  Player,
  PositionGroup,
  YouthAcademyPlayer,
} from '../types/game';

const FIRST_NAMES_BY_REGION: Record<string, string[]> = {
  England: ['Oliver', 'Jack', 'Harry', 'George', 'Leo', 'Ethan', 'Alfie', 'Jude', 'Callum', 'Finley', 'Jayden', 'Toby'],
  Spain: ['Hugo', 'Mateo', 'Lucas', 'Martín', 'Daniel', 'Pablo', 'Alejandro', 'Álvaro', 'Iker', 'Marc', 'Adrián', 'Gael'],
  Germany: ['Lukas', 'Noah', 'Leon', 'Finn', 'Elias', 'Jonas', 'Felix', 'Maximilian', 'Julian', 'Tim', 'Nico', 'Moritz'],
  Italy: ['Lorenzo', 'Mattia', 'Francesco', 'Alessandro', 'Gabriele', 'Riccardo', 'Tommaso', 'Edoardo', 'Niccolò', 'Simone'],
  France: ['Léo', 'Gabriel', 'Raphaël', 'Louis', 'Lucas', 'Adam', 'Hugo', 'Théo', 'Enzo', 'Sacha', 'Mathis', 'Yanis'],
  Portugal: ['João', 'Martim', 'Rodrigo', 'Santiago', 'Tomás', 'Afonso', 'Duarte', 'Diogo', 'Gonçalo', 'Tiago'],
  Netherlands: ['Daan', 'Sem', 'Milan', 'Levi', 'Luuk', 'Bram', 'Jesse', 'Thijs', 'Stijn', 'Sander'],
  Brazil: ['Gabriel', 'Lucas', 'Matheus', 'Pedro', 'Rafael', 'Vinícius', 'Cauã', 'Enzo', 'Kauã', 'Breno'],
  Argentina: ['Thiago', 'Bautista', 'Valentino', 'Benjamín', 'Santino', 'Mateo', 'Julián', 'Franco', 'Lautaro'],
  International: ['Liam', 'Noah', 'Amadou', 'Kofi', 'Youssef', 'Kenji', 'Min-Jae', 'Luka', 'Nikola', 'Emil'],
};

const LAST_NAMES_BY_REGION: Record<string, string[]> = {
  England: ['Smith', 'Taylor', 'Wright', 'Walker', 'Edwards', 'Harrison', 'Bennett', 'Brooks', 'Palmer', 'Mitchell', 'Clarke', 'Foster'],
  Spain: ['García', 'Martínez', 'López', 'Sánchez', 'Ruiz', 'Navarro', 'Torres', 'Vargas', 'Molina', 'Castro', 'Ortega', 'Delgado'],
  Germany: ['Müller', 'Weber', 'Schneider', 'Fischer', 'Wagner', 'Becker', 'Hoffmann', 'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein'],
  Italy: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Conti', 'Moretti'],
  France: ['Martin', 'Bernard', 'Dubois', 'Moreau', 'Laurent', 'Simon', 'Lefebvre', 'Roux', 'Fournier', 'Mercier', 'Diallo', 'Camara'],
  Portugal: ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Sousa', 'Fernandes', 'Almeida'],
  Netherlands: ['de Jong', 'Jansen', 'de Vries', 'van Dijk', 'Bakker', 'Visser', 'Smit', 'Meijer', 'de Boer', 'Mulder'],
  Brazil: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Ferreira', 'Almeida', 'Nascimento', 'Barbosa'],
  Argentina: ['González', 'Rodríguez', 'Fernández', 'Gómez', 'Díaz', 'Álvarez', 'Romero', 'Sosa', 'Ruiz', 'Medina'],
  International: ['Traoré', 'Kone', 'Diop', 'Tanaka', 'Sato', 'Kovačević', 'Petrović', 'Lindqvist', 'Sorensen', 'Haddad'],
};

const POS_POOL: { position: string; group: PositionGroup; sec: string[] }[] = [
  { position: 'GK', group: 'GK', sec: [] },
  { position: 'CB', group: 'DEF', sec: ['CDM'] },
  { position: 'LB', group: 'DEF', sec: ['LW'] },
  { position: 'RB', group: 'DEF', sec: ['RW'] },
  { position: 'CDM', group: 'DM', sec: ['CM', 'CB'] },
  { position: 'CM', group: 'CM', sec: ['CDM', 'CAM'] },
  { position: 'CAM', group: 'AM', sec: ['CM', 'RW'] },
  { position: 'LW', group: 'W', sec: ['RW', 'ST'] },
  { position: 'RW', group: 'W', sec: ['LW', 'CAM'] },
  { position: 'ST', group: 'ST', sec: ['LW'] },
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function resolveRegion(country: string): string {
  const c = (country || '').toLowerCase();
  if (c.includes('england') || c.includes('uk')) return 'England';
  if (c.includes('spain')) return 'Spain';
  if (c.includes('germany')) return 'Germany';
  if (c.includes('italy')) return 'Italy';
  if (c.includes('france')) return 'France';
  if (c.includes('portugal')) return 'Portugal';
  if (c.includes('netherland')) return 'Netherlands';
  if (c.includes('brazil')) return 'Brazil';
  if (c.includes('argentina')) return 'Argentina';
  return 'International';
}

/**
 * Generates a realistic Youth Academy intake batch (4-6 prospects aged 15-18)
 * scaled by the club's Youth Academy facility level (1..5 stars).
 */
export function generateYouthIntakeBatch(
  club: Club,
  youthLevel: number,
  week: number,
  count = 5
): YouthAcademyPlayer[] {
  const homeRegion = resolveRegion(club.country);
  const altRegions = Object.keys(FIRST_NAMES_BY_REGION);
  const out: YouthAcademyPlayer[] = [];

  for (let i = 0; i < count; i++) {
    // 70% local academy talent, 30% international scouting academy recruit
    const region = Math.random() < 0.7 ? homeRegion : pick(altRegions);
    const first = pick(FIRST_NAMES_BY_REGION[region] ?? FIRST_NAMES_BY_REGION.International);
    const last = pick(LAST_NAMES_BY_REGION[region] ?? LAST_NAMES_BY_REGION.International);
    const posDef = pick(POS_POOL);
    const age = 15 + Math.floor(Math.random() * 4); // 15..18

    // Higher youthLevel => higher CA floor & higher wonderkid PA probability!
    const isWonderkid = Math.random() < 0.1 + youthLevel * 0.055;
    const baseCa = 54 + youthLevel * 2 + (age - 15) * 2 + Math.floor(Math.random() * 5);
    const ca = Math.max(52, Math.min(71, baseCa + (isWonderkid ? 3 : 0)));

    const paFloor = 74 + youthLevel * 2;
    const pa = isWonderkid
      ? Math.min(96, Math.max(87, 86 + Math.floor(Math.random() * (6 + youthLevel))))
      : Math.min(89, Math.max(ca + 10, paFloor + Math.floor(Math.random() * 10)));

    const potentialStars = pa >= 90 ? 5 : pa >= 83 ? 4 : 3;
    const heightCm =
      posDef.group === 'GK' || posDef.position === 'CB'
        ? 182 + Math.floor(Math.random() * 13)
        : 170 + Math.floor(Math.random() * 16);

    out.push({
      id: `ya_${club.id}_${week}_${Date.now()}_${i}`,
      name: `${first} ${last}`,
      nation: region === 'International' ? pick(['Nigeria', 'Morocco', 'Japan', 'South Korea', 'Croatia', 'Senegal', 'Colombia']) : region,
      age,
      position: posDef.position,
      positionGroup: posDef.group,
      secondaryPositions: posDef.sec.length > 0 && Math.random() < 0.55 ? [posDef.sec[0]] : [],
      preferredFoot: Math.random() < 0.25 ? 'Left' : 'Right',
      heightCm,
      weightKg: Math.round(heightCm - 107 + (Math.random() - 0.5) * 8),
      ca,
      pa,
      potentialStars,
      growthXp: Math.floor(Math.random() * 25),
      levelsGained: 0,
      trainingFocus: 'balanced',
      mentorPlayerId: null,
      joinedWeek: week,
    });
  }

  return out.sort((a, b) => b.pa - a.pa || b.ca - a.ca);
}

/**
 * Runs weekly Youth Academy training:
 * - Advances each academy trainee's growthXp based on youthLevel, mentoring & focus.
 * - Levels up CA (+1) when growthXp reaches 100 (up to PA).
 */
export function processWeeklyAcademyTraining(
  week: number,
  academyPlayers: YouthAcademyPlayer[],
  playersById: Record<string, Player>,
  youthLevel: number
): { updatedAcademy: YouthAcademyPlayer[]; news: NewsItem[] } {
  const news: NewsItem[] = [];
  const updatedAcademy = academyPlayers.map((yp) => {
    const next = { ...yp };
    if (next.ca >= next.pa) return next;

    const mentor = next.mentorPlayerId ? playersById[next.mentorPlayerId] : undefined;
    const mentorBonus = mentor ? 1.42 : 1.0;
    const baseXp = (13 + youthLevel * 3.2 + (next.potentialStars >= 5 ? 3 : 0)) * mentorBonus;
    next.growthXp += Math.round(baseXp);

    if (next.growthXp >= 100) {
      next.growthXp -= 100;
      next.ca = Math.min(next.pa, next.ca + 1);
      next.levelsGained += 1;
      if (next.levelsGained === 1 || next.ca % 3 === 0) {
        news.push({
          id: `news_ya_lvl_${week}_${next.id}`,
          week,
          title: `Học viện Trẻ tỏa sáng: ${next.name} (${next.age}t) tăng CA → ${next.ca}!`,
          body: `Tài năng trẻ ${next.name} (${next.position}, tiềm năng ${next.potentialStars}★${mentor ? `, được ${mentor.name} kèm cặp` : ''}) đang tiến bộ vượt bậc tại học viện và có thể sẵn sàng lên đội một!`,
          category: 'tactics',
        });
      }
    }
    return next;
  });

  return { updatedAcademy, news };
}

/**
 * Converts a Youth Academy graduate into a full First-Team Player object!
 */
export function convertAcademyToSeniorPlayer(
  yp: YouthAcademyPlayer,
  club: Club,
  seasonYear: number,
  mentor?: Player
): Player {
  const clamp = (v: number) => Math.max(25, Math.min(96, Math.round(v)));
  const b = yp.ca - 1;
  const isGk = yp.positionGroup === 'GK';
  const isDef = yp.positionGroup === 'DEF';
  const isDm = yp.positionGroup === 'DM';
  const isMid = yp.positionGroup === 'CM' || yp.positionGroup === 'AM';
  const isWing = yp.positionGroup === 'W';
  const isSt = yp.positionGroup === 'ST';

  const techBonus = yp.trainingFocus === 'technical' ? 4 : 0;
  const physBonus = yp.trainingFocus === 'physical' ? 4 : 0;
  const mentBonus = yp.trainingFocus === 'mental' ? 4 : 0;

  const inheritedTraits: string[] = [];
  if (mentor && mentor.traits.length > 0) {
    inheritedTraits.push(mentor.traits[0]);
  }

  const marketValueEur = Math.max(
    600_000,
    Math.round(((yp.ca - 48) * 260_000 + Math.max(0, yp.pa - 78) * 950_000) / 100_000) * 100_000
  );
  const weeklyWageEur = Math.max(2500, Math.round((yp.ca - 48) * 350));

  return {
    id: `pl_${yp.id}`,
    name: yp.name,
    clubId: club.id,
    clubName: club.name,
    leagueId: club.leagueId,
    nation: yp.nation,
    age: Math.max(16, yp.age),
    position: yp.position,
    positionGroup: yp.positionGroup,
    secondaryPositions: [...yp.secondaryPositions],
    preferredFoot: yp.preferredFoot === 'Left' ? 'left' : 'right',
    weakFoot: 3,
    skillMoves: isWing || isMid ? 3 : 2,
    heightCm: yp.heightCm,
    weightKg: yp.weightKg,
    ca: yp.ca,
    pa: yp.pa,
    marketValueEur,
    releaseClauseEur: Math.round(marketValueEur * 2.2),
    weeklyWageEur,
    contractUntilYear: seasonYear + 4,
    traits: inheritedTraits,
    setPieceRoles: {
      isCaptain: false,
      penaltyTaker: false,
      cornerLeft: false,
      cornerRight: false,
      fkShort: false,
      fkLong: false,
    },
    agentName: 'Academy Representation',
    internationalCaps: 0,
    hierarchyTier: 'other',
    stamina: 100,
    morale: 86,
    yellowCards: 0,
    redCards: 0,
    suspendedMatches: 0,
    injuredWeeks: 0,
    goals: 0,
    assists: 0,
    appearances: 0,
    recentRatings: [],
    attributes: {
      technical: {
        crossing: clamp(b + techBonus + (isWing ? 8 : isGk ? -35 : -2)),
        finishing: clamp(b + techBonus + (isSt ? 9 : isWing ? 4 : isDef ? -16 : isGk ? -40 : -3)),
        heading: clamp(b + (isDef || isSt ? 7 : isGk ? -28 : -5)),
        shortPassing: clamp(b + techBonus + (isMid || isDm ? 7 : isGk ? -22 : 2)),
        volleys: clamp(b + techBonus + (isSt || isWing ? 4 : -10)),
        dribbling: clamp(b + techBonus + (isWing || isMid ? 7 : isSt ? 4 : isDef ? -8 : isGk ? -38 : 0)),
        curve: clamp(b + techBonus + (isWing || isMid ? 4 : -8)),
        freeKick: clamp(b + techBonus - 6),
        longPassing: clamp(b + techBonus + (isMid || isDm ? 6 : -8)),
        firstTouch: clamp(b + techBonus + (isMid || isWing || isSt ? 6 : -2)),
        shotPower: clamp(b + physBonus + (isSt ? 7 : 0)),
        longShots: clamp(b + techBonus + (isMid || isWing || isSt ? 3 : -12)),
        standingTackle: clamp(b + (isDef || isDm ? 9 : isMid ? 1 : -22)),
        slidingTackle: clamp(b + (isDef || isDm ? 7 : isMid ? -2 : -24)),
        penalties: clamp(b + (isSt ? 6 : -8)),
      },
      mental: {
        aggression: clamp(b + mentBonus + (isDef || isDm ? 5 : 0)),
        interceptions: clamp(b + mentBonus + (isDef || isDm ? 8 : isMid ? 3 : -18)),
        offTheBall: clamp(b + mentBonus + (isSt || isWing ? 8 : isMid ? 4 : -12)),
        vision: clamp(b + mentBonus + (isMid ? 7 : isWing || isDm ? 3 : -10)),
        reactions: clamp(b + mentBonus + 3),
        composure: clamp(b + mentBonus + 2),
        positioning: clamp(b + mentBonus + (isDef || isDm || isGk ? 6 : -3)),
        workRate: clamp(b + mentBonus + 5),
        teamwork: clamp(b + mentBonus + 4),
        concentration: clamp(b + mentBonus + 2),
        leadership: clamp(b + mentBonus - 4),
      },
      physical: {
        acceleration: clamp(b + physBonus + (isWing ? 11 : isSt ? 7 : isGk ? -20 : 4)),
        pace: clamp(b + physBonus + (isWing ? 11 : isSt ? 7 : isGk ? -22 : 4)),
        agility: clamp(b + physBonus + (isWing || isMid ? 8 : 2)),
        balance: clamp(b + physBonus + 4),
        jumpingReach: clamp(b + physBonus + (isDef || isSt || isGk ? 7 : -2)),
        stamina: clamp(b + physBonus + (isGk ? -20 : 6)),
        strength: clamp(b + physBonus + (isDef || isSt || isDm ? 5 : -4)),
      },
      goalkeeping: {
        diving: clamp(isGk ? b + 7 : 12),
        handling: clamp(isGk ? b + 5 : 12),
        kicking: clamp(isGk ? b + 4 : 14),
        positioning: clamp(isGk ? b + 5 : 12),
        reflexes: clamp(isGk ? b + 8 : 12),
      },
    },
    hiddenAttributes: {
      matchAttitude: Math.min(20, 13 + (mentor ? 2 : 0) + Math.floor(Math.random() * 5)),
      trainingAttitude: Math.min(20, 14 + (mentor ? 2 : 0) + Math.floor(Math.random() * 5)),
      dressingRoomTemperament: 13 + Math.floor(Math.random() * 6),
      tacticalObedience: 13 + Math.floor(Math.random() * 6),
      injuryProneness: 5 + Math.floor(Math.random() * 7),
      loyalty: 15 + Math.floor(Math.random() * 5), // Academy graduates are super loyal!
    },
  };
}
