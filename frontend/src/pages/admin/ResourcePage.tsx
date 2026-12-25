import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Column, DataTable } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/Feedback';
import { FieldDef, FormFields, FormValues } from '@/components/ui/FormFields';
import { ConfirmDialog, Drawer } from '@/components/ui/Overlay';
import { toCamel } from '@/lib/format';
import { AdminPageHead, SearchInput, useAdminList, useAdminMutation, useListParams } from './shared';

export interface ResourceConfig<T = Record<string, any>> {
  title: string;
  singular: string;
  endpoint: string;
  base?: string;
  description?: string;
  columns: Column<T>[];
  fields: FieldDef[] | (() => FieldDef[]);
  defaults?: FormValues;
  searchPlaceholder?: string;
  intro?: React.ReactNode;
  actions?: React.ReactNode;
  formSummary?: (values: FormValues) => React.ReactNode;
}

function cleanValues(values: FormValues, fields: FieldDef[]) {
  const names = new Set(fields.map((f) => f.name));
  return Object.fromEntries(Object.entries(values).filter(([k, v]) => names.has(k) && v !== undefined && !(v === '' && !fields.find((f) => f.name === k)?.nullable)));
}

export function ResourcePage<T extends { id: string }>({ config }: { config: ResourceConfig<T> }) {
  const list = useListParams();
  const { data, isPending } = useAdminList<T>(`/${config.base ?? 'admin'}/${config.endpoint}`, list.query);
  const [editing, setEditing] = useState<{ id?: string; values: FormValues } | null>(null);
  const [removing, setRemoving] = useState<T | null>(null);
  const fields = typeof config.fields === 'function' ? config.fields() : config.fields;

  const save = useAdminMutation<{ id?: string; values: FormValues }>(
    ({ id, values }) => ({ path: id ? `/${config.base ?? 'admin'}/${config.endpoint}/${id}` : `/${config.base ?? 'admin'}/${config.endpoint}`, method: id ? 'PATCH' : 'POST', body: cleanValues(values, fields) }),
    { success: `${config.singular} saved`, invalidate: [`/${config.base ?? 'admin'}/${config.endpoint}`], onSuccess: () => setEditing(null) },
  );
  const remove = useAdminMutation<string>((id) => ({ path: `/${config.base ?? 'admin'}/${config.endpoint}/${id}`, method: 'DELETE' }), {
    success: `${config.singular} deleted`,
    invalidate: [`/${config.base ?? 'admin'}/${config.endpoint}`],
    onSuccess: () => setRemoving(null),
  });

  const columns: Column<T>[] = [
    ...config.columns,
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (row) => (
        <span className="cluster" style={{ justifyContent: 'flex-end', '--cluster-gap': '4px' } as React.CSSProperties}>
          <Button size="sm" variant="ghost" iconOnly icon="edit" aria-label="Edit" onClick={() => setEditing({ id: row.id, values: toCamel(row as Record<string, unknown>) })} />
          <Button size="sm" variant="ghost" iconOnly icon="trash" aria-label="Delete" onClick={() => setRemoving(row)} />
        </span>
      ),
    },
  ];

  return (
    <>
      <AdminPageHead title={config.title} description={config.description} actions={<>{config.actions}<Button icon="plus" onClick={() => setEditing({ values: { ...config.defaults } })}>New {config.singular.toLowerCase()}</Button></>} />
      {config.intro}
      <div className="admin-toolbar">
        <SearchInput value={list.get('q')} onChange={(q) => list.set({ q })} placeholder={config.searchPlaceholder ?? `Search ${config.title.toLowerCase()}`} />
      </div>
      <DataTable
        pageInfo={data}
        list={list}
        rows={data?.items}
        loading={isPending}
        columns={columns}
        rowKey={(r) => r.id}
        sort={list.sort}
        onSort={list.toggleSort}
        onRowClick={(row) => setEditing({ id: row.id, values: toCamel(row as Record<string, unknown>) })}
        empty={<EmptyState title={`No ${config.title.toLowerCase()} yet`} action={<Button icon="plus" onClick={() => setEditing({ values: { ...config.defaults } })}>Create the first one</Button>} />}
      />
      <Drawer
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit ${config.singular.toLowerCase()}` : `New ${config.singular.toLowerCase()}`}
        width={560}
        footer={
          <div className="cluster" style={{ justifyContent: 'flex-end' }}>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" form="resource-form" loading={save.isPending}>Save</Button>
          </div>
        }
      >
        {editing && (
          <form
            id="resource-form"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(editing);
            }}
          >
            {config.formSummary && <div className="form-summary" aria-live="polite">{config.formSummary(editing.values)}</div>}
            <FormFields fields={fields} values={editing.values} onChange={(name, value) => setEditing({ ...editing, values: { ...editing.values, [name]: value } })} />
          </form>
        )}
      </Drawer>
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
        title={`Delete ${config.singular.toLowerCase()}?`}
        message="This cannot be undone."
        confirmLabel="Delete"
        danger
        loading={remove.isPending}
      />
    </>
  );
}
