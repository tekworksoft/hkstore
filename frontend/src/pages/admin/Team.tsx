import { useQuery } from '@tanstack/react-query';
import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Checkbox, SelectField, TextField } from '@/components/ui/Field';
import { Alert, PageLoader } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { ConfirmDialog, Modal } from '@/components/ui/Overlay';
import { AREAS } from '@/lib/areas';
import { api } from '@/lib/api';
import { date } from '@/lib/format';
import { checkEmail, normaliseEmail } from '@/lib/validation';
import { useAuth } from '@/providers/AuthProvider';
import { AdminPageHead, useAdminMutation } from './shared';

interface Member {
  id: string;
  email: string;
  full_name: string | null;
  role: 'owner' | 'admin' | 'staff';
  added_at: string;
  permissions?: string[] | null;
}

function AccessDialog({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (!member) return;
    setAll(!member.permissions);
    setPicked(member.permissions ?? AREAS.map((a) => a.value));
  }, [member]);
  const save = useAdminMutation(() => ({ path: `/admin/team/${member!.id}/permissions`, method: 'PATCH', body: { permissions: all ? null : picked } }), { success: 'Access saved', invalidate: ['team'], onSuccess: onClose });
  return (
    <Modal open={Boolean(member)} onClose={onClose} title={`What can ${member?.full_name || member?.email} open?`} width={500}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate(undefined)} loading={save.isPending} disabled={!all && !picked.length}>Save</Button></>}>
      <div className="stack">
        <Checkbox label={<strong>Everything staff can use</strong>} checked={all} onChange={(e) => setAll(e.target.checked)} />
        <div className="stack access-areas" data-disabled={all || undefined} style={{ '--stack-gap': '8px' } as React.CSSProperties}>
          {AREAS.map((a) => (
            <Checkbox key={a.value} label={a.label} disabled={all} checked={all || picked.includes(a.value)} onChange={(e) => setPicked(e.target.checked ? [...picked, a.value] : picked.filter((v) => v !== a.value))} />
          ))}
        </div>
        <p className="tiny muted" style={{ margin: 0 }}>Staff never see billing, the domain, taxes, developer keys or the audit log. Pages they cannot open are hidden from their menu.</p>
      </div>
    </Modal>
  );
}

interface TeamData {
  members: Member[];
  seats: { limit: number | null; used: number; plan: string | null };
}

const ROLES = [
  { value: 'staff', label: 'Staff: orders, products and customers' },
  { value: 'admin', label: 'Manager: everything except billing ownership' },
];

const ROLE_HELP: { role: string; icon: 'user' | 'shield' | 'star'; title: string; can: string[] }[] = [
  { role: 'owner', icon: 'star', title: 'Owner', can: ['Everything, including plan and billing', 'Adds and removes team members', 'There is one owner per store'] },
  { role: 'admin', icon: 'shield', title: 'Manager', can: ['Orders, products, customers and discounts', 'Settings, taxes, domain and emails', 'Can add or remove staff'] },
  { role: 'staff', icon: 'user', title: 'Staff', can: ['Orders, shipping and support messages', 'Products, stock and reviews', 'Cannot change settings or billing'] },
];

