# How store addresses and domains work

There are two kinds of address. Store owners only ever see the simple version in their dashboard under **Domain**; this page is for you, the platform team.

## 1. Free address (every store, automatic)

Every store opens at `storename.storekholo.pk` straight away. One wildcard DNS record covers every store, so you never add anything per store.

**One-time setup in Cloudflare (DNS for storekholo.pk):**

| Type | Name | Value | Proxy |
| --- | --- | --- | --- |
| CNAME | `*` | your frontend host (for example `storekholo.pages.dev`) | Proxied |
| CNAME | `@` and `www` | the same frontend host | Proxied |
| CNAME | `api` | your API host on Render | Proxied |

In Cloudflare Pages, add `storekholo.pk` and `*.storekholo.pk` as custom domains (wildcards need the domain to be on Cloudflare). Set `PLATFORM_ROOT_DOMAIN=storekholo.pk` on the API and `VITE_PLATFORM_ROOT_DOMAIN=storekholo.pk` on the frontend.

## 2. Own domain (Business and Pro plans)

An owner who wants `akmart.pk` does three things, guided step by step on their Domain page:

1. Buys the domain (any registrar; `.pk` domains through a PKNIC-approved seller).
2. Types it into their Domain page.
3. Adds **one** record at their registrar: `CNAME www → stores.storekholo.pk`. For the bare domain they turn on forwarding to `www`, or use an ALIAS / flattened CNAME if their registrar supports it.

The platform then checks DNS (the owner can press *Check now*, the page re-checks every couple of minutes, and you can check from **Super admin → Domains**). When the record is found:

- **With automatic https (recommended):** the API registers the domain with Cloudflare for SaaS, Cloudflare issues the certificate, and the domain switches to *Live* by itself. The owner gets an email.
- **Without it:** the status becomes *DNS found*. Add the hostname in Cloudflare yourself (SSL/TLS → Custom Hostnames) and press **Mark as live** in Super admin → Domains. The owner gets an email.

### One-time setup for automatic https (Cloudflare for SaaS)

1. In the Cloudflare dashboard for `storekholo.pk`, open **SSL/TLS → Custom Hostnames** and enable it. The first 100 custom hostnames are free, then $0.10 each per month.
2. Create the fallback origin: add a DNS record `stores` (CNAME to your frontend host, proxied) and set `stores.storekholo.pk` as the **Fallback Origin**.
3. Create an API token with **Zone → SSL and Certificates → Edit** permission for the `storekholo.pk` zone.
4. On the API set:
   - `CLOUDFLARE_API_TOKEN` = the token
   - `CLOUDFLARE_ZONE_ID` = the zone ID (Overview page, right side)
   - `PLATFORM_CNAME_TARGET` = `stores.storekholo.pk` (this is the default)
5. Restart the API. **Super admin → Domains** shows "Automatic https is on".

## Statuses

| Status | Meaning | Who acts |
| --- | --- | --- |
| Waiting for record (`pending`) | Domain saved, record not found yet | Owner adds the record |
| Securing (`verified`) | Record found, certificate being issued | Automatic, or you press Mark as live |
| Live (`active`) | Store opens on the domain with https | Nobody |

## Owners who are not technical

Sell the **Domain connection** service (Super admin → Done-for-you requests → Services and prices). You register the domain in the owner's name, add the record, and mark it live. Charge the domain fee at cost plus the service price.
