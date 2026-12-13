import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTestStore, renderWithStore } from '../../test/renderApp';
import fixture from '../../integrations/fixtures/frankfurter-eur-usd.json';

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

async function eurPoPage() {
  const store = makeTestStore();
  const supplier = store.suppliers.list().find((s) => s.approvalStatus === 'APPROVED' && s.type !== 'LOGISTICS')!;
  const po = await store.purchaseOrders.create({
    supplierId: supplier.id, priority: 'ROUTINE', orderDate: '2026-12-10', promisedDeliveryDate: '2026-12-24', currency: 'EUR',
    lines: [{ partNumber: 'SYN-FX-1', description: 'Test seal', quantity: 2, unitPrice: 100, condition: 'NE' }],
  } as never);
  renderWithStore(`/procurement/${po.id}`, store);
  await userEvent.click(await screen.findByRole('button', { name: 'Submit' }));
  return { store, po };
}
const dlg = () => within(screen.getByRole('dialog'));
const recent = () => new Date().toISOString().slice(0, 10);
// The test store's clock is fixed at 2026-11-30 (renderApp), so the stored rate date must be on or just before it.
const RATE_DATE = '2026-11-29';

describe('FX rate panel in the workflow dialog', () => {
  it('Get ECB rate fetches, labels the source and sends payload.fx on confirm', async () => {
    const body = [{ ...fixture[0], date: RATE_DATE }];
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', f);
    const { store, po } = await eurPoPage();
    const spy = vi.spyOn(store, 'transition');
    await userEvent.click(dlg().getByRole('button', { name: 'Get ECB rate' }));
    expect(await dlg().findByTestId('fx-rate-label')).toHaveTextContent(`Source: Frankfurter (ECB), rate date ${RATE_DATE}`);
    await userEvent.click(dlg().getByRole('button', { name: /^Confirm/ }));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    const payload = spy.mock.calls[0]![3] as { fx: Record<string, unknown> } | undefined;
    expect(payload?.fx).toMatchObject({ fxSource: 'FRANKFURTER_V2_ECB', fxRate: 1.0822, fxRateDate: RATE_DATE });
    await waitFor(() => expect(store.purchaseOrders.get(po.id)?.fx?.fxRate).toBe(1.0822));
    expect(await screen.findByTestId('fx-snapshot')).toHaveTextContent('Frankfurter (ECB)');
  });

  it('offline without a cache: requires a manual rate and reason, never assumes 1:1', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    const { store, po } = await eurPoPage();
    const spy = vi.spyOn(store, 'transition');
    await userEvent.click(dlg().getByRole('button', { name: /^Confirm/ }));
    expect(await dlg().findByRole('alert')).toHaveTextContent('Get the ECB rate');
    expect(spy).not.toHaveBeenCalled();

    await userEvent.click(dlg().getByRole('button', { name: 'Get ECB rate' }));
    await userEvent.type(await dlg().findByLabelText(/^Manual rate/), '1.1');
    await userEvent.click(dlg().getByRole('button', { name: /^Confirm/ }));
    expect(spy).not.toHaveBeenCalled(); // rate without a reason is not a candidate

    await userEvent.type(dlg().getByLabelText(/^Reason for the manual rate/), 'Supplier invoice rate');
    await userEvent.click(dlg().getByRole('button', { name: /^Confirm/ }));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    const payload = spy.mock.calls[0]![3] as { fx: Record<string, unknown> } | undefined;
    expect(payload?.fx).toMatchObject({ fxSource: 'MANUAL', fxRate: 1.1, manualReason: 'Supplier invoice rate' });
    await waitFor(() => expect(store.purchaseOrders.get(po.id)?.fx?.fxSource).toBe('MANUAL'));
    expect(await screen.findByTestId('fx-snapshot')).toHaveTextContent('Manual rate');
  });

  it('offline with a fresh cached rate uses it', async () => {
    localStorage.setItem('aerotrack:fx-cache', JSON.stringify({ v: 1, entries: { EUR: { fxRate: 1.07, fxRateDate: recent(), fxRetrievedAt: new Date().toISOString() } } }));
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await eurPoPage();
    await userEvent.click(dlg().getByRole('button', { name: 'Get ECB rate' }));
    expect(await dlg().findByTestId('fx-rate-label')).toHaveTextContent('1 EUR = 1.07 USD');
    expect(dlg().queryByLabelText(/^Manual rate/)).toBeNull();
  });
});
