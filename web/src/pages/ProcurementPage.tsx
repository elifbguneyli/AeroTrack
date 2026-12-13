import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { DataTable, type Column, type TableFilter } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/useToast';
import { useCollection, useStore, useToday } from '../hooks';
import {
  CONDITION_LABELS, PO_STATUS_LABELS, PRIORITY_LABELS, SUPPLIER_APPROVAL_LABELS, SYNTHETIC_VALUE_HELPER,
  CONDITION_FIELD_LABEL, CONDITION_HELPER_TEXT,
} from '../domain/labels';
import { isPoOverdue, isSupplierBlocked, lineTotal, poDaysOverdue, poTotal, round2, supplierBlockedMessage, supplierWarning } from '../domain/rules';
import { addDays } from '../domain/dates';
import { CONDITION_CODES, CURRENCY_CODES, type CurrencyCode, PO_STATUSES, PRIORITIES, type PurchaseOrder, type Supplier } from '../domain/types';
import { editableFields, type TransitionPayload } from '../domain/workflows';
import type { PurchaseOrderInput } from '../data/repository';
import { DeleteFlow, type DeleteTarget } from './shared/DeleteFlow';
import { FxSnapshotView } from './shared/FxRatePanel';
import { WorkflowActions } from './shared/WorkflowActions';
import { ActivityList, BackLink, Facts, NotFound } from './shared/detail';
import { Field, FormModal } from './shared/form';
import { applyError, unmappedErrors, useForm } from './shared/formState';
import { useUrlFilters } from './shared/urlFilters';
import { PO_TONE, PRIORITY_TONE, fmtDate, fmtMoney, num, options, str } from './shared/format';

void ({} as TransitionPayload);

interface LineRow {
  id?: string;
  partNumber: string;
  description: string;
  quantity: string;
  unitPrice: string;
  condition: string;
}
const blankLine = (): LineRow => ({ partNumber: '', description: '', quantity: '1', unitPrice: '', condition: 'NE' });

