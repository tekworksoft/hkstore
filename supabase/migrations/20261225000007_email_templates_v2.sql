insert into store.email_templates (key, name, subject, html) values
('welcome', 'Welcome', 'Welcome to {{storeName}}, {{name}}', $h$<span class="pill">Welcome</span>
<h1>Hi {{name}}, your account is ready.</h1>
<p class="lead">Thanks for joining {{storeName}}. You can now save addresses, track every order in one place and keep a wishlist.</p>
<ul class="check"><li>Faster checkout with saved addresses</li><li>Live order tracking</li><li>Order history and easy reorders</li></ul>
<div class="btn-wrap"><a class="btn" href="{{siteUrl}}/shop">Start shopping</a></div>$h$),

('order_confirmation', 'Order confirmation', 'Order #{{orderNumber}} received. Thank you for shopping with {{storeName}}!', $h$<span class="pill">Order received</span>
<h1>Thank you for your order, {{name}}!</h1>
<p class="lead">We have received order <strong>#{{orderNumber}}</strong> placed on {{placedAt}}. We will email you again as soon as it is confirmed and on its way.</p>
{{{progress}}}
{{{itemsTable}}}
{{{summaryTable}}}
<div class="panel"><p class="label">Delivery address</p>{{{shippingAddress}}}<p class="label" style="margin-top:12px !important">Payment</p><p>{{paymentMethod}}</p></div>
<div class="btn-wrap"><a class="btn" href="{{orderUrl}}">Track your order</a></div>
<p class="small muted center">Questions? Just reply to this email.</p>$h$),

('payment_confirmation', 'Payment confirmation', 'Payment received for order #{{orderNumber}}', $h$<span class="pill">Payment received</span>
<h1>We received your payment.</h1>
<p class="lead">Thank you. Your payment of <strong>{{total}}</strong> for order #{{orderNumber}} is confirmed and we are preparing your items.</p>
{{{progress}}}
{{{summaryTable}}}
<div class="btn-wrap"><a class="btn" href="{{orderUrl}}">View your order</a></div>$h$),

('payment_failed', 'Payment failed', 'Payment issue with order #{{orderNumber}}', $h$<span class="pill">Payment issue</span>
<h1>Your payment did not go through.</h1>
<p class="lead">We could not confirm payment for order #{{orderNumber}}. No money was taken. You are welcome to place the order again.</p>
<div class="btn-wrap"><a class="btn" href="{{siteUrl}}/cart">Return to your cart</a></div>$h$),

('order_status', 'Order status update', 'Order #{{orderNumber}} is {{statusLabel}}', $h$<span class="pill">{{statusLabel}}</span>
<h1>Your order #{{orderNumber}} is {{statusLabel}}.</h1>
<p class="lead">{{message}}</p>
{{{progress}}}
{{{itemsTable}}}
{{{summaryTable}}}
<div class="btn-wrap"><a class="btn" href="{{orderUrl}}">View your order</a></div>$h$),

('order_shipped', 'Shipping notification', 'Good news! Order #{{orderNumber}} is on its way', $h$<span class="pill">Shipped</span>
<h1>Your order is on its way, {{name}}!</h1>
<p class="lead">Order #{{orderNumber}} has left us and is with <strong>{{carrier}}</strong>.</p>
{{{progress}}}
<div class="panel"><p class="label">Courier</p><p><strong>{{carrier}}</strong></p><p class="label" style="margin-top:12px !important">Tracking number</p><p style="font-size:18px;font-weight:800;letter-spacing:.04em">{{trackingNumber}}</p></div>
<div class="btn-wrap"><a class="btn" href="{{trackingUrl}}">Track your parcel</a></div>
{{{itemsTable}}}
<div class="panel"><p class="label">Delivering to</p>{{{shippingAddress}}}</div>$h$),

('refund_issued', 'Refund issued', 'Refund for order #{{orderNumber}}', $h$<span class="pill">Refund</span>
<h1>Your refund is on its way.</h1>
<p class="lead">We refunded <strong>{{amount}}</strong> for order #{{orderNumber}}. Depending on your bank or wallet, it can take 5 to 10 working days to appear.</p>
<div class="btn-wrap"><a class="btn" href="{{orderUrl}}">View your order</a></div>$h$),

('support_received', 'Support request received', 'We received your message: {{subject}}', $h$<span class="pill">Message received</span>
<h1>Thanks for getting in touch, {{name}}.</h1>
<p class="lead">We have your message and will reply within one working day.</p>
<blockquote>{{message}}</blockquote>
<p class="small muted">Reply to this email to add more details.</p>$h$),

('support_reply', 'Support reply', 'Re: {{subject}}', $h$<span class="pill">New reply</span>
<h1>{{storeName}} replied to your message</h1>
<blockquote>{{message}}</blockquote>
<p class="small muted">Reply to this email if you need anything else.</p>$h$),

('admin_new_order', 'Store owner: new order', 'New order #{{orderNumber}} · {{total}}', $h$<span class="pill">New order</span>
<h1>You have a new order: #{{orderNumber}}</h1>
<p class="lead"><strong>{{customerName}}</strong> ({{email}}) ordered <strong>{{total}}</strong> using {{paymentMethod}}.</p>
{{{itemsTable}}}
{{{summaryTable}}}
<div class="panel"><p class="label">Ship to</p>{{{shippingAddress}}}</div>
<div class="btn-wrap"><a class="btn" href="{{adminUrl}}">Confirm the order</a></div>
<p class="small muted center">Tip: confirm the order, then mark it as shipped with a tracking number. Your customer is emailed at each step.</p>$h$),

