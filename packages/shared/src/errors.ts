export const ERROR_CODES = [
  'INCOMPLETE',
  'INVALID',
  'EXPIRED',
  'LOCKED',
  'SMS_PROVIDER_NOT_CONFIGURED',
  'ITEM_LOCKED',
  'EXPIRED_SUBMISSION',
  'DUPLICATE_SUBMISSION',
  'INSUFFICIENT_ENERGY',
  'INSUFFICIENT_COINS',
  'DAILY_LIMIT_REACHED',
  'ACCOUNT_CONFLICT'
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class GameApiError extends Error {
  readonly code: ErrorCode | 'COOLDOWN_ACTIVE' | 'UNAUTHORIZED' | 'NOT_FOUND' | 'INTERNAL';
  readonly status: number;

  constructor(
    code: ErrorCode | 'COOLDOWN_ACTIVE' | 'UNAUTHORIZED' | 'NOT_FOUND' | 'INTERNAL',
    message: string,
    status: number
  ) {
    super(message);
    this.name = 'GameApiError';
    this.code = code;
    this.status = status;
  }
}
