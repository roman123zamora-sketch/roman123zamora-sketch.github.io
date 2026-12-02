export const startingElo = 400;
export const matchSeason = 1;

export function resetPreviousSeason(profile) {
  if (profile?.matchSeason === matchSeason) return profile;
  const { league, leaguePoints, ...previous } = profile ?? {};
  return {
    ...previous, matchSeason, chessElo: startingElo, fourElo: startingElo,
    history: [], ranked: {}, allTimeCaptures: 0, captureStatsVersion: 1
  };
}
