export function formatMoney(eur: number): string {
  if (!Number.isFinite(eur)) return '€0';
  if (Math.abs(eur) >= 1_000_000) return `€${(eur / 1_000_000).toFixed(1)}M`;
  return `€${Math.round(eur / 1000)}K`;
}

export function formatWage(weeklyEur: number): string {
  if (!Number.isFinite(weeklyEur)) return '€0/tuần';
  if (weeklyEur >= 1000) return `€${Math.round(weeklyEur / 1000)}K/tuần`;
  return `€${Math.round(weeklyEur)}/tuần`;
}

export function formatSeasonLabel(seasonYear: number): string {
  return `${seasonYear}/${String(seasonYear + 1).slice(-2)}`;
}