function PoForm({ po, onClose, onSaved }: { po?: PurchaseOrder | undefined; onClose: () => void; onSaved: (po: PurchaseOrder) => void }) {
  const store = useStore();
  const today = useToday();
  const { notify } = useToast();
  const suppliers = useCollection('suppliers').filter((s) => s.type !== 'LOGISTICS');
  const allowed = po ? editableFields('purchaseOrders', po.status) : 'ALL';
  const can = (f: string) => allowed === 'ALL' || allowed.includes(f);
  const form = useForm({
    supplierId: po?.supplierId ?? '',
    priority: po?.priority ?? 'ROUTINE',
    orderDate: po?.orderDate ?? today,
    promisedDeliveryDate: po?.promisedDeliveryDate ?? addDays(today, 14),
    currency: po?.currency ?? 'USD',
    shippingCost: po?.shippingCost !== undefined ? String(po.shippingCost) : '',
    aircraftRef: po?.aircraftRef ?? '',
    notes: po?.notes ?? '',
  });
  const [lines, setLines] = useState<LineRow[]>(
    po ? po.lines.map((l) => ({ id: l.id, partNumber: l.partNumber, description: l.description, quantity: String(l.quantity), unitPrice: String(l.unitPrice), condition: l.condition })) : [blankLine()],
  );
  const [formError, setFormError] = useState<string | null>(null);
  const linesLocked = !can('lines');
  const supplier = suppliers.find((s) => s.id === form.values.supplierId);
  const total = poTotal({
    lines: lines.map((l) => ({ quantity: Number(l.quantity) || 0, unitPrice: Number(l.unitPrice) || 0 })) as PurchaseOrder['lines'],
    ...(num(form.values.shippingCost) !== undefined ? { shippingCost: Number(form.values.shippingCost) || 0 } : {}),
  });

  const setLine = (i: number, k: keyof LineRow, v: string) => {
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
    form.touch();
  };

  const save = async () => {
    setFormError(null);
    const v = form.values;
    const input: PurchaseOrderInput = {
      supplierId: v.supplierId,
      priority: v.priority as PurchaseOrder['priority'],
      orderDate: v.orderDate,
      promisedDeliveryDate: v.promisedDeliveryDate,
      currency: v.currency as CurrencyCode,
      shippingCost: num(v.shippingCost),
      aircraftRef: str(v.aircraftRef),
      notes: str(v.notes),
      lines: lines.map((l) => ({
        ...(l.id ? { id: l.id } : {}),
        partNumber: l.partNumber.trim().toUpperCase(),
        description: l.description.trim(),
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        condition: l.condition as PurchaseOrder['lines'][number]['condition'],
      })),
    };
    try {
      let saved: PurchaseOrder;
      if (po) {
        const patch: Record<string, unknown> = {};
        for (const [k, val] of Object.entries(input)) if (can(k)) patch[k] = val;
        saved = await store.purchaseOrders.update(po.id, patch as Partial<PurchaseOrderInput>);
      } else saved = await store.purchaseOrders.create(input);
      notify({ tone: 'success', title: po ? `${saved.number} saved` : `${saved.number} created` });
      onSaved(saved);
    } catch (e) {
      setFormError(applyError(e, form));
    }
  };

  return (
    <FormModal
      title={po ? `Edit ${po.number}` : 'New purchase order'}
      description={po && allowed !== 'ALL' ? 'This order is no longer a draft: only the unlocked fields can be changed.' : undefined}
      submitLabel="Save purchase order"
      dirty={form.dirty}
      onClose={onClose}
      onSubmit={save}
      formError={formError}
      extraErrors={unmappedErrors(form)}
    >
      <div className="form-grid">
        <div className="span-2">
          <Field form={form} name="supplierId" label="Supplier" type="select" required disabled={!can('supplierId')}
            options={suppliers.map((s) => ({ value: s.id, label: `${s.name} — ${SUPPLIER_APPROVAL_LABELS[s.approvalStatus]}` }))} />
          {supplier && isSupplierBlocked(supplier) && <p className="danger-text" role="alert">{supplierBlockedMessage(supplier)}</p>}
          {supplier && !isSupplierBlocked(supplier) && supplierWarning(supplier) && <p className="warn-text">{supplierWarning(supplier)}</p>}
        </div>
        <Field form={form} name="priority" label="Priority" type="select" required disabled={!can('priority')} options={options(PRIORITIES, PRIORITY_LABELS)} />
        <Field form={form} name="aircraftRef" label="Aircraft reference" hint="Synthetic, e.g. XX-SYN07" disabled={!can('aircraftRef')} />
        <Field form={form} name="orderDate" label="Order date" type="date" required disabled={!can('orderDate')} />
        <Field form={form} name="promisedDeliveryDate" label="Promised delivery date" type="date" required disabled={!can('promisedDeliveryDate')} />
        <Field form={form} name="currency" label="Currency" type="select" required disabled={!can('currency')} options={CURRENCY_CODES.map((c) => ({ value: c, label: c }))}
          hint="Prices are entered in this currency. For a non-USD order the USD amount is fixed with a rate when the order is submitted." />
        <Field form={form} name="shippingCost" label={`Shipping cost (${form.values.currency})`} type="number" step="0.01" disabled={!can('shippingCost')} />
        <div className="span-2"><Field form={form} name="notes" label="Notes" type="textarea" disabled={!can('notes')} /></div>
      </div>

      <fieldset className="sub-list" disabled={linesLocked}>
        <legend>Line items</legend>
        <p className="field-hint">{SYNTHETIC_VALUE_HELPER}</p>
        {form.errors.lines && <p className="field-error">{form.errors.lines}</p>}
        {lines.map((l, i) => {
          const err = (k: string) => form.errors[`lines.${i}.${k}`];
          return (
            <div key={l.id ?? i} className="sub-row" role="group" aria-label={`Line ${i + 1}`}>
              <div className="sub-row-head">
                <span>Line {i + 1}</span>
                <button type="button" className="btn btn-ghost" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1}
                  onClick={() => { setLines((ls) => ls.filter((_, j) => j !== i)); form.touch(); }}>
                  <Trash2 size={16} aria-hidden="true" /> Remove
                </button>
              </div>
              <div className="form-grid">
                <LineInput label="Part number" value={l.partNumber} error={err('partNumber')} onChange={(v) => setLine(i, 'partNumber', v)} required />
                <LineInput label="Description" value={l.description} error={err('description')} onChange={(v) => setLine(i, 'description', v)} required />
                <LineInput label="Quantity" type="number" step="1" value={l.quantity} error={err('quantity')} onChange={(v) => setLine(i, 'quantity', v)} required />
                <LineInput label={`Unit price (${form.values.currency})`} type="number" step="0.01" value={l.unitPrice} error={err('unitPrice')} onChange={(v) => setLine(i, 'unitPrice', v)} required />
                <LineInput label={CONDITION_FIELD_LABEL} hint={CONDITION_HELPER_TEXT} value={l.condition} error={err('condition')} onChange={(v) => setLine(i, 'condition', v)} required
                  select={CONDITION_CODES.map((c) => ({ value: c, label: CONDITION_LABELS[c] }))} />
                <p className="row-total" aria-label={`Line ${i + 1} total`}>Line total: {fmtMoney(lineTotal({ quantity: Number(l.quantity) || 0, unitPrice: Number(l.unitPrice) || 0 }), form.values.currency)}</p>
              </div>
            </div>
          );
        })}
        <button type="button" className="btn" onClick={() => { setLines((ls) => [...ls, blankLine()]); form.touch(); }}>
          <Plus size={16} aria-hidden="true" /> Add line
        </button>
      </fieldset>
      <p className="row-total" data-testid="po-total">Order total: {fmtMoney(round2(total), form.values.currency)}</p>
    </FormModal>
  );
}

