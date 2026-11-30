import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createStore } from '../../data/store';
import { StoreProvider } from '../../hooks';
import { allSupplierPerformance } from '../../lib/kpi';
import SupplierPerformancePanel from './SupplierPerformancePanel';

const memStorage = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage;
};

describe('SupplierPerformancePanel', () => {
  const store = createStore({ storage: memStorage(), today: () => '2026-11-30', listenToStorageEvents: false });
  const renderPanel = () =>
    render(
      <MemoryRouter>
        <StoreProvider store={store}>
          <SupplierPerformancePanel />
        </StoreProvider>
      </MemoryRouter>,
    );

  it('renders a row per supplier with grade or Insufficient data matching the KPI library', () => {
    renderPanel();
    const perf = allSupplierPerformance(store.getSnapshot());
    const table = screen.getByRole('table', { name: 'Supplier performance' });
    const first = perf.find((p) => !p.insufficientData);
    const insufficient = perf.find((p) => p.insufficientData);
    expect(first).toBeDefined();
    expect(insufficient).toBeDefined();
    expect(within(table).getAllByText(`Grade ${first!.grade}`).length).toBeGreaterThan(0);
    expect(within(table).getAllByText('Insufficient data').length).toBe(perf.filter((p) => p.insufficientData).length);
    for (const p of perf) expect(within(table).getByText(p.name)).toBeInTheDocument();
  });

  it('shows the score definition on demand and a sortable header', async () => {
    renderPanel();
    await userEvent.click(screen.getByRole('button', { name: /How is the score calculated/ }));
    expect(screen.getByRole('note')).toHaveTextContent(/88\.6, grade B/);
    expect(screen.getByRole('columnheader', { name: /Score/ })).toBeInTheDocument();
  });
});
