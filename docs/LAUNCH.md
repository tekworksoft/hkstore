# Launch checklist

Work through this before announcing StoreKholo publicly. Check each line on the live site.

## Money

- [ ] Plans and prices are right in super admin → Plans, in the order you want (use Arrange).
- [ ] Your bank, JazzCash and Easypaisa accounts are filled in under super admin → Payment accounts. Pay for the smallest plan yourself and approve it.
- [ ] Trial length and the grace period after a plan ends are what you want.
- [ ] Terms of service and privacy policy suit your business. Have a lawyer read them once.
- [ ] Done-for-you service prices are set (super admin → Service requests → Services and prices). They are an easy early income while merchants learn.

## Email

- [ ] Brevo sender email and domain are verified, so emails avoid spam folders.
- [ ] A test store receives: account confirmation, store created, payment approved, and an order confirmation.
- [ ] The support email on the website is one you read daily.

## Security and backups

- [ ] Two-step sign-in is on for every super admin.
- [ ] Netlify environment variables hold the real keys, and no `.env` file is in Git.
- [ ] You chose a backup method (see OPERATIONS.md) and did one restore on a spare project.

## Monitoring

- [ ] An uptime monitor checks `/health` every 5 minutes and alerts your phone.
- [ ] You know where Netlify function logs are and how to find a `requestId`.

## One full run as a merchant, on a phone too

- [ ] Sign up, choose a plan, pay, get approved.
- [ ] Add products with variants, set the store design, publish.
- [ ] As a shopper: order by cash on delivery, and by bank transfer with a receipt.
- [ ] Approve the receipt, mark the order shipped, check the customer's emails.

## What is manual today

Tell merchants about these honestly. They are limits of this version, not bugs.

- **Plan payments are checked by a person.** Owners pay by bank, JazzCash or Easypaisa and upload a receipt for a super admin to approve. Automatic charging needs a payment gateway account; add one when volume justifies the fees.
- **Customer payments** are cash on delivery or a transfer to the merchant's own account with a receipt they approve. Cards work through Stripe only where Stripe is available to the merchant.
- **Couriers** are not booked automatically. Merchants enter the courier and tracking number, and courier tools can connect through the public API and webhooks.
- **Abandoned bag reminders** only reach signed-in shoppers who agreed to receive news, because guests have not given an email yet.
