import type { ErrorCode } from './errors.ts';

export const OTP_TTL_MS = 120_000;
export const OTP_RESEND_COOLDOWN_MS = 30_000;
export const OTP_MAX_ATTEMPTS = 5;

export interface OtpSendResult {
  ok: boolean;
  code: 'SENT' | 'COOLDOWN_ACTIVE' | 'SMS_PROVIDER_NOT_CONFIGURED' | 'EMAIL_PROVIDER_NOT_CONFIGURED';
  expiresAtMs?: number;
  resendAvailableAtMs?: number;
}

export interface OtpProvider {
  readonly channel: 'email' | 'sms';
  sendCode(target: string, code: string, nowMs: number): Promise<OtpSendResult>;
}

export class SmsOtpProviderStub implements OtpProvider {
  readonly channel = 'sms' as const;

  async sendCode(_target: string, _code: string, _nowMs: number): Promise<OtpSendResult> {
    return { ok: false, code: 'SMS_PROVIDER_NOT_CONFIGURED' };
  }
}

export type OtpFailureCode = Extract<ErrorCode, 'INCOMPLETE' | 'INVALID' | 'EXPIRED' | 'LOCKED'>;
