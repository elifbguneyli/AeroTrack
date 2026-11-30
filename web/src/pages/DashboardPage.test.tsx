import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createStore } from '../data/store';
import { StoreProvider } from '../hooks';
import { dashboardKpis } from '../lib/kpi';
import DashboardPage from './DashboardPage';

const TODAY = '2026-11-30';
const memStorage = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage;
};
const renderDash = () => {
  const store = createStore({ storage: memStorage(), today: () => TODAY, listenToStorageEvents: false });
  const utils = render(
    <MemoryRouter>
      <StoreProvider store={store}>
        <DashboardPage />
      </StoreProvider>
    </MemoryRouter>,
  );
  return { store, ...utils };
};
const tile = (name: string) => screen.getByRole('region', { name });

describe('DashboardPage', () => {
  it('renders six tiles with values computed from the seeded store', () => {
    const { store } = renderDash();
    const db = store.getSnapshot();
    const k = dashboardKpis(db, TODAY);
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(within(tile('Total POs')).getByText(String(k.totalPos.total))).toBeInTheDocument();
    expect(within(tile('Open ROs')).getByText(String(k.openRos))).toBeInTheDocument();
    expect(within(tile('Overdue deliveries')).getByText(String(k.overdue.total))).toBeInTheDocument();
    expect(within(tile('Procurement spend')).getByText(new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(k.spend))).toBeInTheDocument();
    expect(within(tile('Avg repair TAT')).getByText((k.tat.averageDays as number).toFixed(1))).toBeInTheDocument();
    expect(within(tile('Supplier OTD')).getByText(String(k.otd.percent))).toBeInTheDocument();
  });

  it('tiles link to drill-down pages and show definitions on demand', async () => {
    renderDash();
    expect(screen.getByRole('link', { name: 'Overdue deliveries' })).toHaveAttribute('href', '/procurement?filter=overdue');
    expect(screen.getByRole('link', { name: 'Open ROs' })).toHaveAttribute('href', '/repairs');
    expect(screen.getByRole('link', { name: 'Supplier OTD' })).toHaveAttribute('href', '/suppliers');
    await userEvent.click(screen.getByRole('button', { name: 'Definition of Overdue deliveries' }));
    expect(screen.getByRole('note')).toHaveTextContent(/not linked to a PO already counted/);
  });

  it('shows top 5 alerts linking to /alerts and chart data tables on toggle', async () => {
    renderDash();
    const section = screen.getByRole('region', { name: 'Needs attention' });
    expect(within(section).getAllByRole('listitem').length).toBeLessThanOrEqual(5);
    expect(within(section).getByRole('link', { name: /View all alerts/ })).toHaveAttribute('href', '/alerts');
    const spend = screen.getByRole('figure', { name: 'Monthly procurement spend' });
    const toggle = within(spend).getByRole('button', { name: 'View data table' });
    await userEvent.click(toggle);
    expect(within(spend).getByRole('table', { name: /Procurement spend by order month/ })).toBeVisible();
    expect(screen.getByRole('img', { name: /Monthly procurement spend\. Spend peaked/ })).toBeInTheDocument();
  });

  it('empty store shows dashes and empty-state messages', () => {
    const storage = memStorage();
    storage.setItem(
      'aerotrack:db',
      JSON.stringify({ schemaVersion: 1, seededAt: '2026-11-30T08:00:00.000Z', suppliers: [], purchaseOrders: [], spareParts: [], repairOrders: [], shipments: [], activity: [] }),
    );
    const store = createStore({ storage, today: () => TODAY, listenToStorageEvents: false });
    render(
      <MemoryRouter>
        <StoreProvider store={store}>
          <DashboardPage />
        </StoreProvider>
      </MemoryRouter>,
    );
    expect(within(tile('Total POs')).getByText(/No data yet/)).toBeInTheDocument();
    expect(within(tile('Avg repair TAT')).getByText(/No data yet/)).toBeInTheDocument();
    expect(screen.getByText('Add purchase orders to see spend.')).toBeInTheDocument();
    expect(screen.getByText('No open alerts.')).toBeInTheDocument();
  });
});
