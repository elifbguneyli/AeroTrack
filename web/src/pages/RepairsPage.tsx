import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { DataTable, type Column, type TableFilter } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/useToast';
import { useCollection, useStore, useToday } from '../hooks';
import {
  BER_REFERENCE_VALUE_LABEL, BER_SUGGESTION_TEXT, OUTCOME_FIELD_LABEL, PRIORITY_LABELS, REPAIR_ITEM_TYPE_LABELS,
  REPAIR_OUTCOME_LABELS, RO_STATUS_LABELS, SUPPLIER_APPROVAL_LABELS, SYNTHETIC_VALUE_HELPER,
} from '../domain/labels';
import {
  customerDelayDays, isBerSuggested, isRoDelayed, isRoOpen, isSupplierBlocked, quoteExceedsEstimate, repairTatDays, roDaysLate,
  shopTatDays, shopTatExclDelayDays, supplierBlockedMessage, supplierWarning, totalTatDays,
} from '../domain/rules';
import { addDays } from '../domain/dates';
import { PRIORITIES, REPAIR_ITEM_TYPES, RO_STATUSES, type RepairOrder } from '../domain/types';
import { editableFields } from '../domain/workflows';
import type { RepairOrderInput } from '../data/repository';
import { BER_THRESHOLD_PERCENT } from '../domain/constants';
import { DeleteFlow, type DeleteTarget } from './shared/DeleteFlow';
import { FxSnapshotView } from './shared/FxRatePanel';
import { WorkflowActions } from './shared/WorkflowActions';
import { ActivityList, BackLink, Facts, NotFound } from './shared/detail';
import { Field, FormModal } from './shared/form';
import { applyError, unmappedErrors, useForm } from './shared/formState';
import { useUrlFilters } from './shared/urlFilters';
import { PRIORITY_TONE, RO_TONE, fmtDate, fmtMoney, num, options, str } from './shared/format';

const itemLabel = (r: RepairOrder) => `${r.partNumber} / ${r.serialNumber}`;

