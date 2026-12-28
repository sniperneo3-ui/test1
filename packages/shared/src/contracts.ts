import { z } from 'zod';
import type { ErrorCode } from './errors.ts';

export const STITCH_SLOTS = [
  'lobby-shell',
  'lobby-topbar',
  'lobby-currencies',
  'lobby-hero-cta',
  'lobby-active-turns',
  'lobby-bottom-nav'
] as const;

export const AvatarLayerSchema = z.enum([
  'frame',
  'hairStyle',
  'hairColor',
  'eyeColor',
  'mouth',
  'hat'
]);
export type AvatarLayer = z.infer<typeof AvatarLayerSchema>;

export const AvatarLoadoutSchema = z.object({
  frame: z.string().min(1),
  hairStyle: z.string().min(1),
  hairColor: z.string().min(1),
  eyeColor: z.string().min(1),
  mouth: z.string().min(1),
  hat: z.string().min(1)
}).strict();
export type AvatarLoadout = z.infer<typeof AvatarLoadoutSchema>;

export const ClientQuestionSchema = z.object({
  roundId: z.string().min(1),
  matchId: z.string().min(1).optional(),
  roundNumber: z.number().int().positive().optional(),
  categoryId: z.string().min(1).optional(),
  questionId: z.string().min(1),
  text: z.record(z.string(), z.string()),
  options: z.array(z.object({
    id: z.string().min(1),
    label: z.record(z.string(), z.string())
  })),
  deadlineAtMs: z.number().int(),
  durationMs: z.number().int().positive()
}).strict();
export type ClientQuestionDTO = z.infer<typeof ClientQuestionSchema>;

export const AnswerSubmissionSchema = z.object({
  roundId: z.string().min(1),
  questionId: z.string().min(1),
  selectedOptionId: z.string().min(1)
});
export type AnswerSubmissionDTO = z.infer<typeof AnswerSubmissionSchema>;

export interface ApiErrorDTO {
  ok: false;
  code: ErrorCode | 'COOLDOWN_ACTIVE' | 'UNAUTHORIZED' | 'NOT_FOUND' | 'INTERNAL';
  message: string;
}

export interface HealthDTO {
  ok: true;
  db: 'ok' | 'error';
  serverTimeUtc: string;
}

export interface EconomyDTO {
  coins: number;
  energy: number;
  maxEnergy: number;
  xp?: number;
  level?: number;
  matchesUsedToday: number;
  dailyLimit: number;
}

export interface AlertDTO {
  id: string;
  type: 'opponent_turn_completed' | 'friend_invite' | 'match_finished' | 'daily_limit_reset';
  createdAtMs: number;
  read: boolean;
}
