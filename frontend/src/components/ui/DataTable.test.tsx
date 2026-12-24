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

  it('sorts, searches and pages rows in the browser when the list is not paged by the server', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: String(i + 1), name: `Item ${i + 1}`, total: String((i + 1) * 3) }));
    render(<DataTable rows={many} rowKey={(r) => r.id} columns={[{ key: 'name', header: 'Name', primary: true }, { key: 'total', header: 'Total', align: 'right' }]} />);
    expect(screen.getByText('30 results')).toBeTruthy();
    expect(screen.queryByText('Item 30')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Total' }));
    fireEvent.click(screen.getByRole('button', { name: 'Total' }));
    expect(screen.getAllByRole('row')[1].textContent).toContain('Item 30');
    fireEvent.change(screen.getByLabelText('Search this list'), { target: { value: 'Item 7' } });
    expect(screen.getByText('1 result')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search this list'), { target: { value: 'nothing' } });
    expect(screen.getByText(/No rows match/)).toBeTruthy();
  });

  it('shows server paging with a range and page size', () => {
    const onPage = vi.fn();
    const onPageSize = vi.fn();
    render(<DataTable rows={rows} rowKey={(r) => r.id} pageInfo={{ page: 2, pageCount: 4, pageSize: 25, total: 90 }} onPage={onPage} onPageSize={onPageSize} columns={[{ key: 'name', header: 'Name' }]} />);
    expect(screen.getByText('90 results')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Next page'));
    expect(onPage).toHaveBeenCalledWith(3);
    fireEvent.change(screen.getByDisplayValue('25'), { target: { value: '50' } });
    expect(onPageSize).toHaveBeenCalledWith(50);
  });
});
