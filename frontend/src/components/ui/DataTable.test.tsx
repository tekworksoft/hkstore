import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';

const rows = [
  { id: '1', name: 'Alpha', total: 10 },
  { id: '2', name: 'Beta', total: 20 },
];

afterEach(cleanup);

describe('DataTable', () => {
  it('renders rows with mobile labels and handles sorting', () => {
    const onSort = vi.fn();
    render(<DataTable rows={rows} rowKey={(r) => r.id} onSort={onSort} columns={[{ key: 'name', header: 'Name', sortKey: 'name', primary: true }, { key: 'total', header: 'Total', align: 'right' }]} />);
    expect(screen.getByText('Alpha')).toBeTruthy();
    expect(screen.getByText('20').closest('td')?.getAttribute('data-label')).toBe('Total');
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSort).toHaveBeenCalledWith('name');
  });

  it('supports selecting all rows', () => {
    const onSelect = vi.fn();
    render(<DataTable rows={rows} rowKey={(r) => r.id} selected={new Set()} onSelect={onSelect} columns={[{ key: 'name', header: 'Name' }]} />);
    fireEvent.click(screen.getByLabelText('Select all'));
    expect([...onSelect.mock.calls[0][0]]).toEqual(['1', '2']);
  });

  it('shows the empty state when there are no rows', () => {
    render(<DataTable rows={[]} rowKey={(r: { id: string }) => r.id} columns={[]} />);
    expect(screen.getByText('Nothing here yet')).toBeTruthy();
  });
});
