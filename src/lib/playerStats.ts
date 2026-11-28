import { supabase } from "@/integrations/supabase/client";
import { getSeasonSprintWinners, SPRINT_MIN_SEASON } from "@/lib/sprints";

export type PlayerHistoryItem = {
  game_id: string;
  game_name: string;
  game_type: "tournament" | "cash";
  date: string;
  season_year: number;
  position: number | null;
  profit_loss: number;
  ranking_points: number;
  ko_points: number;
  is_winner: boolean;
};

export type PlayerStats = {
  games: number;
  wins: number;
  kos: number;
  buyIns: number;
  rebuys: number;
  totalProfit: number;
  totalPoints: number;
  history: PlayerHistoryItem[];
};

const EMPTY: PlayerStats = {
  games: 0, wins: 0, kos: 0, buyIns: 0, rebuys: 0,
  totalProfit: 0, totalPoints: 0, history: [],
};

/**
 * Coleta estatísticas de um jogador (real ou temporário) em uma temporada.
 * Se seasonYear for omitido, considera todas as temporadas.
 */
export async function getPlayerStats(opts: {
  userId?: string | null;
  tempPlayerId?: string | null;
  seasonYear?: number;
}): Promise<PlayerStats> {
  const { userId, tempPlayerId, seasonYear } = opts;
  if (!userId && !tempPlayerId) return EMPTY;

  let q = supabase
    .from("game_participations")
    .select(
      "entries, rebuys, profit_loss, ranking_points, ko_points, position, is_winner, games!inner(id, name, type, date, season_year)",
    );

  if (userId) q = q.eq("user_id", userId);
  if (tempPlayerId) q = q.eq("temp_player_id", tempPlayerId);

  const { data, error } = await q;
  if (error || !data) return EMPTY;

  const filtered = seasonYear
    ? data.filter((r: any) => r.games?.season_year === seasonYear)
    : data;

  const history: PlayerHistoryItem[] = filtered.map((r: any) => ({
    game_id: r.games.id,
    game_name: r.games.name,
    game_type: r.games.type,
    date: r.games.date,
    season_year: r.games.season_year,
    position: r.position,
    profit_loss: Number(r.profit_loss ?? 0),
    ranking_points: Number(r.ranking_points ?? 0),
    ko_points: Number(r.ko_points ?? 0),
    is_winner: !!r.is_winner,
  }));

  history.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return {
    games: filtered.length,
    wins: filtered.filter((r: any) => r.is_winner).length,
    kos: filtered.reduce((s: number, r: any) => s + Number(r.ko_points ?? 0), 0),
    buyIns: filtered.reduce((s: number, r: any) => s + Number(r.entries ?? 0), 0),
    rebuys: filtered.reduce((s: number, r: any) => s + Number(r.rebuys ?? 0), 0),
    totalProfit: filtered.reduce((s: number, r: any) => s + Number(r.profit_loss ?? 0), 0),
    totalPoints: filtered.reduce((s: number, r: any) => s + Number(r.ranking_points ?? 0), 0),
    history,
  };
}

/**
 * Conta pódios em torneios (posição 1, 2 ou 3) ao longo de TODAS as temporadas.
 * Cash games não contam como pódio.
 */
export async function getTournamentPodiumsAllTime(opts: {
  userId?: string | null;
  tempPlayerId?: string | null;
  seasonYear?: number;
}): Promise<number> {
  const { userId, tempPlayerId, seasonYear } = opts;
  if (!userId && !tempPlayerId) return 0;
  let q = supabase
    .from("game_participations")
    .select("position, games!inner(type, season_year)")
    .gte("position", 1)
    .lte("position", 3);
  if (userId) q = q.eq("user_id", userId);
  if (tempPlayerId) q = q.eq("temp_player_id", tempPlayerId);
  const { data } = await q;
  if (!data) return 0;
  return (data as any[]).filter((r) => {
    if (!r.games || r.games.type !== "tournament") return false;
    if (seasonYear && r.games.season_year !== seasonYear) return false;
    return true;
  }).length;
}

export type LifetimeSummary = {
  totalGames: number;
  cashGames: number;
  tournamentGames: number;
  tournamentPodiums: number;
  winsByProfit: number;
  winRatePct: number;
};