('admin_support', 'Store owner: new support request', 'Support: {{subject}}', $h$<span class="pill">Support</span>
<h1>New message from {{name}}</h1>
<p class="muted">{{email}}</p>
<blockquote>{{message}}</blockquote>
<div class="btn-wrap"><a class="btn" href="{{adminUrl}}">Reply in your dashboard</a></div>$h$),

('low_stock', 'Store owner: low stock alert', 'Low stock: {{title}} ({{stock}} left)', $h$<span class="pill">Low stock</span>
<h1>{{title}} is running low</h1>
<div class="panel"><p class="label">SKU</p><p><strong>{{sku}}</strong></p><p class="label" style="margin-top:12px !important">Left in stock</p><p style="font-size:22px;font-weight:800">{{stock}}</p></div>
<div class="btn-wrap"><a class="btn" href="{{adminUrl}}">Restock now</a></div>$h$),

('platform_store_created', 'Platform: store created (to owner)', 'Your store {{storeName}} is created', $h$<span class="pill">{{statusLabel}}</span>
<h1>Congratulations! {{storeName}} is created.</h1>
<p class="lead">{{nextStep}}</p>
<div class="panel"><p class="label">Your store address</p><p><a href="{{storefrontUrl}}"><strong>{{storefrontUrl}}</strong></a></p><p class="label" style="margin-top:12px !important">Plan</p><p>{{planName}}</p></div>
<h2>Your next steps</h2>
<ul class="check"><li>Pay for your plan and upload the receipt (paid plans)</li><li>Add your logo and colours under Settings → Branding</li><li>Add your first products</li><li>Check your shipping rates</li><li>Share your store link on WhatsApp, Instagram and Facebook</li></ul>
<div class="btn-wrap"><a class="btn" href="{{dashboardUrl}}">Open your dashboard</a></div>$h$),

('platform_new_store', 'Platform: new store (to platform team)', 'New store: {{storeName}} ({{planName}})', $h$<span class="pill">New store</span>
<h1>{{storeName}} just signed up</h1>
<div class="panel"><p class="label">Address</p><p>{{storefrontUrl}}</p><p class="label" style="margin-top:12px !important">Owner</p><p>{{ownerEmail}}</p><p class="label" style="margin-top:12px !important">Plan</p><p>{{planName}} · {{statusLabel}}</p></div>
<div class="btn-wrap"><a class="btn" href="{{reviewUrl}}">Open in super admin</a></div>$h$),

('platform_payment_submitted', 'Platform: payment submitted', 'Payment to verify: {{storeName}} · {{amount}}', $h$<span class="pill">Payment to verify</span>
<h1>{{storeName}} sent a payment receipt</h1>
<div class="panel"><p class="label">Amount</p><p style="font-size:20px;font-weight:800">{{amount}}</p><p class="label" style="margin-top:12px !important">Method</p><p>{{method}}</p><p class="label" style="margin-top:12px !important">Plan</p><p>{{planName}}</p><p class="label" style="margin-top:12px !important">Transaction ID</p><p>{{reference}}</p></div>
<p>Check the amount in your account, then approve or reject it.</p>
<div class="btn-wrap"><a class="btn" href="{{reviewUrl}}">Review the receipt</a></div>$h$),

('platform_payment_approved', 'Platform: payment approved', 'Your store {{storeName}} is now open', $h$<span class="pill">Store open</span>
<h1>Payment confirmed. {{storeName}} is open!</h1>
<p class="lead">Your <strong>{{planName}}</strong> plan is active until <strong>{{periodEnd}}</strong>. Shoppers can now visit your store and place orders.</p>
<ul class="check"><li>Add products and photos</li><li>Set your logo, colours and homepage</li><li>Connect your own domain (if your plan includes it)</li></ul>
<div class="btn-wrap"><a class="btn" href="{{dashboardUrl}}">Open your dashboard</a></div>$h$),

('platform_payment_rejected', 'Platform: payment rejected', 'We could not verify your payment for {{storeName}}', $h$<span class="pill">Payment not verified</span>
<h1>We could not verify your payment.</h1>
<p class="lead">The payment you submitted for <strong>{{storeName}}</strong> could not be matched. Here is the note from our team:</p>
<blockquote>{{note}}</blockquote>
<p>Please check the amount and account, then upload the correct receipt.</p>
<div class="btn-wrap"><a class="btn" href="{{billingUrl}}">Upload a new receipt</a></div>$h$),

('platform_store_suspended', 'Platform: store paused', '{{storeName}} is paused', $h$<span class="pill">Store paused</span>
<h1>{{storeName}} is paused.</h1>
<p class="lead">Shoppers cannot place orders right now.</p>
<blockquote>{{reason}}</blockquote>
<p>Your products, orders and customers are safe. Renew your plan to reopen the store.</p>
<div class="btn-wrap"><a class="btn" href="{{billingUrl}}">Renew your plan</a></div>$h$),

('platform_store_expiring', 'Platform: plan ending soon', 'Your {{planName}} plan for {{storeName}} ends on {{periodEnd}}', $h$<span class="pill">Renewal reminder</span>
<h1>Your plan ends on {{periodEnd}}.</h1>
<p class="lead">Renew your <strong>{{planName}}</strong> plan for <strong>{{storeName}}</strong> to keep your store open without a break.</p>
<div class="btn-wrap"><a class="btn" href="{{billingUrl}}">Renew now</a></div>$h$),

('platform_domain_active', 'Platform: domain connected', '{{domain}} is now connected to {{storeName}}', $h$<span class="pill">Domain connected</span>
<h1>{{domain}} is live!</h1>
<p class="lead">Your store <strong>{{storeName}}</strong> now opens at your own domain.</p>
<div class="btn-wrap"><a class="btn" href="{{domainUrl}}">Visit {{domain}}</a></div>$h$)
on conflict (key) do update set name = excluded.name, subject = excluded.subject, html = excluded.html, updated_at = now();