function RoForm({ ro, onClose, onSaved }: { ro?: RepairOrder | undefined; onClose: () => void; onSaved: (r: RepairOrder) => void }) {
  const store = useStore();
  const today = useToday();
  const { notify } = useToast();
  const vendors = useCollection('suppliers').filter((s) => s.type === 'REPAIR_STATION');
  const parts = useCollection('spareParts').filter((p) => p.isSerialized);
  const allowed = ro ? editableFields('repairOrders', ro.status) : 'ALL';
  const locked = allowed !== 'ALL';
  const form = useForm({
    itemType: ro?.itemType ?? 'COMPONENT',
    partNumber: ro?.partNumber ?? '',
    serialNumber: ro?.serialNumber ?? '',
    description: ro?.description ?? '',
    sparePartId: ro?.sparePartId ?? '',
    vendorId: ro?.vendorId ?? '',
    priority: ro?.priority ?? 'ROUTINE',
    workscope: ro?.workscope ?? '',
    removalReason: ro?.removalReason ?? '',
    removalDate: ro?.removalDate ?? '',
    expectedCompletionDate: ro?.expectedCompletionDate ?? addDays(today, 30),
    contractedTatDays: ro?.contractedTatDays !== undefined ? String(ro.contractedTatDays) : '',
    estimatedCost: ro ? String(ro.estimatedCost) : '',
    isWarrantyClaim: ro?.isWarrantyClaim ?? false,
    aircraftRef: ro?.aircraftRef ?? '',
    notes: ro?.notes ?? '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const vendor = vendors.find((s) => s.id === form.values.vendorId);

  const save = async () => {
    setFormError(null);
    const v = form.values;
    const input: RepairOrderInput = {
      itemType: v.itemType as RepairOrder['itemType'],
      partNumber: v.partNumber.trim().toUpperCase(),
      serialNumber: v.serialNumber.trim(),
      description: v.description.trim(),
      sparePartId: str(v.sparePartId),
      vendorId: v.vendorId,
      priority: v.priority as RepairOrder['priority'],
      workscope: v.workscope.trim(),
      removalReason: str(v.removalReason),
      removalDate: str(v.removalDate),
      expectedCompletionDate: v.expectedCompletionDate,
      contractedTatDays: num(v.contractedTatDays),
      estimatedCost: num(v.estimatedCost) as number,
      isWarrantyClaim: v.isWarrantyClaim === true,
      aircraftRef: str(v.aircraftRef),
      notes: str(v.notes),
    };
    try {
      let saved: RepairOrder;
      if (ro) saved = await store.repairOrders.update(ro.id, locked ? { notes: input.notes } : input);
      else saved = await store.repairOrders.create(input);
      notify({ tone: 'success', title: ro ? `${saved.number} saved` : `${saved.number} created` });
      onSaved(saved);
    } catch (e) {
      setFormError(applyError(e, form));
    }
  };
  const d = locked;
  return (
    <FormModal title={ro ? `Edit ${ro.number}` : 'New repair order'} description={locked ? 'This repair order has concluded: only notes can be changed.' : undefined}
      submitLabel="Save repair order" dirty={form.dirty} onClose={onClose} onSubmit={save} formError={formError} extraErrors={unmappedErrors(form)}>
      <div className="form-grid">
        <Field form={form} name="itemType" label="Item type" type="select" required disabled={d} options={options(REPAIR_ITEM_TYPES, REPAIR_ITEM_TYPE_LABELS)} />
        <Field form={form} name="priority" label="Priority" type="select" required disabled={d} options={options(PRIORITIES, PRIORITY_LABELS)} />
        <Field form={form} name="partNumber" label="Part number" required disabled={d} hint={SYNTHETIC_VALUE_HELPER} />
        <Field form={form} name="serialNumber" label="Serial number" required disabled={d} />
        <div className="span-2"><Field form={form} name="description" label="Description" required disabled={d} /></div>
        <div className="span-2">
          <Field form={form} name="vendorId" label="Vendor (repair shop)" type="select" required disabled={d}
            options={vendors.map((s) => ({ value: s.id, label: `${s.name} — ${SUPPLIER_APPROVAL_LABELS[s.approvalStatus]}` }))} />
          {vendor && isSupplierBlocked(vendor) && <p className="danger-text" role="alert">{supplierBlockedMessage(vendor)}</p>}
          {vendor && !isSupplierBlocked(vendor) && supplierWarning(vendor) && <p className="warn-text">{supplierWarning(vendor)}</p>}
        </div>
        <div className="span-2">
          <Field form={form} name="sparePartId" label="Linked spare part (optional)" type="select" disabled={d}
            options={parts.map((p) => ({ value: p.id, label: `${p.partNumber} S/N ${p.serialNumber ?? ''}` }))} />
        </div>
        <div className="span-2"><Field form={form} name="workscope" label="Workscope" required disabled={d} /></div>
        <Field form={form} name="removalReason" label="Removal reason" disabled={d} />
        <Field form={form} name="removalDate" label="Removal date" type="date" disabled={d} />
        <Field form={form} name="expectedCompletionDate" label="Expected completion date" type="date" required disabled={d} />
        <Field form={form} name="contractedTatDays" label="Contracted TAT (days)" type="number" step="1" disabled={d} hint="Defaults from the vendor when blank." />
        <Field form={form} name="estimatedCost" label="Estimated cost (USD)" type="number" step="0.01" required disabled={d} />
        <Field form={form} name="aircraftRef" label="Aircraft reference" disabled={d} hint="Synthetic, e.g. XX-SYN07" />
        <div className="span-2"><Field form={form} name="isWarrantyClaim" label="Warranty claim (commercial basis)" type="checkbox" disabled={d} /></div>
        <div className="span-2"><Field form={form} name="notes" label="Notes" type="textarea" /></div>
      </div>
    </FormModal>
  );
}

function RoList() {
  const ros = useCollection('repairOrders');
  const suppliers = useCollection('suppliers');
  const today = useToday();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const url = useUrlFilters(['type', 'status', 'vendor', 'priority', 'timing'], { delayed: { timing: 'delayed' }, open: { timing: 'open' } });
  const vendorName = (id: string) => suppliers.find((s) => s.id === id)?.name ?? '—';
  const columns: Column<RepairOrder>[] = [
    { key: 'number', header: 'RO number', sortValue: (r) => r.number, cell: (r) => <Link to={`/repairs/${r.id}`}>{r.number}</Link> },
    { key: 'type', header: 'Type', sortValue: (r) => r.itemType, cell: (r) => REPAIR_ITEM_TYPE_LABELS[r.itemType] },
    { key: 'item', header: 'Item (P/N / S/N)', sortValue: (r) => itemLabel(r), cell: (r) => itemLabel(r) },
    { key: 'vendor', header: 'Vendor', sortValue: (r) => vendorName(r.vendorId), cell: (r) => vendorName(r.vendorId) },
    { key: 'priority', header: 'Priority', sortValue: (r) => PRIORITIES.indexOf(r.priority), cell: (r) => <StatusBadge tone={PRIORITY_TONE[r.priority]} label={PRIORITY_LABELS[r.priority]} /> },
    { key: 'status', header: 'Status', sortValue: (r) => RO_STATUSES.indexOf(r.status), cell: (r) => <StatusBadge tone={RO_TONE[r.status]} label={RO_STATUS_LABELS[r.status]} /> },
    { key: 'est', header: 'Est. cost', numeric: true, sortValue: (r) => r.estimatedCost, cell: (r) => fmtMoney(r.estimatedCost) },
    {
      key: 'exp', header: 'Expected completion', sortValue: (r) => r.expectedCompletionDate,
      cell: (r) => isRoDelayed(r, today) ? <span className="cell-overdue">{r.expectedCompletionDate} ({roDaysLate(r, today)} d late)</span> : r.expectedCompletionDate,
    },
    { key: 'tat', header: 'Shop TAT (days)', numeric: true, sortValue: (r) => shopTatDays(r) ?? null, cell: (r) => shopTatDays(r) ?? '—' },
  ];
  const filters: TableFilter<RepairOrder>[] = [
    { id: 'type', label: 'Type', allLabel: 'All types', options: options(REPAIR_ITEM_TYPES, REPAIR_ITEM_TYPE_LABELS), predicate: (r, v) => r.itemType === v },
    { id: 'status', label: 'Status', allLabel: 'All statuses', options: options(RO_STATUSES, RO_STATUS_LABELS), predicate: (r, v) => r.status === v },
    { id: 'vendor', label: 'Vendor', allLabel: 'All vendors', options: suppliers.filter((s) => s.type === 'REPAIR_STATION').map((s) => ({ value: s.id, label: s.name })), predicate: (r, v) => r.vendorId === v },
    { id: 'priority', label: 'Priority', allLabel: 'All priorities', options: options(PRIORITIES, PRIORITY_LABELS), predicate: (r, v) => r.priority === v },
    { id: 'timing', label: 'Timing', allLabel: 'All orders', options: [{ value: 'delayed', label: 'Delayed only' }, { value: 'open', label: 'Open only' }], predicate: (r, v) => (v === 'delayed' ? isRoDelayed(r, today) : isRoOpen(r)) },
  ];
  return (
    <>
      <PageHeader title="Repairs" description="Engine and component repair orders with vendors."
        actions={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" /> New repair order</button>} />
      <DataTable columns={columns} rows={[...ros]} getRowKey={(r) => r.id} caption="Repair orders" entityLabel="repair orders"
        searchLabel="Search repair orders" searchText={(r) => [r.number, r.partNumber, r.serialNumber, r.description, vendorName(r.vendorId)].join(' ')}
        key={url.key} initialFilters={url.initial}
        filters={filters} onRowClick={(r) => navigate(`/repairs/${r.id}`)} rowActionLabel={(r) => `View ${r.number}`}
        emptyMessage="Create a repair order to track a unit at a vendor."
        emptyAction={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>New repair order</button>} />
      {creating && <RoForm onClose={() => setCreating(false)} onSaved={(r) => { setCreating(false); navigate(`/repairs/${r.id}`); }} />}
    </>
  );
}

function RoDetail({ id }: { id: string }) {
  const ros = useCollection('repairOrders');
  const suppliers = useCollection('suppliers');
  const parts = useCollection('spareParts');
  const shipments = useCollection('shipments');
  const today = useToday();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [del, setDel] = useState<DeleteTarget | null>(null);
  const ro = ros.find((r) => r.id === id);
  if (!ro) return <NotFound to="/repairs" noun="Repair order" />;
  const vendor = suppliers.find((s) => s.id === ro.vendorId);
  const part = ro.sparePartId ? parts.find((p) => p.id === ro.sparePartId) : undefined;
  const total = totalTatDays(ro);
  const shop = shopTatDays(ro);
  const reference = part?.unitCost;
  const berHint = reference !== undefined && isBerSuggested(ro.quotedCost, reference, BER_THRESHOLD_PERCENT);
  const linked = shipments.filter((s) => s.repairOrderId === ro.id);
  const timeline: [string, string | undefined][] = [
    ['Removal', ro.removalDate], ['Sent to vendor', ro.sentDate], ['Received by vendor', ro.vendorReceivedDate],
    ['Quote received', ro.quoteReceivedDate], ['Quote approved', ro.quoteApprovedDate], ['Repair completed (vendor-reported)', ro.completedDate],
    ['Received back', ro.returnedDate], ['Closed', ro.closedDate],
  ];
  return (
    <>
      <BackLink to="/repairs">All repair orders</BackLink>
      <PageHeader title={ro.number} description={`${itemLabel(ro)} — ${ro.description}`}
        actions={<>
          <button type="button" className="btn" onClick={() => setEditing(true)}><Pencil size={16} aria-hidden="true" /> Edit</button>
          <button type="button" className="btn btn-danger-outline" onClick={() => setDel({ id: ro.id, label: ro.number })}><Trash2 size={16} aria-hidden="true" /> Delete</button>
        </>} />
      {vendor && isSupplierBlocked(vendor) && <p className="danger-text" role="alert">{supplierBlockedMessage(vendor)}</p>}
      {isRoDelayed(ro, today) && <p className="danger-text">Delayed: expected completion was {ro.expectedCompletionDate} ({roDaysLate(ro, today)} days ago).</p>}
      <section className="card section" aria-labelledby="ro-sum">
        <h2 id="ro-sum">Summary</h2>
        <Facts items={[
          ['Status', <StatusBadge key="s" tone={RO_TONE[ro.status]} label={RO_STATUS_LABELS[ro.status]} />],
          ['Priority', <StatusBadge key="p" tone={PRIORITY_TONE[ro.priority]} label={PRIORITY_LABELS[ro.priority]} />],
          ['Type', REPAIR_ITEM_TYPE_LABELS[ro.itemType]],
          ['Vendor', vendor ? <Link key="v" to={`/suppliers/${vendor.id}`}>{vendor.name}</Link> : '—'],
          ['Workscope', ro.workscope],
          ['Removal reason', ro.removalReason],
          [OUTCOME_FIELD_LABEL, ro.outcome ? REPAIR_OUTCOME_LABELS[ro.outcome] : undefined],
          ['Warranty claim', ro.isWarrantyClaim ? 'Yes' : 'No'],
          ['Contracted TAT (days)', ro.contractedTatDays],
          ['Expected completion', fmtDate(ro.expectedCompletionDate)],
          ['Linked spare part', part ? <Link key="sp" to={`/parts/${part.id}`}>{itemLabel(ro)}</Link> : undefined],
          ['Reason / close note', ro.closeReason],
          ['Notes', ro.notes],
        ]} />
      </section>
      <section className="card section" aria-labelledby="ro-cost">
        <h2 id="ro-cost">Costs and turnaround</h2>
        <Facts items={[
          ['Currency', ro.currency],
          ['Estimated cost', fmtMoney(ro.estimatedCost, ro.currency)],
          ['Quoted cost', fmtMoney(ro.quotedCost, ro.currency)],
          ['Final cost', fmtMoney(ro.finalCost, ro.currency)],
          ['Quote exchange rate snapshot', ro.quotedFx ? <FxSnapshotView key="qfx" snapshot={ro.quotedFx} /> : undefined],
          ['Final exchange rate snapshot', ro.finalFx ? <FxSnapshotView key="ffx" snapshot={ro.finalFx} /> : undefined],
          ['Shop TAT', shop !== undefined ? `${shop} days (vendor received to completed)` : undefined],
          ['Shop TAT excl. customer delay', shopTatExclDelayDays(ro) !== undefined ? `${shopTatExclDelayDays(ro)} days (customer delay ${customerDelayDays(ro) ?? 0} d)` : undefined],
          ['Total TAT', total ? `${total.days} days (from ${total.from === 'removal' ? 'removal' : 'sent'})` : undefined],
          ['Sent to received back', repairTatDays(ro) !== undefined ? `${repairTatDays(ro)} days` : undefined],
        ]} />
        {quoteExceedsEstimate(ro) && <p className="warn-text">The quoted cost is above the estimate.</p>}
        {berHint && reference !== undefined && (
          <p className="warn-text">{BER_SUGGESTION_TEXT}. {BER_REFERENCE_VALUE_LABEL}: {fmtMoney(reference)} (quote is at least {BER_THRESHOLD_PERCENT}% of it).</p>
        )}
      </section>
      <section className="card section" aria-labelledby="ro-actions">
        <h2 id="ro-actions">Status actions</h2>
        <WorkflowActions kind="REPAIR_ORDER" entity={ro} supplier={vendor} />
      </section>
      <section className="card section" aria-labelledby="ro-dates">
        <h2 id="ro-dates">Dates</h2>
        <ol className="timeline">
          {timeline.map(([k, v]) => <li key={k}><time>{v ?? '—'}</time><span>{k}</span></li>)}
        </ol>
      </section>
      {linked.length > 0 && (
        <section className="card section" aria-labelledby="ro-ships">
          <h2 id="ro-ships">Linked shipments</h2>
          <ul>{linked.map((s) => <li key={s.id}><Link to={`/logistics/${s.id}`}>{s.number}</Link></li>)}</ul>
        </section>
      )}
      <ActivityList entityId={ro.id} />
      {editing && <RoForm ro={ro} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      <DeleteFlow collection="repairOrders" target={del} noun="repair order" onClose={() => setDel(null)} onDeleted={() => navigate('/repairs')} />
    </>
  );
}

export default function RepairsPage() {
  const { '*': id } = useParams();
  return id ? <RoDetail id={id} /> : <RoList />;
}
