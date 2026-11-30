import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataTable, type Column, type TableFilter } from './DataTable';

interface Row { id: string; name: string; status: string; qty: number }
const rows: Row[] = [
  { id: '1', name: 'Hydraulic pump', status: 'Open', qty: 10 },
  { id: '2', name: 'Actuator', status: 'Closed', qty: 2 },
  { id: '3', name: 'Valve', status: 'Open', qty: 33 },
];
const columns: Column<Row>[] = [
  { key: 'name', header: 'Name', sortValue: (r) => r.name },
  { key: 'status', header: 'Status', sortValue: (r) => r.status },
  { key: 'qty', header: 'Qty', numeric: true, sortValue: (r) => r.qty },
];
const filters: TableFilter<Row>[] = [
  { id: 'status', label: 'Status filter', options: [{ value: 'Open', label: 'Open' }, { value: 'Closed', label: 'Closed' }], predicate: (r, v) => r.status === v },
];

function setup(extra: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) {
  return render(
    <DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} caption="Test rows" searchText={(r) => `${r.name} ${r.status}`} filters={filters} entityLabel="items" {...extra} />,
  );
}
const bodyNames = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0]?.textContent);

describe('DataTable', () => {
  it('renders an accessible table with caption and row count', () => {
    setup();
    expect(screen.getByRole('table', { name: 'Test rows' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1–3 of 3');
  });

  it('searches globally', async () => {
    setup();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'valve');
    expect(bodyNames()).toEqual(['Valve']);
    expect(screen.getByRole('status')).toHaveTextContent('of 1');
  });

  it('sorts ascending then descending and exposes aria-sort (numeric aware)', async () => {
    setup();
    const header = screen.getByRole('columnheader', { name: /Qty/ });
    await userEvent.click(within(header).getByRole('button'));
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    expect(bodyNames()).toEqual(['Actuator', 'Hydraulic pump', 'Valve']);
    await userEvent.click(within(header).getByRole('button'));
    expect(header).toHaveAttribute('aria-sort', 'descending');
    expect(bodyNames()).toEqual(['Valve', 'Hydraulic pump', 'Actuator']);
  });

  it('filters with a select and clears filters', async () => {
    setup();
    await userEvent.selectOptions(screen.getByLabelText('Status filter'), 'Closed');
    expect(bodyNames()).toEqual(['Actuator']);
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(bodyNames()).toHaveLength(3);
  });

  it('shows a filtered empty state with a clear action', async () => {
    setup();
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('No items match your filters')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);
    expect(bodyNames()).toHaveLength(3);
  });

  it('shows the no-data empty state', () => {
    setup({ rows: [], emptyTitle: 'No items yet' });
    expect(screen.getByText('No items yet')).toBeInTheDocument();
  });

  it('calls onRowClick via the View button and via row click', async () => {
    const onRowClick = vi.fn();
    setup({ onRowClick, rowActionLabel: (r) => `View ${r.name}` });
    await userEvent.click(screen.getByRole('button', { name: 'View Valve' }));
    expect(onRowClick).toHaveBeenCalledWith(rows[2]);
    await userEvent.click(screen.getByText('Actuator'));
    expect(onRowClick).toHaveBeenCalledWith(rows[1]);
  });

  it('shows error with retry and loading skeleton', async () => {
    const onRetry = vi.fn();
    const { unmount } = setup({ error: 'Could not load', onRetry });
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalled();
    unmount();
    setup({ loading: true });
    expect(screen.queryByText('Valve')).toBeNull();
  });

  it('paginates', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: String(i), name: `Item ${String(i).padStart(2, '0')}`, status: 'Open', qty: i }));
    setup({ rows: many });
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1–10 of 12');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('status')).toHaveTextContent('Showing 11–12 of 12');
  });
});
