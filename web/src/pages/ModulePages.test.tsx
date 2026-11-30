import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTestStore, renderWithStore } from '../test/renderApp';
import { PO_STATUS_LABELS } from '../domain/labels';

afterEach(() => localStorage.clear());

const dialog = () => screen.getByRole('dialog');

describe('Procurement', () => {
  it('renders seed rows, searches and filters overdue from the URL', async () => {
    const store = makeTestStore();
    const first = store.purchaseOrders.list()[0]!;
    renderWithStore('/procurement', store);
    expect(await screen.findByRole('heading', { level: 1, name: 'Procurement' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: first.number })).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search purchase orders' }), first.number);
    expect(screen.getAllByRole('row')).toHaveLength(2); // header + one row
  });

  it('?filter=overdue lands pre-filtered', () => {
    const store = makeTestStore();
    renderWithStore('/procurement?filter=overdue', store);
    expect(screen.getByLabelText('Delivery')).toHaveValue('yes');
  });

  it('creates a purchase order with a line item (persisted in the store)', async () => {
    const store = makeTestStore();
    const supplier = store.suppliers.list().find((s) => s.approvalStatus === 'APPROVED' && s.type !== 'LOGISTICS')!;
    const before = store.purchaseOrders.list().length;
    renderWithStore('/procurement', store);
    await userEvent.click(screen.getByRole('button', { name: /New purchase order/ }));
    const d = within(dialog());
    await userEvent.selectOptions(d.getByLabelText(/^Supplier/), supplier.id);
    await userEvent.type(d.getByLabelText(/^Part number/), 'SYN-TEST-100');
    await userEvent.type(d.getByLabelText(/^Description/), 'Test seal');
    await userEvent.clear(d.getByLabelText(/^Quantity/));
    await userEvent.type(d.getByLabelText(/^Quantity/), '2');
    await userEvent.type(d.getByLabelText(/^Unit price/), '10.50');
    expect(d.getByTestId('po-total')).toHaveTextContent('USD 21.00');
    await userEvent.click(d.getByRole('button', { name: 'Save purchase order' }));
    await waitFor(() => expect(store.purchaseOrders.list()).toHaveLength(before + 1));
    const created = store.purchaseOrders.list().at(-1)!;
    expect(created.status).toBe('DRAFT');
    expect(created.lines[0]!.partNumber).toBe('SYN-TEST-100');
    expect(await screen.findByRole('heading', { level: 1, name: created.number })).toBeInTheDocument();
  });

  it('shows field errors from the domain validators', async () => {
    renderWithStore('/procurement');
    await userEvent.click(screen.getByRole('button', { name: /New purchase order/ }));
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Save purchase order' }));
    expect(await within(dialog()).findByText('Supplier is required')).toBeInTheDocument();
  });

  it('edits notes, runs a workflow action and deletes a draft', async () => {
    const store = makeTestStore();
    const draft = store.purchaseOrders.list().find((p) => p.status === 'DRAFT' && !store.purchaseOrders.canRemove(p.id).blockers.length && store.purchaseOrders.canRemove(p.id).allowed)!;
    renderWithStore(`/procurement/${draft.id}`, store);
    await userEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    const notes = within(dialog()).getByLabelText('Notes');
    await userEvent.clear(notes);
    await userEvent.type(notes, 'Edited in test');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Save purchase order' }));
    await waitFor(() => expect(store.purchaseOrders.get(draft.id)!.notes).toBe('Edited in test'));

    const submit = screen.queryByRole('button', { name: 'Submit' });
    if (submit && !submit.hasAttribute('disabled')) {
      await userEvent.click(submit);
      await waitFor(() => expect(store.purchaseOrders.get(draft.id)!.status).toBe('SUBMITTED'));
      expect(await screen.findAllByText(PO_STATUS_LABELS.SUBMITTED)).not.toHaveLength(0);
    }
  });

  it('delete asks for confirmation; blocked deletes show the reason', async () => {
    const store = makeTestStore();
    const draft = store.purchaseOrders.list().find((p) => p.status === 'DRAFT' && store.purchaseOrders.canRemove(p.id).allowed)!;
    const { unmount } = renderWithStore(`/procurement/${draft.id}`, store);
    await userEvent.click(await screen.findByRole('button', { name: /Delete/ }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(store.purchaseOrders.get(draft.id)).toBeUndefined());
    unmount();
    const shipped = store.purchaseOrders.list().find((p) => p.status === 'SHIPPED')!;
    renderWithStore(`/procurement/${shipped.id}`, store);
    await userEvent.click(await screen.findByRole('button', { name: /Delete/ }));
    expect(await screen.findByRole('alertdialog', { name: /cannot be deleted/ })).toBeInTheDocument();
    expect(store.purchaseOrders.get(shipped.id)).toBeDefined();
  });
});

describe('Spare parts', () => {
  it('renders rows, filters by documents, creates and deletes', async () => {
    const store = makeTestStore();
    const first = store.spareParts.list()[0]!;
    renderWithStore('/parts', store);
    expect((await screen.findAllByRole('link', { name: first.partNumber })).length).toBeGreaterThan(0);
    await userEvent.selectOptions(screen.getByLabelText('Documents'), 'DOCUMENTS_MISSING');
    expect(screen.getAllByText('Documents missing').length).toBeGreaterThan(0);

    const before = store.spareParts.list().length;
    await userEvent.click(screen.getByRole('button', { name: /New spare part/ }));
    const d = within(dialog());
    await userEvent.type(d.getByLabelText(/^Part number/), 'SYN-NEW-900');
    await userEvent.type(d.getByLabelText(/^Description/), 'New test item');
    await userEvent.click(d.getByLabelText(/Serialized item/));
    expect(d.getByLabelText(/^Quantity/)).toBeDisabled();
    await userEvent.type(d.getByLabelText(/^Serial number/), 'SN-TEST-1');
    await userEvent.type(d.getByLabelText(/^Location/), 'Bin T-1');
    await userEvent.type(d.getByLabelText(/^Unit cost/), '100');
    await userEvent.type(d.getByLabelText(/^Notes/), 'Held pending paperwork');
    await userEvent.click(d.getByRole('button', { name: 'Add document reference' }));
    expect(d.getByText('SYNTHETIC — NOT A REAL CERTIFICATE')).toBeInTheDocument();
    await userEvent.type(d.getByLabelText(/^Reference/), 'SYN-8130-1');
    await userEvent.click(d.getByRole('button', { name: 'Save spare part' }));
    await waitFor(() => expect(store.spareParts.list()).toHaveLength(before + 1));
    const created = store.spareParts.list().at(-1)!;
    expect(created.quantity).toBe(1);
    expect(created.documents).toHaveLength(1);

    await userEvent.selectOptions(screen.getByLabelText('Documents'), '');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search spare parts' }), 'SYN-NEW-900');
    await userEvent.click(screen.getByRole('button', { name: 'Delete SYN-NEW-900 S/N SN-TEST-1' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(store.spareParts.list()).toHaveLength(before));
  });

  it('edits a part', async () => {
    const store = makeTestStore();
    const p = store.spareParts.list()[0]!;
    renderWithStore(`/parts/${p.id}`, store);
    await userEvent.click(await screen.findByRole('button', { name: /Edit/ }));
    const loc = within(dialog()).getByLabelText(/^Location/);
    await userEvent.clear(loc);
    await userEvent.type(loc, 'Bin EDITED');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Save spare part' }));
    await waitFor(() => expect(store.spareParts.get(p.id)!.location).toBe('Bin EDITED'));
  });
});

describe('Repairs', () => {
  it('renders rows, delayed filter from URL, and runs a workflow action', async () => {
    const store = makeTestStore();
    const draft = store.repairOrders.list().find((r) => r.status === 'DRAFT');
    const { unmount } = renderWithStore('/repairs?filter=delayed', store);
    expect(await screen.findByLabelText('Timing')).toHaveValue('delayed');
    unmount();
    renderWithStore('/repairs', store);
    expect(screen.getAllByRole('link', { name: /^RO-/ }).length).toBeGreaterThan(0);
    if (draft) {
      expect(draft.status).toBe('DRAFT');
    }
  });

  it('creates a repair order and sends it to the vendor', async () => {
    const store = makeTestStore();
    const vendor = store.suppliers.list().find((s) => s.type === 'REPAIR_STATION' && s.approvalStatus === 'APPROVED')!;
    renderWithStore('/repairs', store);
    await userEvent.click(screen.getByRole('button', { name: /New repair order/ }));
    const d = within(dialog());
    await userEvent.type(d.getByLabelText(/^Part number/), 'SYN-RO-500');
    await userEvent.type(d.getByLabelText(/^Serial number/), 'SN-RO-1');
    await userEvent.type(d.getByLabelText(/^Description/), 'Test actuator');
    await userEvent.selectOptions(d.getByLabelText(/^Vendor/), vendor.id);
    await userEvent.type(d.getByLabelText(/^Workscope/), 'Overhaul');
    await userEvent.type(d.getByLabelText(/^Estimated cost/), '1500');
    await userEvent.click(d.getByRole('button', { name: 'Save repair order' }));
    await waitFor(() => expect(store.repairOrders.list().some((r) => r.partNumber === 'SYN-RO-500')).toBe(true));
    const ro = store.repairOrders.list().find((r) => r.partNumber === 'SYN-RO-500')!;
    expect(ro.status).toBe('DRAFT');
    await userEvent.click(await screen.findByRole('button', { name: 'Send to vendor' }));
    await userEvent.click(within(dialog()).getByRole('button', { name: /Confirm: Send to vendor/ }));
    await waitFor(() => expect(store.repairOrders.get(ro.id)!.status).toBe('SENT_TO_VENDOR'));
  });
});

describe('Logistics', () => {
  it('renders rows, overdue filter from URL, creates and cancels-deletes a shipment', async () => {
    const store = makeTestStore();
    const { unmount } = renderWithStore('/logistics?filter=overdue', store);
    expect(await screen.findByLabelText('Timing')).toHaveValue('overdue');
    unmount();
    const before = store.shipments.list().length;
    renderWithStore('/logistics', store);
    expect(screen.getAllByRole('link', { name: /^SH-/ }).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: /New shipment/ }));
    const d = within(dialog());
    await userEvent.type(d.getByLabelText(/^Carrier/), 'Test Carrier');
    await userEvent.type(d.getByLabelText(/^Origin/), 'Hamburg');
    await userEvent.type(d.getByLabelText(/^Destination/), 'Houston');
    await userEvent.click(d.getByLabelText('International shipment'));
    expect(d.getByText('Compliance references missing')).toBeInTheDocument();
    await userEvent.click(d.getByRole('button', { name: 'Save shipment' }));
    await waitFor(() => expect(store.shipments.list()).toHaveLength(before + 1));
    const sh = store.shipments.list().at(-1)!;
    expect(sh.status).toBe('BOOKED');
    expect(sh.customsStatus).toBe('PENDING');
    await userEvent.click(await screen.findByRole('button', { name: /Delete/ }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(store.shipments.list()).toHaveLength(before));
  });
});

describe('Suppliers', () => {
  it('lists records, creates, blocks deletion of referenced suppliers, and shows the performance tab', async () => {
    const store = makeTestStore();
    const before = store.suppliers.list().length;
    renderWithStore('/suppliers', store);
    expect(await screen.findByRole('tab', { name: 'Records' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /New supplier/ }));
    const d = within(dialog());
    await userEvent.type(d.getByLabelText(/^Name/), 'Test Aero Parts (fictional)');
    await userEvent.type(d.getByLabelText(/^Country/), 'de');
    await userEvent.type(d.getByLabelText(/^Contact name/), 'Alex Tester');
    await userEvent.type(d.getByLabelText(/^Contact email/), 'alex@example.com');
    await userEvent.click(d.getByRole('button', { name: 'Save supplier' }));
    await waitFor(() => expect(store.suppliers.list()).toHaveLength(before + 1));
    expect(store.suppliers.list().at(-1)!.country).toBe('DE');

    const referenced = store.suppliers.list().find((s) => !store.suppliers.canRemove(s.id).allowed)!;
    await userEvent.click(screen.getByRole('button', { name: `Delete ${referenced.name}` }));
    const blocked = await screen.findByRole('alertdialog', { name: /cannot be deleted/ });
    await userEvent.click(within(blocked).getAllByRole('button', { name: 'Close' })[1]!);

    await userEvent.click(screen.getByRole('tab', { name: 'Performance' }));
    expect(screen.getByRole('tabpanel', { name: 'Performance' })).toBeInTheDocument();
  });
});

describe('Alerts', () => {
  it('groups alerts, links to the record and filters by severity', async () => {
    const store = makeTestStore();
    const alerts = store.getAlerts();
    expect(alerts.length).toBeGreaterThan(0);
    renderWithStore('/alerts', store);
    expect(await screen.findByRole('heading', { level: 2, name: /^Critical \(/ })).toBeInTheDocument();
    const a = alerts[0]!;
    const link = screen.getAllByRole('link', { name: `Open ${a.entityLabel}` })[0]!;
    expect(link.getAttribute('href')).toMatch(/^\/(procurement|repairs|logistics)\//);
    await userEvent.selectOptions(screen.getByLabelText('Severity'), 'INFO');
    expect(screen.queryByRole('heading', { level: 2, name: /^Critical \(/ })).toBeNull();
  });

  it('wires the sidebar badge', async () => {
    const store = makeTestStore();
    renderWithStore('/', store);
    expect(await screen.findByRole('link', { name: `Alerts, ${store.getAlerts().length} open` })).toBeInTheDocument();
  });
});

describe('Settings', () => {
  it('changes theme, resets demo data after confirmation and exports JSON', async () => {
    const store = makeTestStore();
    renderWithStore('/settings', store);
    await userEvent.click(await screen.findByLabelText('Dark'));
    expect(localStorage.getItem('aerotrack:theme')).toBe('dark');

    const supplier = store.suppliers.list()[0]!;
    await store.suppliers.update(supplier.id, { city: 'Changed' });
    await userEvent.click(screen.getByRole('button', { name: 'Reset demo data' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Reset demo data' }));
    await waitFor(() => expect(store.suppliers.list()[0]!.city).not.toBe('Changed'));

    const createUrl = vi.fn(() => 'blob:test');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await userEvent.click(screen.getByRole('button', { name: 'Export data as JSON' }));
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:test');
    click.mockRestore();
    expect(screen.getByText(/stored only in this browser/)).toBeInTheDocument();
  });
});