/** Resumo agregado (sem dados de lucro), opcionalmente limitado a uma temporada. */
export async function getLifetimeSummary(opts: {
  userId?: string | null;
  tempPlayerId?: string | null;
  seasonYear?: number;
}): Promise<LifetimeSummary> {
  const { userId, tempPlayerId, seasonYear } = opts;
  const empty: LifetimeSummary = {
    totalGames: 0, cashGames: 0, tournamentGames: 0,
    tournamentPodiums: 0, winsByProfit: 0, winRatePct: 0,
  };
  if (!userId && !tempPlayerId) return empty;
  let q = supabase
    .from("game_participations")
    .select("position, profit_loss, games!inner(type, season_year)");
  if (userId) q = q.eq("user_id", userId);
  if (tempPlayerId) q = q.eq("temp_player_id", tempPlayerId);
  if (seasonYear) q = q.eq("games.season_year", seasonYear);
  const { data } = await q;
  if (!data) return empty;
  const rows = data as any[];
  let cash = 0, tour = 0, pod = 0, wins = 0;
  rows.forEach((r) => {
    if (!r.games) return;
    if (r.games.type === "cash") cash++;
    else if (r.games.type === "tournament") {
      tour++;
      if (r.position && r.position >= 1 && r.position <= 3) pod++;
    }
    if (Number(r.profit_loss ?? 0) > 0) wins++;
  });
  const total = rows.length;
  return {
    totalGames: total,
    cashGames: cash,
    tournamentGames: tour,
    tournamentPodiums: pod,
    winsByProfit: wins,
    winRatePct: total > 0 ? Math.round((wins / total) * 100) : 0,
  };
}

/** Temporadas em que o jogador possui ao menos uma partida. */
export async function getPlayerSeasons(opts: {
  userId?: string | null;
  tempPlayerId?: string | null;
}): Promise<number[]> {
  const { userId, tempPlayerId } = opts;
  if (!userId && !tempPlayerId) return [];
  let q = supabase.from("game_participations").select("games!inner(season_year)");
  if (userId) q = q.eq("user_id", userId);
  if (tempPlayerId) q = q.eq("temp_player_id", tempPlayerId);
  const { data } = await q;
  return Array.from(
    new Set((data ?? []).map((row: any) => Number(row.games?.season_year)).filter(Number.isFinite)),
  ).sort((a, b) => b - a);
}

/** Conta Sprints vencidos, inclusive o Sprint parcial de uma temporada encerrada. */
export async function getPlayerSprintsWon(opts: {
  userId?: string | null;
  tempPlayerId?: string | null;
  seasonYear?: number;
}): Promise<number> {
  const { userId, tempPlayerId, seasonYear } = opts;
  if ((!userId && !tempPlayerId) || (seasonYear && seasonYear < SPRINT_MIN_SEASON)) return 0;

  let gamesQuery = supabase
    .from("games")
    .select("id, date, season_year")
    .eq("status", "finished")
    .gte("season_year", SPRINT_MIN_SEASON);
  if (seasonYear) gamesQuery = gamesQuery.eq("season_year", seasonYear);
  const { data: games } = await gamesQuery;
  if (!games?.length) return 0;

  const { data: participations } = await supabase
    .from("game_participations")
    .select("game_id, user_id, temp_player_id, player_nickname, ranking_points, profit_loss, is_winner")
    .in("game_id", games.map((game) => game.id));

  let championsQuery = supabase.from("season_champions").select("season_year");
  if (seasonYear) championsQuery = championsQuery.eq("season_year", seasonYear);
  const { data: champions } = await championsQuery;
  const closedYears = new Set((champions ?? []).map((champion) => champion.season_year));
  const winners = getSeasonSprintWinners(games, participations ?? [], closedYears);

  return winners.filter(({ winner }) =>
    userId
      ? winner.player_type === "user" && winner.player_ref_id === userId
      : winner.player_type === "temp" && winner.player_ref_id === tempPlayerId,
  ).length;
}

/**
 * XP & nível — fórmula provisória combinada com o usuário.
 * XP = total_points da temporada atual.
 * Nível = floor(XP/500)+1.
 */
export function computeXp(totalPointsCurrentSeason: number) {
  const xp = Math.max(0, Math.floor(totalPointsCurrentSeason));
  const level = Math.floor(xp / 500) + 1;
  const xpForNext = level * 500;
  const xpInLevel = xp - (level - 1) * 500;
  const progress = Math.min(100, (xpInLevel / 500) * 100);
  return { xp, level, xpForNext, xpInLevel, progress };
}

export function currentSeason(): number {
  return new Date().getFullYear();
}
