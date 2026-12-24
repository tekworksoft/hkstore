# Payments

## What is implemented

| Gateway | ID | Flow | Card data |
|---|---|---|---|
| Manual / cash on delivery / bank transfer | `manual` | The order is created with payment *pending*. Staff press **Mark paid** when money arrives. Refunds are recorded after you return the money offline. | None |
| Stripe Checkout (hosted) | `stripe` | The API creates a Checkout Session (amount computed by the server) and redirects the customer to Stripe. Stripe webhooks mark the order paid or failed. Refunds go through the Stripe Refunds API. | Entered on Stripe's page only. The store never sees or stores card numbers. |

Enable gateways with `PAYMENT_PROVIDERS=manual,stripe`. The API refuses to start in production if Stripe is enabled without both secrets.

### Stripe setup

1. Create the account and complete activation in the business's registration country.
2. Copy the *secret key* into `STRIPE_SECRET_KEY` on the API host. Use a restricted key with Checkout Sessions (write) and Refunds (write) permissions.
3. In the Stripe dashboard, open Developers → Webhooks → Add endpoint with `https://api.storekholo.pk/payments/webhooks/stripe` and these events:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`.
4. Copy the signing secret (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`.

Webhooks are verified with HMAC-SHA256 over the raw body using a constant-time comparison and a 5-minute timestamp tolerance. Each event ID is stored once, so replays are ignored. If processing fails, the event record is removed so Stripe's automatic retry can succeed.

### Adding another gateway

Implement `PaymentGateway` (`backend/src/modules/payments/payment-gateway.ts`): `createSession`, `refund` and, optionally, `parseWebhook`. Then register the class in `GatewayRegistry` and `OrdersModule`. The checkout UI lists whatever the API reports from `/checkout/options`.

## Choosing a provider: verify before committing

The business's country of registration was not provided, so **no provider has been assumed to support it.** Use this checklist:

| Provider | Availability (check the official page) | Notes |
|---|---|---|
| **Stripe** | Stripe states it supports businesses in **46 countries and regions** and lets you sell to customers in 195+ countries. Check [stripe.com/global](https://stripe.com/global) for your country. Not available to businesses in several large markets (for example Turkey is reported as unsupported). | Already integrated. Hosted Checkout handles cards, wallets and many local methods. |
| **PayPal Checkout** | Available to merchants in many more countries than Stripe, but receiving and withdrawal rules differ by country. | Would need a new gateway class (Orders API v2 + webhook signature verification). |
| **Local acquirers** | Depending on your country, regional gateways (for example in South Asia, the Middle East or Africa) may be the only option for local cards and wallets. | Choose one with hosted or tokenised payment pages to stay out of PCI scope. |
| **Cash on delivery / bank transfer** | Works everywhere. | Already integrated as `manual`. Label it with `PAYMENT_MANUAL_LABEL`. |

Before going live, confirm with the provider: (1) your business type and products are allowed, (2) the settlement currency matches `STORE_CURRENCY`, (3) payout bank requirements, and (4) fees and refund rules.

Sources: [Stripe global availability](https://stripe.com/global), [Stripe for global businesses](https://stripe.com/gb/use-cases/global-businesses), [unsupported-country overview (third party)](https://dodopayments.com/blogs/stripe-supported-countries-alternatives).
