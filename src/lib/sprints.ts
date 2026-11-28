export const SPRINT_SIZE = 5;
export const SPRINT_MIN_SEASON = 2026;

export type SprintGame = {
  id: string;
  date: string;
  season_year: number;
};

export type SprintParticipation = {
  game_id: string;
  user_id?: string | null;
  temp_player_id?: string | null;
  player_nickname: string;
  ranking_points?: number | null;
  profit_loss?: number | null;
  is_winner?: boolean | null;
};

export type SprintStanding = {
  key: string;
  player_type: "user" | "temp";
  player_ref_id: string;
  nickname: string;
  points: number;
  profit: number;
  wins: number;
  games_in_sprint: number;
};

export type SprintWinner = {
  seasonYear: number;
  sprintNumber: number;
  partial: boolean;
  winner: SprintStanding;
};

/** Classifica um Sprint por pontos, vitórias em torneios e lucro. */
export function getSprintStandings(
  participations: SprintParticipation[],
  sprintGameIds: Set<string>,
): SprintStanding[] {
  const totals = new Map<string, SprintStanding>();

  participations.forEach((participation) => {
    if (!sprintGameIds.has(participation.game_id)) return;
    const isUser = !!participation.user_id;
    const refId = participation.user_id ?? participation.temp_player_id;
    if (!refId) return;
    const key = `${isUser ? "user" : "temp"}:${refId}`;
    const current = totals.get(key) ?? {
      key,
      player_type: isUser ? "user" : "temp",
      player_ref_id: refId,
      nickname: participation.player_nickname,
      points: 0,
      profit: 0,
      wins: 0,
      games_in_sprint: 0,
    };
    current.points += Number(participation.ranking_points ?? 0);
    current.profit += Number(participation.profit_loss ?? 0);
    current.wins += participation.is_winner ? 1 : 0;
    current.games_in_sprint += 1;
    totals.set(key, current);
  });

  return Array.from(totals.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.profit !== a.profit) return b.profit - a.profit;
    return a.nickname.localeCompare(b.nickname, "pt-BR");
  });
}

/**
 * Calcula os vencedores de todos os Sprints elegíveis.
 * Sprints completos sempre contam; o último Sprint incompleto só conta
 * quando sua temporada consta como encerrada.
 */
export function getSeasonSprintWinners(
  games: SprintGame[],
  participations: SprintParticipation[],
  closedYears: Set<number> | number[] = new Set<number>(),
): SprintWinner[] {
  const closed = closedYears instanceof Set ? closedYears : new Set(closedYears);
  const seasons = Array.from(
    new Set(
      games
        .map((game) => game.season_year)
        .filter((year) => year >= SPRINT_MIN_SEASON),
    ),
  ).sort((a, b) => a - b);
  const winners: SprintWinner[] = [];

  seasons.forEach((seasonYear) => {
    const seasonGames = games
      .filter((game) => game.season_year === seasonYear)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const isClosed = closed.has(seasonYear);
    const sprintCount = isClosed
      ? Math.ceil(seasonGames.length / SPRINT_SIZE)
      : Math.floor(seasonGames.length / SPRINT_SIZE);

    for (let index = 0; index < sprintCount; index += 1) {
      const start = index * SPRINT_SIZE;
      const sprintGames = seasonGames.slice(start, start + SPRINT_SIZE);
      const standings = getSprintStandings(
        participations,
        new Set(sprintGames.map((game) => game.id)),
      );
      if (!standings[0]) continue;
      winners.push({
        seasonYear,
        sprintNumber: index + 1,
        partial: sprintGames.length < SPRINT_SIZE,
        winner: standings[0],
      });
    }
  });

  return winners;
}
