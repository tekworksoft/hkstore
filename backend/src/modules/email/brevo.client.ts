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
  constructor(message: string, readonly retryable: boolean, readonly status?: number) {
    super(message);
  }
}

export function explainBrevoError(message: string) {
  const m = message.toLowerCase();
  if (m.includes('unrecognised ip') || m.includes('unrecognized ip') || m.includes('authorised ip') || m.includes('authorized ip')) {
    return 'Brevo blocked the request because it came from a new IP address. In Brevo open Settings → Security → Authorised IPs and either add this server\'s IP or turn the IP restriction off, then try again.';
  }
  if (m.includes('not authorized for resource') || m.includes('permission_denied')) {
    return 'Your Brevo API key is not allowed to send transactional email. In Brevo open SMTP & API → API Keys and give the key the Transactional → Email permission (or create a new key with full access), update BREVO_API_KEY and restart the API.';
  }
  if (m.includes('key not found') || m.includes('unauthorized') || m.includes('responded 401')) {
    return 'Brevo did not accept BREVO_API_KEY. Use an API key from SMTP & API → API Keys (it starts with xkeysib-), not the SMTP key (xsmtpsib-), then restart the API.';
  }
  if (m.includes('sender') && (m.includes('not valid') || m.includes('invalid') || m.includes('not verified'))) {
    return 'Brevo does not know the sender address in BREVO_SENDER_EMAIL. Verify it in Brevo under Senders, Domains & Dedicated IPs, or use an address you already verified, then restart the API.';
  }
  if (m.includes('not activated') || m.includes('account') && m.includes('suspend')) {
    return 'Your Brevo account cannot send transactional email yet. Check the messages in your Brevo dashboard or contact Brevo support.';
  }
  if (m.includes('network error')) return 'The API could not reach api.brevo.com. Check the server internet connection and try again.';
  return 'Brevo refused the email.';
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
    throw new EmailDeliveryError(`Brevo responded ${response.status}: ${text}`, retryable, response.status);
  }
}
