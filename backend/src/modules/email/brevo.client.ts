import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';

export interface OutgoingEmail {
  to: { email: string; name?: string | null };
  subject: string;
  html: string;
  tags?: string[];
  replyTo?: string;
  fromName?: string;
}

export class EmailDeliveryError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
  }
}

@Injectable()
export class BrevoClient {
  private readonly logger = new Logger(BrevoClient.name);
  private static readonly ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

  constructor(private readonly config: AppConfig) {}

  get enabled() {
    return Boolean(this.config.env.BREVO_API_KEY);
  }

  async send(email: OutgoingEmail): Promise<string> {
    const { BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME } = this.config.env;
    if (!BREVO_API_KEY) {
      this.logger.log(`Email delivery disabled; would send "${email.subject}" to ${email.to.email}`);
      return 'log-only';
    }
    const response = await fetch(BrevoClient.ENDPOINT, {
      method: 'POST',
      headers: { 'api-key': BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: BREVO_SENDER_EMAIL, name: email.fromName ?? BREVO_SENDER_NAME },
        to: [{ email: email.to.email, ...(email.to.name ? { name: email.to.name } : {}) }],
        subject: email.subject,
        htmlContent: email.html,
        ...(email.replyTo ? { replyTo: { email: email.replyTo } } : {}),
        ...(email.tags?.length ? { tags: email.tags } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    }).catch((error: Error) => {
      throw new EmailDeliveryError(`Network error contacting Brevo: ${error.message}`, true);
    });

    if (response.ok) {
      const body = (await response.json().catch(() => ({}))) as { messageId?: string };
      return body.messageId ?? 'accepted';
    }
    const text = (await response.text().catch(() => '')).slice(0, 500);
    const retryable = response.status === 429 || response.status >= 500;
    throw new EmailDeliveryError(`Brevo responded ${response.status}: ${text}`, retryable);
  }
}
