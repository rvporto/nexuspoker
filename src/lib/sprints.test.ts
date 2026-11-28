import { describe, expect, it } from "vitest";
import { getSeasonSprintWinners, type SprintGame, type SprintParticipation } from "./sprints";

const games: SprintGame[] = [
  { id: "a", date: "2026-01-01", season_year: 2026 },
  { id: "b", date: "2026-01-02", season_year: 2026 },
  { id: "c", date: "2026-01-03", season_year: 2026 },
];

const participations: SprintParticipation[] = [
  { game_id: "a", user_id: "ana", player_nickname: "Ana", ranking_points: 20, profit_loss: 100, is_winner: true },
  { game_id: "b", user_id: "ana", player_nickname: "Ana", ranking_points: 20, profit_loss: 100, is_winner: true },
  { game_id: "c", user_id: "ana", player_nickname: "Ana", ranking_points: 0, profit_loss: -50, is_winner: false },
  { game_id: "a", user_id: "bruno", player_nickname: "Bruno", ranking_points: 30, profit_loss: 80, is_winner: false },
  { game_id: "b", user_id: "bruno", player_nickname: "Bruno", ranking_points: 10, profit_loss: 80, is_winner: false },
  { game_id: "c", user_id: "bruno", player_nickname: "Bruno", ranking_points: 0, profit_loss: -20, is_winner: false },
];

describe("encerramento de Sprint", () => {
  it("não declara vencedor de um Sprint incompleto enquanto a temporada está aberta", () => {
    expect(getSeasonSprintWinners(games, participations)).toEqual([]);
  });

  it("declara o vencedor do Sprint incompleto quando a temporada é encerrada", () => {
    const winners = getSeasonSprintWinners(games, participations, new Set([2026]));
    expect(winners).toHaveLength(1);
    expect(winners[0]).toMatchObject({
      seasonYear: 2026,
      sprintNumber: 1,
      partial: true,
      winner: { player_ref_id: "ana", points: 40, wins: 2 },
    });
  });

  it("desempata os pontos pelo maior número de vitórias em torneios", () => {
    const tied: SprintParticipation[] = [
      { game_id: "a", user_id: "ana", player_nickname: "Ana", ranking_points: 40, profit_loss: 10, is_winner: true },
      { game_id: "a", user_id: "bruno", player_nickname: "Bruno", ranking_points: 40, profit_loss: 999, is_winner: false },
    ];
    const winners = getSeasonSprintWinners([games[0]], tied, new Set([2026]));
    expect(winners[0].winner.player_ref_id).toBe("ana");
  });

  it("não cria Sprints para temporadas anteriores a 2026", () => {
    const oldGames = games.map((game) => ({ ...game, season_year: 2025 }));
    expect(getSeasonSprintWinners(oldGames, participations, new Set([2025]))).toEqual([]);
  });
});
