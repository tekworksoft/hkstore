import { Link } from 'react-router';
import { Icon, IconName } from '@/components/ui/Icon';

const KITS = [
  ['👗', 'Clothing and fashion'], ['🛒', 'Groceries'], ['📱', 'Mobiles and electronics'], ['💄', 'Beauty and cosmetics'],
  ['🛋', 'Home and kitchen'], ['🎂', 'Bakery and sweets'], ['💊', 'Pharmacy'], ['🥬', 'Fresh fruit and veg'],
  ['📚', 'Books and stationery'], ['🧸', 'Kids and toys'], ['🏏', 'Sports'], ['🐾', 'Pet supplies'], ['💍', 'Jewellery'],
];

export function StarterKitsSection() {
  return (
    <section className="container-wide section" id="kits">
      <div className="pf-section-head">
        <span className="eyebrow">Starter kits</span>
        <h2 className="h2">Pick your kind of shop. We fill the shelves.</h2>
        <p className="muted">Choose a kit and your categories, delivery options and sample products are set up for you. Change anything later.</p>
      </div>
      <div className="pf-kits">
        {KITS.map(([emoji, label], i) => (
          <Link key={label} to="/start" className="pf-kit" style={{ '--i': i } as React.CSSProperties}>
            <span aria-hidden="true">{emoji}</span>{label}
          </Link>
        ))}
      </div>
    </section>
  );
}

const BEFORE = ['Sending the same photos again and again', 'Typing prices in every chat', 'Orders lost between messages', 'Asking for the address three times', 'No idea what sold this month'];
const AFTER = ['One link with all your products', 'Prices, sizes and stock always up to date', 'Every order in one list, with its status', 'Customers type their own address at checkout', 'Sales and best sellers on your dashboard'];

export function CompareSection() {
  return (
    <section className="container-wide section" id="compare">
      <div className="pf-section-head">
        <span className="eyebrow">Why a store</span>
        <h2 className="h2">Selling in DMs vs. selling with a store</h2>
      </div>
      <div className="pf-compare">
        <div className="pf-compare-col" data-side="before">
          <h3 className="h4">Selling in DMs</h3>
          <ul>{BEFORE.map((t) => <li key={t}><span className="pf-x" aria-hidden="true">✕</span>{t}</li>)}</ul>
        </div>
        <div className="pf-compare-col" data-side="after">
          <h3 className="h4">With your own store</h3>
          <ul>{AFTER.map((t) => <li key={t}><Icon name="check" size={16} />{t}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}

const TRUST: { icon: IconName; title: string; body: string }[] = [
  { icon: 'card', title: 'Money goes straight to you', body: 'Customers pay cash on delivery or send money to your own bank, Easypaisa or JazzCash. We never hold your money.' },
  { icon: 'phone', title: 'Made for phones', body: 'Your shop and your dashboard work on any phone, so you can take orders from anywhere.' },
  { icon: 'shield', title: 'Start without a card', body: 'Try it free first. Pay for a plan only when you are ready to keep going.' },
];

export function TrustSection() {
  return (
    <section className="container-wide section" id="trust">
      <div className="pf-trust">
        {TRUST.map((t) => (
          <div key={t.title} className="pf-trust-item">
            <span className="pf-feature-icon"><Icon name={t.icon} /></span>
            <h3 className="h4">{t.title}</h3>
            <p className="muted small">{t.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