import { FormField } from '../components/FormField';
function LineInput({ label, value, onChange, error, required, type = 'text', step, hint, select }: {
  label: string; value: string; onChange: (v: string) => void; error?: string | undefined; required?: boolean; type?: string; step?: string; hint?: string; select?: { value: string; label: string }[];
}) {
  return (
    <FormField label={label} required={required} error={error} hint={hint}>
      {(p) =>
        select ? (
          <select {...p} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
            {select.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ) : (
          <input {...p} className="input" type={type} step={step} value={value} onChange={(e) => onChange(e.target.value)} />
        )
      }
    </FormField>
  );
}

// ------------------------------------------------------------------ list
function PoList() {
  const pos = useCollection('purchaseOrders');
  const suppliers = useCollection('suppliers');
  const today = useToday();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const url = useUrlFilters(['status', 'priority', 'supplier', 'overdue'], { overdue: { overdue: 'yes' } });
  const name = (id: string) => suppliers.find((s) => s.id === id)?.name ?? '—';

  const columns: Column<PurchaseOrder>[] = [
    { key: 'number', header: 'PO number', sortValue: (p) => p.number, cell: (p) => <Link to={`/procurement/${p.id}`}>{p.number}</Link> },
    { key: 'supplier', header: 'Supplier', sortValue: (p) => name(p.supplierId), cell: (p) => name(p.supplierId) },
    { key: 'priority', header: 'Priority', sortValue: (p) => PRIORITIES.indexOf(p.priority), cell: (p) => <StatusBadge tone={PRIORITY_TONE[p.priority]} label={PRIORITY_LABELS[p.priority]} /> },
    { key: 'status', header: 'Status', sortValue: (p) => PO_STATUSES.indexOf(p.status), cell: (p) => <StatusBadge tone={PO_TONE[p.status]} label={PO_STATUS_LABELS[p.status]} /> },
    { key: 'orderDate', header: 'Order date', sortValue: (p) => p.orderDate },
    {
      key: 'promised', header: 'Promised', sortValue: (p) => p.promisedDeliveryDate,
      cell: (p) => isPoOverdue(p, today)
        ? <span className="cell-overdue">{p.promisedDeliveryDate} ({poDaysOverdue(p, today)} d overdue)</span>
        : p.promisedDeliveryDate,
    },
    { key: 'total', header: 'Total', numeric: true, sortValue: (p) => poTotal(p), cell: (p) => fmtMoney(poTotal(p)) },
  ];
  const filters: TableFilter<PurchaseOrder>[] = [
    { id: 'status', label: 'Status', allLabel: 'All statuses', options: options(PO_STATUSES, PO_STATUS_LABELS), predicate: (p, v) => p.status === v },
    { id: 'priority', label: 'Priority', allLabel: 'All priorities', options: options(PRIORITIES, PRIORITY_LABELS), predicate: (p, v) => p.priority === v },
    { id: 'supplier', label: 'Supplier', allLabel: 'All suppliers', options: suppliers.map((s) => ({ value: s.id, label: s.name })), predicate: (p, v) => p.supplierId === v },
    { id: 'overdue', label: 'Delivery', allLabel: 'All orders', options: [{ value: 'yes', label: 'Overdue only' }], predicate: (p) => isPoOverdue(p, today) },
  ];
  return (
    <>
      <PageHeader title="Procurement" description="Purchase orders and supplier deliveries."
        actions={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" /> New purchase order</button>} />
      <DataTable
        columns={columns} rows={[...pos]} getRowKey={(p) => p.id} caption="Purchase orders" entityLabel="purchase orders"
        searchLabel="Search purchase orders" searchText={(p) => [p.number, name(p.supplierId), ...p.lines.flatMap((l) => [l.partNumber, l.description])].join(' ')}
        key={url.key} initialFilters={url.initial}
        filters={filters} onRowClick={(p) => navigate(`/procurement/${p.id}`)} rowActionLabel={(p) => `View ${p.number}`}
        emptyMessage="Create the first purchase order to start tracking deliveries."
        emptyAction={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>New purchase order</button>}
      />
      {creating && <PoForm onClose={() => setCreating(false)} onSaved={(p) => { setCreating(false); navigate(`/procurement/${p.id}`); }} />}
    </>
  );
}

// ---------------------------------------------------------------- detail
function PoDetail({ id }: { id: string }) {
  const store = useStore();
  const pos = useCollection('purchaseOrders');
  const suppliers = useCollection('suppliers');
  const shipments = useCollection('shipments');
  const today = useToday();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [del, setDel] = useState<DeleteTarget | null>(null);
  const po = pos.find((p) => p.id === id);
  if (!po) return <NotFound to="/procurement" noun="Purchase order" />;
  const supplier: Supplier | undefined = suppliers.find((s) => s.id === po.supplierId);
  const guard = store.purchaseOrders.canRemove(po.id);
  const linked = shipments.filter((s) => s.purchaseOrderId === po.id);
  void guard;
  return (
    <>
      <BackLink to="/procurement">All purchase orders</BackLink>
      <PageHeader
        title={po.number}
        description={supplier ? `${supplier.name}` : undefined}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setEditing(true)}><Pencil size={16} aria-hidden="true" /> Edit</button>
            <button type="button" className="btn btn-danger-outline" onClick={() => setDel({ id: po.id, label: po.number })}><Trash2 size={16} aria-hidden="true" /> Delete</button>
          </>
        }
      />
      {supplier && isSupplierBlocked(supplier) && <p className="danger-text" role="alert">{supplierBlockedMessage(supplier)}</p>}
      {supplier && !isSupplierBlocked(supplier) && supplierWarning(supplier) && <p className="warn-text">{supplierWarning(supplier)}</p>}
      <section className="card section" aria-labelledby="po-summary">
        <h2 id="po-summary">Summary</h2>
        <Facts items={[
          ['Status', <StatusBadge key="s" tone={PO_TONE[po.status]} label={PO_STATUS_LABELS[po.status]} />],
          ['Priority', <StatusBadge key="p" tone={PRIORITY_TONE[po.priority]} label={PRIORITY_LABELS[po.priority]} />],
          ['Supplier', supplier ? <Link key="sup" to={`/suppliers/${supplier.id}`}>{supplier.name}</Link> : '—'],
          ['Order date', fmtDate(po.orderDate)],
          ['Promised delivery', isPoOverdue(po, today) ? <span key="pd" className="cell-overdue">{po.promisedDeliveryDate} ({poDaysOverdue(po, today)} d overdue)</span> : fmtDate(po.promisedDeliveryDate)],
          ['Original promise', fmtDate(po.originalPromisedDate)],
          ['Actual delivery', fmtDate(po.actualDeliveryDate)],
          ['Shipping cost', fmtMoney(po.shippingCost, po.currency)],
          ['Total', fmtMoney(poTotal(po), po.currency)],
          ['Currency', po.currency],
          ['Exchange rate snapshot', po.fx ? <FxSnapshotView key="fx" snapshot={po.fx} /> : po.currency !== 'USD' ? 'Fixed when the order is submitted' : undefined],
          ['Aircraft reference', po.aircraftRef],
          ['Cancel reason', po.cancelReason],
          ['Notes', po.notes],
        ]} />
      </section>
      <section className="card section" aria-labelledby="po-actions">
        <h2 id="po-actions">Status actions</h2>
        <WorkflowActions kind="PURCHASE_ORDER" entity={po} supplier={supplier} />
      </section>
      <section className="card section" aria-labelledby="po-lines">
        <h2 id="po-lines">Line items</h2>
        <div className="scroll-x">
          <table className="simple-table">
            <caption className="sr-only">Line items</caption>
            <thead><tr><th scope="col">Part number</th><th scope="col">Description</th><th scope="col" className="num">Qty</th><th scope="col" className="num">Unit price</th><th scope="col">Condition</th><th scope="col" className="num">Line total</th></tr></thead>
            <tbody>
              {po.lines.map((l) => (
                <tr key={l.id}><td>{l.partNumber}</td><td>{l.description}</td><td className="num">{l.quantity}</td><td className="num">{fmtMoney(l.unitPrice, po.currency)}</td><td>{CONDITION_LABELS[l.condition]}</td><td className="num">{fmtMoney(lineTotal(l), po.currency)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {linked.length > 0 && (
        <section className="card section" aria-labelledby="po-ships">
          <h2 id="po-ships">Linked shipments</h2>
          <ul>{linked.map((s) => <li key={s.id}><Link to={`/logistics/${s.id}`}>{s.number}</Link></li>)}</ul>
        </section>
      )}
      <ActivityList entityId={po.id} />
      {editing && <PoForm po={po} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      <DeleteFlow collection="purchaseOrders" target={del} noun="purchase order" onClose={() => setDel(null)} onDeleted={() => navigate('/procurement')} />
    </>
  );
}

export default function ProcurementPage() {
  const { '*': id } = useParams();
  return id ? <PoDetail id={id} /> : <PoList />;
}
