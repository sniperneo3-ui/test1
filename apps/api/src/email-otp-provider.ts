import nodemailer, { type Transporter } from 'nodemailer';
import type { OtpProvider, OtpSendResult } from '@trivia-duel/shared';

export class SmtpEmailOtpProvider implements OtpProvider {
  readonly channel = 'email' as const;
  private readonly transport?: Transporter;
  private readonly from?: string;

  constructor(environment: NodeJS.ProcessEnv = process.env) {
    const host = environment.SMTP_HOST;
    const port = Number(environment.SMTP_PORT ?? 587);
    const user = environment.SMTP_USER;
    const pass = environment.SMTP_PASSWORD;
    this.from = environment.SMTP_FROM;
    if (host && Number.isInteger(port) && port > 0 && user && pass && this.from) {
      this.transport = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass }
      });
    }
  }

  async sendCode(target: string, code: string, _nowMs: number): Promise<OtpSendResult> {
    if (!this.transport || !this.from) {
      return { ok: false, code: 'EMAIL_PROVIDER_NOT_CONFIGURED' };
    }
    await this.transport.sendMail({
      from: this.from,
      to: target,
      subject: 'Your Trivia Duel verification code',
      text: `Your verification code is ${code}. It expires in 2 minutes.`,
      html: `<p>Your verification code is <strong>${code}</strong>.</p><p>It expires in 2 minutes.</p>`
    });
    return { ok: true, code: 'SENT' };
  }
}
