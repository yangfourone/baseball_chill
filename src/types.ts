/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type BattingResult = 'H' | '2H' | 'HR' | 'K' | 'O' | null;

export interface Player {
  id: string;
  name: string;
}

export interface Team {
  id: string;
  name: string;
  color: string;
  players: Player[];
}

export interface InningBases {
  base1: boolean;
  base2: boolean;
  base3: boolean;
}

export interface MatchStat {
  inningBatting: [BattingResult, BattingResult, BattingResult]; // 3 innings
  assists: number; // 阻殺
  catches: number; // 接殺
}

export interface Match {
  id: string;
  teamAId: string; // Visitor (客隊)
  teamBId: string; // Home (主隊)
  scoreA: number;
  scoreB: number;
  currentInning: number; // 1, 2, 3
  isBottom: boolean; // false: Top (上半), true: Bottom (下半)
  isFinal?: boolean; // Indicates if the match is officially finalized
  // Residual bases for innings 1 and 2
  teamABases: [InningBases, InningBases]; 
  teamBBases: [InningBases, InningBases];
  // Stats for all players IN THIS MATCH
  stats: Record<string, MatchStat>;
}

export interface AppState {
  version: number;
  teams: Team[];
  matches: Match[];
  currentMatchId: string | null;
  config: {
    teamCount: number;
    playerCount: number;
  };
}