export function Team() {
  const { isAdmin, profile } = useAuth();
  const { data, isPending } = useQuery({ queryKey: ['admin', 'team'], queryFn: () => api<TeamData>('/admin/team') });
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'staff' | 'admin'>('staff');
  const [touched, setTouched] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const add = useAdminMutation<void, TeamData>(() => ({ path: '/admin/team', method: 'POST', body: { email: normaliseEmail(email), role } }), {
    success: 'Team member added. We emailed them a link to the dashboard.',
    invalidate: ['team'],
    onSuccess: () => {
      setEmail('');
      setTouched(false);
    },
  });
  const change = useAdminMutation<{ id: string; role: string }>((v) => ({ path: `/admin/team/${v.id}`, method: 'PATCH', body: { role: v.role } }), { success: 'Role updated', invalidate: ['team'] });
  const [editing, setEditing] = useState<Member | null>(null);
  const remove = useAdminMutation<string>((id) => ({ path: `/admin/team/${id}`, method: 'DELETE' }), { success: 'Removed from the team', invalidate: ['team'], onSuccess: () => setRemoving(null) });

  if (isPending || !data) return <PageLoader />;
  const { seats } = data;
  const full = seats.limit !== null && seats.used >= seats.limit;
  const emailError = touched ? checkEmail(email).error : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!checkEmail(email).error) add.mutate();
  };

  return (
    <>
      <AdminPageHead title="Team" description="Give people access to help run your store. Each person signs in with their own account." />
      <div className="team-top">
        <div className="card team-seats">
          <span className="eyebrow">Team seats</span>
          <strong className="stat-value">{seats.used}<small> / {seats.limit === null ? '∞' : seats.limit}</small></strong>
          {seats.limit !== null && <div className="meter"><i style={{ width: `${seats.limit === 0 ? 100 : Math.min(100, (seats.used / seats.limit) * 100)}%` }} /></div>}
          <span className="small muted">{seats.limit === null ? `Unlimited on ${seats.plan ?? 'your plan'}.` : seats.limit === 0 ? `${seats.plan ?? 'Your plan'} does not include team members.` : `${seats.plan ?? 'Your plan'} includes ${seats.limit} besides you.`}</span>
          {full && isAdmin && <Link to="/admin/billing" className="btn btn-sm">Upgrade for more seats <Icon name="arrowRight" size={14} /></Link>}
        </div>
        {isAdmin && (
          <form className="card team-add" onSubmit={submit} noValidate>
            <h2 className="card-title">Add a team member</h2>
            <p className="small muted">They need a free account first. Ask them to sign up, then enter the same email here.</p>
            <div className="team-add-row">
              <TextField label="Email" type="email" placeholder="helper@gmail.com" value={email} onChange={(e) => setEmail(e.target.value.replace(/\s/g, ''))} onBlur={() => setTouched(true)} error={emailError} tip={false} />
              <SelectField label="Access" value={role} onChange={(e) => setRole(e.target.value as 'staff' | 'admin')} options={ROLES} tip={false} />
            </div>
            <Button type="submit" icon="plus" loading={add.isPending} disabled={full}>{full ? 'No seats left' : 'Add to team'}</Button>
          </form>
        )}
      </div>
      {!isAdmin && <Alert kind="info">Only the owner and managers can change the team.</Alert>}
      <DataTable
        id="team"
        rows={data.members}
        rowKey={(m) => m.id}
        columns={[
          { key: 'email', header: 'Person', primary: true, render: (m) => <span><strong>{m.full_name || m.email}</strong>{m.full_name && <><br /><span className="tiny muted">{m.email}</span></>}{m.id === profile?.id && <span className="badge" style={{ marginLeft: 8 }}>You</span>}</span> },
          {
            key: 'role',
            header: 'Access',
            render: (m) =>
              m.role === 'owner' || !isAdmin || m.id === profile?.id ? (
                <span className="badge badge-ink">{m.role === 'owner' ? 'Owner' : m.role === 'admin' ? 'Manager' : 'Staff'}</span>
              ) : (
                <select className="select select-sm" aria-label={`Access for ${m.email}`} value={m.role} onChange={(e) => change.mutate({ id: m.id, role: e.target.value })}>
                  <option value="staff">Staff</option>
                  <option value="admin">Manager</option>
                </select>
              ),
          },
          {
            key: 'permissions', header: 'Can open', render: (m) => m.role !== 'staff' ? <span className="small muted">Everything</span> : (
              <span className="cluster" style={{ '--cluster-gap': '6px' } as React.CSSProperties}>
                <span className="small">{m.permissions ? (m.permissions.length ? m.permissions.map((p) => AREAS.find((a) => a.value === p)?.label.split(',')[0] ?? p).join(', ') : 'Nothing') : 'Everything staff can use'}</span>
                {isAdmin && <Button size="sm" variant="ghost" onClick={() => setEditing(m)}>Change</Button>}
              </span>
            ),
          },
          { key: 'added_at', header: 'Added', render: (m) => <span className="small">{date(m.added_at)}</span> },
          { key: 'actions', header: '', align: 'right', render: (m) => (isAdmin && m.role !== 'owner' && m.id !== profile?.id ? <Button size="sm" variant="ghost" icon="trash" onClick={() => setRemoving(m)}>Remove</Button> : null) },
        ]}
      />
      <AccessDialog member={editing} onClose={() => setEditing(null)} />
      <div className="team-roles">
        {ROLE_HELP.map((r) => (
          <div key={r.role} className="card team-role">
            <span className="team-role-icon"><Icon name={r.icon} size={18} /></span>
            <strong>{r.title}</strong>
            <ul>
              {r.can.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
        title={`Remove ${removing?.full_name || removing?.email}?`}
        message="They will lose access to this store's dashboard straight away. Their own account is not deleted."
        confirmLabel="Remove"
        danger
        loading={remove.isPending}
      />
    </>
  );
}
