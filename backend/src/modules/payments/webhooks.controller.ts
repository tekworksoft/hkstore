import { BadRequestException, Controller, Headers, HttpCode, Logger, Param, Post, RawBodyRequest, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public } from '../../common/auth/auth.decorators';
import { DatabaseService } from '../../common/database/database.service';
import { OrdersService } from '../orders/orders.service';
import { GatewayRegistry } from './gateway.registry';

@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller('payments/webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    private readonly gateways: GatewayRegistry,
    private readonly orders: OrdersService,
    private readonly db: DatabaseService,
  ) {}

  @Post(':provider')
  @HttpCode(200)
  async handle(@Param('provider') provider: string, @Req() req: RawBodyRequest<Request>, @Headers() headers: Record<string, string>) {
    const gateway = this.gateways.find(provider);
    if (!gateway?.parseWebhook || !req.rawBody) throw new BadRequestException('Unsupported webhook');
    const outcome = gateway.parseWebhook(req.rawBody, headers);

    const fresh = await this.db.exec(
      `insert into payment_webhook_events (provider, event_id, type) values ($1, $2, $3) on conflict do nothing`,
      [provider, outcome.eventId, outcome.type],
    );
    if (!fresh) return { received: true, duplicate: true };

    try {
      if (outcome.kind === 'paid') await this.orders.markPaid(outcome.orderId, { provider, reference: outcome.reference, raw: outcome.raw });
      if (outcome.kind === 'failed') await this.orders.markPaymentFailed(outcome.orderId, provider, outcome.reason);
    } catch (error) {
      await this.db.exec(`delete from payment_webhook_events where provider = $1 and event_id = $2`, [provider, outcome.eventId]);
      this.logger.error(`Webhook ${outcome.eventId} processing failed: ${(error as Error).message}`);
      throw error;
    }
    return { received: true };
  }
}
