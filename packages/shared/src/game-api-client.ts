import type {
  AlertDTO,
  AnswerSubmissionDTO,
  AvatarLoadout,
  ClientQuestionDTO,
  EconomyDTO
} from './contracts.ts';
import type { AvatarItem } from './avatar.ts';

export interface LobbySnapshot {
  economy: EconomyDTO;
  activeTurns: Array<{
    id: string;
    opponentName: string;
    needsPlayerAction: boolean;
    status?: MatchStatus;
    mode?: MatchMode;
    categoryId?: string;
    roundNumber?: number;
  }>;
  inbox: AlertDTO[];
}

export interface AnswerResultDTO {
  ok: true;
  code: 'ACCEPTED';
  isCorrect: boolean;
  scoreDelta: number;
  revealedCorrectOptionId: string;
  explanation: Record<string, string>;
  playerScore?: number;
  opponentScore?: number;
  roundNumber?: number;
  totalRounds?: number;
  nextQuestion?: ClientQuestionDTO;
  matchStatus?: MatchStatus;
  result?: MatchResultDTO;
}

export type MatchMode = 'ranked' | 'practice' | 'friend';
export type MatchStatus = 'waiting' | 'active' | 'completed' | 'cancelled';
export type LifelineType = 'fifty' | 'extra_time' | 'skip';

export interface CreateMatchDTO {
  mode: MatchMode;
  categoryId: string;
  opponentId?: string;
}

export interface MatchResultDTO {
  matchId: string;
  mode: MatchMode;
  winner: 'player' | 'opponent' | 'draw';
  playerScore: number;
  opponentScore: number;
  xpDelta: number;
  coinDelta: number;
  ranked: boolean;
  rounds: Array<{ roundNumber: number; playerScore: number; opponentScore: number }>;
}

export interface MatchDTO {
  id: string;
  mode: MatchMode;
  status: MatchStatus;
  categoryId: string;
  roundNumber: number;
  totalRounds: number;
  playerScore: number;
  opponentScore: number;
  opponentName?: string;
  inviteCode?: string;
  waitingForOpponent?: boolean;
  answeredCurrentRound?: boolean;
  usedLifelines?: LifelineType[];
  disabledOptionIds?: string[];
  question?: ClientQuestionDTO;
  rounds?: MatchResultDTO['rounds'];
  result?: MatchResultDTO;
}

export interface AvatarStateDTO {
  items: AvatarItem[];
  equipped: AvatarLoadout;
}

export interface PlayerProfileDTO {
  playerId: string;
  wins: number;
  losses: number;
  winRate: number;
  xp: number;
  level: number;
  categoryAccuracy: Record<string, number>;
}

export interface LifelineDTO {
  type: LifelineType;
  roundId: string;
}

export interface OtpChallengeDTO {
  challengeId: string;
  expiresAtMs: number;
  resendAvailableAtMs: number;
  mockCode?: string;
}

export interface GameApiClient {
  getLobby(etag?: string): Promise<{ snapshot?: LobbySnapshot; etag?: string; notModified?: boolean }>;
  getProfile(): Promise<PlayerProfileDTO>;
  createMatch(input: CreateMatchDTO, idempotencyKey: string): Promise<MatchDTO>;
  getMatch(matchId: string): Promise<MatchDTO>;
  joinMatch(matchId: string, idempotencyKey: string): Promise<MatchDTO>;
  submitMatchAnswer(matchId: string, submission: AnswerSubmissionDTO): Promise<AnswerResultDTO>;
  useLifeline(matchId: string, input: LifelineDTO, idempotencyKey: string): Promise<{
    question?: ClientQuestionDTO;
    disabledOptionIds?: string[];
    usedLifelines?: LifelineType[];
    match?: MatchDTO;
  }>;
  sendReaction(matchId: string, reaction: string, idempotencyKey: string): Promise<{ accepted: true }>;
  getAvatarState(): Promise<AvatarStateDTO>;
  purchaseAvatarItem(itemId: string, idempotencyKey: string): Promise<{ itemId: string; coins: number }>;
  startDuel(idempotencyKey: string): Promise<ClientQuestionDTO>;
  submitAnswer(submission: AnswerSubmissionDTO): Promise<AnswerResultDTO>;
  saveAvatar(loadout: AvatarLoadout): Promise<void>;
  sendEmailOtp(target: string): Promise<OtpChallengeDTO>;
  verifyOtp(challengeId: string, target: string, code: string): Promise<void>;
  linkEmail(challengeId: string, target: string, code: string): Promise<void>;
  sendSmsOtp(target: string): Promise<void>;
}
