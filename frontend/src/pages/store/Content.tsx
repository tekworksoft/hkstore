import { useMutation } from '@tanstack/react-query';
import { FormEvent, useState } from 'react';
import { Link, NavLink, useParams, useSearchParams } from 'react-router';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TextArea, TextField } from '@/components/ui/Field';
import { Alert } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { useStore } from '@/providers/StoreProvider';
import { NotFound } from './NotFound';

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="prose">
      {text.split(/\n{2,}|\n/).filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}
    </div>
  );
}

export function About() {
  const { settings } = useStore();
  return (
    <div className="container">
      <Seo title="About" description={settings.content.about?.slice(0, 160)} />
      <section className="section stack" style={{ '--stack-gap': 'var(--space-6)' } as React.CSSProperties}>
        <span className="eyebrow">About {settings.store.name}</span>
        <h1 className="display" style={{ maxWidth: '14ch' }}>Fewer things, <em>better</em> made.</h1>
        <Paragraphs text={settings.content.about || ''} />
        <div className="values-grid">
          {settings.homepage.values?.map((v) => (
            <div className="value" key={v.title}><h3>{v.title}</h3><p>{v.body}</p></div>
          ))}
        </div>
        <div><ButtonLink to="/shop" iconRight="arrowRight">Explore the collection</ButtonLink></div>
      </section>
    </div>
  );
}

export function Faq() {
  const { settings } = useStore();
  const faq = settings.content.faq ?? [];
  return (
    <div className="container">
      <Seo
        title="Frequently asked questions"
        jsonLd={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }}
      />
      <header className="page-head">
        <span className="eyebrow">Help</span>
        <h1 className="h1">Frequently asked questions</h1>
      </header>
      <div className="accordion" style={{ maxWidth: 820 }}>
        {faq.map((f, i) => (
          <details key={f.q} open={i === 0}>
            <summary>{f.q} <Icon name="chevronDown" size={18} /></summary>
            <div className="accordion-body">{f.a}</div>
          </details>
        ))}
      </div>
      <p className="small muted" style={{ marginTop: 24 }}>Still need help? <Link to="/contact">Contact us</Link>.</p>
    </div>
  );
}

export function Policy() {
  const { slug = '' } = useParams();
  const { settings } = useStore();
  const policies = settings.policies ?? {};
  const policy = policies[slug];
  if (!policy) return <NotFound />;
  return (
    <div className="container">
      <Seo title={policy.title} description={policy.body.slice(0, 160)} />
      <div className="policy-page">
        <nav className="policy-nav" aria-label="Policies">
          {Object.entries(policies).map(([key, p]) => (
            <NavLink key={key} to={`/policies/${key}`} className={({ isActive }) => (isActive ? 'active' : '')}>{p.title}</NavLink>
          ))}
        </nav>
        <article className="stack" style={{ '--stack-gap': 'var(--space-5)' } as React.CSSProperties}>
          <h1 className="h1">{policy.title}</h1>
          <Paragraphs text={policy.body} />
        </article>
      </div>
    </div>
  );
}

export function Contact() {
  const { settings } = useStore();
  const { profile } = useAuth();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ name: profile?.full_name ?? '', email: profile?.email ?? '', subject: params.get('order') ? `Question about order #${params.get('order')}` : '', message: '', orderNumber: params.get('order') ?? '', website: '' });
  const send = useMutation({
    mutationFn: () => api('/support/tickets', { method: 'POST', body: { ...form, orderNumber: form.orderNumber ? Number(form.orderNumber) : undefined, website: form.website || undefined } }),
  });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate();
  };
  return (
    <div className="container">
      <Seo title="Contact" description={`Get in touch with ${settings.store.name} customer care.`} />
      <div className="checkout" style={{ paddingBlock: 'var(--space-6)' }}>
        <div className="stack">
          <span className="eyebrow">Customer care</span>
          <h1 className="h1">We’re here to help.</h1>
          <p className="muted">Questions about sizing, an order or a return? Send us a message and we will reply within one business day.</p>
          {send.isSuccess ? (
            <Alert kind="success">Thanks, {form.name.split(' ')[0]}. Your message is on its way and a copy has been sent to {form.email}.</Alert>
          ) : (
            <form className="form-grid" onSubmit={submit}>
              <TextField label="Name" autoComplete="name" required minLength={2} value={form.name} onChange={set('name')} />
              <TextField label="Email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
              <TextField label="Subject" required minLength={3} value={form.subject} onChange={set('subject')} />
              <TextField label="Order number (optional)" inputMode="numeric" value={form.orderNumber} onChange={set('orderNumber')} />
              <TextArea label="Message" required minLength={10} value={form.message} onChange={set('message')} rows={6} />
              <input type="text" name="website" value={form.website} onChange={set('website')} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }} />
              {send.error && <div className="span-all"><Alert kind="danger">{send.error.message}</Alert></div>}
              <div className="span-all"><Button type="submit" loading={send.isPending} iconRight="arrowRight">Send message</Button></div>
            </form>
          )}
        </div>
        <aside className="card stack">
          <h2 className="h4">Other ways to reach us</h2>
          {settings.store.supportEmail && <a className="cluster" href={`mailto:${settings.store.supportEmail}`}><Icon name="mail" size={18} />{settings.store.supportEmail}</a>}
          {settings.store.phone && <a className="cluster" href={`tel:${settings.store.phone}`}><Icon name="message" size={18} />{settings.store.phone}</a>}
          <Link className="cluster" to="/track"><Icon name="truck" size={18} />Track an order</Link>
          <Link className="cluster" to="/faq"><Icon name="info" size={18} />Read the FAQ</Link>
          <Link className="cluster" to="/policies/returns"><Icon name="refresh" size={18} />Returns & refunds</Link>
        </aside>
      </div>
    </div>
  );
}

