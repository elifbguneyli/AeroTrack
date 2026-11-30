import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { DataTable, type Column, type TableFilter } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/useToast';
import { useCollection, useStore, useToday } from '../hooks';
import {
  CUSTOMS_STATUS_LABELS, EXPORT_CLASSIFICATION_FIELD_LABEL, SHIPMENT_DIRECTION_LABELS, SHIPMENT_MODE_LABELS,
  SHIPMENT_REASON_LABELS, SHIPMENT_STATUS_LABELS, VERIFICATION_HINT,
} from '../domain/labels';
import { addDays } from '../domain/dates';
import { customsHoldDays, isShipmentOverdue, isShipmentUpcoming, shipmentChecklist, shipmentDaysOverdue } from '../domain/rules';
import {
  CUSTOMS_STATUSES, INCOTERMS, SHIPMENT_DIRECTIONS, SHIPMENT_MODES, SHIPMENT_REASONS, SHIPMENT_STATUSES, type Shipment,
} from '../domain/types';
import { editableFields } from '../domain/workflows';
import type { ShipmentInput } from '../data/repository';
import { DeleteFlow, type DeleteTarget } from './shared/DeleteFlow';
import { WorkflowActions } from './shared/WorkflowActions';
import { ActivityList, BackLink, Facts, NotFound } from './shared/detail';
import { Field, FormModal } from './shared/form';
import { applyError, unmappedErrors, useForm } from './shared/formState';
import { CUSTOMS_TONE, SHIPMENT_TONE, fmtDate, fmtMoney, num, options, str } from './shared/format';
import { useUrlFilters } from './shared/urlFilters';

function ShipmentForm({ sh, onClose, onSaved }: { sh?: Shipment | undefined; onClose: () => void; onSaved: (s: Shipment) => void }) {
  const store = useStore();
  const today = useToday();
  const { notify } = useToast();
  const pos = useCollection('purchaseOrders');
  const ros = useCollection('repairOrders');
  const locked = sh ? editableFields('shipments', sh.status) !== 'ALL' : false;
  const form = useForm({
    direction: sh?.direction ?? 'INBOUND',
    mode: sh?.mode ?? 'AIR_EXPRESS',
    reason: sh?.reason ?? 'PURCHASE',
    carrier: sh?.carrier ?? '',
    trackingNumber: sh?.trackingNumber ?? '',
    origin: sh?.origin ?? '',
    destination: sh?.destination ?? '',
    isInternational: sh?.isInternational ?? false,
    shipDate: sh?.shipDate ?? today,
    expectedDeliveryDate: sh?.expectedDeliveryDate ?? addDays(today, 5),
    link: sh?.purchaseOrderId ? `po:${sh.purchaseOrderId}` : sh?.repairOrderId ? `ro:${sh.repairOrderId}` : '',
    incoterm: sh?.incoterm ?? '',
    incotermPlace: sh?.incotermPlace ?? '',
    declaredValue: sh?.declaredValue !== undefined ? String(sh.declaredValue) : '',
    isDangerousGoods: sh?.isDangerousGoods ?? false,
    dgDeclarationRef: sh?.dgDeclarationRef ?? '',
    exportClassification: sh?.exportClassification ?? '',
    screeningRef: sh?.screeningRef ?? '',
    invoiceRef: sh?.invoiceRef ?? '',
    notes: sh?.notes ?? '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const v = form.values;
  const intl = v.isInternational === true;
  const checklist = shipmentChecklist({
    isInternational: intl, direction: v.direction as Shipment['direction'], isDangerousGoods: v.isDangerousGoods === true,
    exportClassification: str(v.exportClassification), screeningRef: str(v.screeningRef), dgDeclarationRef: str(v.dgDeclarationRef), invoiceRef: str(v.invoiceRef),
  });
  const linkOptions = [
    ...(v.direction === 'INBOUND' ? pos.map((p) => ({ value: `po:${p.id}`, label: `PO ${p.number}` })) : []),
    ...ros.map((r) => ({ value: `ro:${r.id}`, label: `RO ${r.number}` })),
  ];

  const save = async () => {
    setFormError(null);
    const link = v.link;
    const input: ShipmentInput = {
      direction: v.direction as Shipment['direction'],
      mode: v.mode as Shipment['mode'],
      reason: v.reason as Shipment['reason'],
      carrier: v.carrier.trim(),
      trackingNumber: str(v.trackingNumber)?.toUpperCase(),
      origin: v.origin.trim(),
      destination: v.destination.trim(),
      isInternational: intl,
      shipDate: v.shipDate,
      expectedDeliveryDate: v.expectedDeliveryDate,
      purchaseOrderId: link.startsWith('po:') ? link.slice(3) : undefined,
      repairOrderId: link.startsWith('ro:') ? link.slice(3) : undefined,
      incoterm: (str(v.incoterm) as Shipment['incoterm']) ?? undefined,
      incotermPlace: str(v.incotermPlace),
      declaredValue: num(v.declaredValue),
      isDangerousGoods: v.isDangerousGoods === true,
      dgDeclarationRef: str(v.dgDeclarationRef),
      exportClassification: str(v.exportClassification),
      screeningRef: str(v.screeningRef),
      invoiceRef: str(v.invoiceRef),
      notes: str(v.notes),
    };
    try {
      let saved: Shipment;
      if (sh) saved = await store.shipments.update(sh.id, locked ? { notes: input.notes } : input);
      else saved = await store.shipments.create(input);
      notify({ tone: 'success', title: sh ? `${saved.number} saved` : `${saved.number} created` });
      onSaved(saved);
    } catch (e) {
      setFormError(applyError(e, form));
    }
  };
  const d = locked;
  return (
    <FormModal title={sh ? `Edit ${sh.number}` : 'New shipment'} description={locked ? 'This shipment has concluded: only notes can be changed.' : undefined}
      submitLabel="Save shipment" dirty={form.dirty} onClose={onClose} onSubmit={save} formError={formError} extraErrors={unmappedErrors(form)}>
      <div className="form-grid">
        <Field form={form} name="direction" label="Direction" type="select" required disabled={d} options={options(SHIPMENT_DIRECTIONS, SHIPMENT_DIRECTION_LABELS)} />
        <Field form={form} name="mode" label="Mode" type="select" required disabled={d} options={options(SHIPMENT_MODES, SHIPMENT_MODE_LABELS)} />
        <Field form={form} name="reason" label="Reason for movement" type="select" required disabled={d} options={options(SHIPMENT_REASONS, SHIPMENT_REASON_LABELS)} />
        <Field form={form} name="carrier" label="Carrier" required disabled={d} />
        <Field form={form} name="trackingNumber" label="Tracking number" disabled={d} hint="Letters, digits and dashes; stored upper-case. Needed before departure." />
        <Field form={form} name="link" label="Linked PO / RO (optional)" type="select" disabled={d} options={linkOptions} />
        <Field form={form} name="origin" label="Origin" required disabled={d} />
        <Field form={form} name="destination" label="Destination" required disabled={d} />
        <Field form={form} name="shipDate" label="Ship date (planned)" type="date" required disabled={d} />
        <Field form={form} name="expectedDeliveryDate" label="Expected delivery date" type="date" required disabled={d} />
        <div className="span-2"><Field form={form} name="isInternational" label="International shipment" type="checkbox" disabled={d} /></div>
      </div>
      {intl && (
        <fieldset className="sub-list" disabled={d}>
          <legend>International references (user-entered)</legend>
          <p className="field-hint">{VERIFICATION_HINT}</p>
          <p role="status"><StatusBadge tone={checklist.complete ? 'success' : 'warning'} label={checklist.summary} /> <span className="muted">{checklist.doneCount} of {checklist.total}{checklist.required ? ' (needed before an outbound shipment departs)' : ''}</span></p>
          <div className="form-grid">
            <Field form={form} name="incoterm" label="Incoterm" type="select" options={INCOTERMS.map((i) => ({ value: i, label: i }))} />
            <Field form={form} name="incotermPlace" label="Incoterm place" />
            <Field form={form} name="declaredValue" label="Declared value (USD)" type="number" step="0.01" />
            <Field form={form} name="exportClassification" label={EXPORT_CLASSIFICATION_FIELD_LABEL} />
            <Field form={form} name="screeningRef" label="Restricted-party screening reference" />
            <Field form={form} name="invoiceRef" label="Commercial / pro-forma invoice reference" />
          </div>
        </fieldset>
      )}
      <fieldset className="sub-list" disabled={d}>
        <legend>Dangerous goods</legend>
        <Field form={form} name="isDangerousGoods" label="Dangerous goods flag (user-entered)" type="checkbox" hint={VERIFICATION_HINT} />
        {v.isDangerousGoods === true && <Field form={form} name="dgDeclarationRef" label="DG declaration reference" />}
      </fieldset>
      <Field form={form} name="notes" label="Notes" type="textarea" />
    </FormModal>
  );
}

function ComplianceBadge({ s }: { s: Shipment }) {
  if (!s.isInternational) return <span className="muted">Domestic</span>;
  const c = shipmentChecklist(s);
  return <StatusBadge tone={c.complete ? 'success' : 'warning'} label={c.summary} />;
}

function ShipmentList() {
  const shipments = useCollection('shipments');
  const today = useToday();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const url = useUrlFilters(['direction', 'status', 'customs', 'timing'], { overdue: { timing: 'overdue' }, upcoming: { timing: 'upcoming' } });
  const columns: Column<Shipment>[] = [
    { key: 'number', header: 'Shipment', sortValue: (s) => s.number, cell: (s) => <Link to={`/logistics/${s.id}`}>{s.number}</Link> },
    { key: 'dir', header: 'Direction', sortValue: (s) => s.direction, cell: (s) => SHIPMENT_DIRECTION_LABELS[s.direction] },
    { key: 'status', header: 'Status', sortValue: (s) => SHIPMENT_STATUSES.indexOf(s.status), cell: (s) => <StatusBadge tone={SHIPMENT_TONE[s.status]} label={SHIPMENT_STATUS_LABELS[s.status]} /> },
    { key: 'customs', header: 'Customs', sortValue: (s) => s.customsStatus, cell: (s) => <StatusBadge tone={CUSTOMS_TONE[s.customsStatus]} label={CUSTOMS_STATUS_LABELS[s.customsStatus]} /> },
    { key: 'carrier', header: 'Carrier', sortValue: (s) => s.carrier },
    { key: 'tracking', header: 'Tracking', sortValue: (s) => s.trackingNumber ?? '', cell: (s) => s.trackingNumber ?? '—' },
    { key: 'route', header: 'Route', sortValue: (s) => s.origin, cell: (s) => `${s.origin} → ${s.destination}` },
    {
      key: 'eta', header: 'Expected delivery', sortValue: (s) => s.expectedDeliveryDate,
      cell: (s) => isShipmentOverdue(s, today) ? <span className="cell-overdue">{s.expectedDeliveryDate} ({shipmentDaysOverdue(s, today)} d overdue)</span> : s.expectedDeliveryDate,
    },
    { key: 'compliance', header: 'Compliance refs', sortable: false, cell: (s) => <ComplianceBadge s={s} /> },
  ];
  const filters: TableFilter<Shipment>[] = [
    { id: 'direction', label: 'Direction', allLabel: 'Inbound and outbound', options: options(SHIPMENT_DIRECTIONS, SHIPMENT_DIRECTION_LABELS), predicate: (s, v) => s.direction === v },
    { id: 'status', label: 'Status', allLabel: 'All statuses', options: options(SHIPMENT_STATUSES, SHIPMENT_STATUS_LABELS), predicate: (s, v) => s.status === v },
    { id: 'customs', label: 'Customs status', allLabel: 'All', options: options(CUSTOMS_STATUSES, CUSTOMS_STATUS_LABELS), predicate: (s, v) => s.customsStatus === v },
    {
      id: 'timing', label: 'Timing', allLabel: 'All shipments',
      options: [{ value: 'overdue', label: 'Overdue only' }, { value: 'upcoming', label: 'Due within 7 days' }],
      predicate: (s, v) => (v === 'overdue' ? isShipmentOverdue(s, today) : isShipmentUpcoming(s, today)),
    },
  ];
  return (
    <>
      <PageHeader title="Logistics" description="Inbound and outbound shipments, customs status and references."
        actions={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" /> New shipment</button>} />
      <DataTable columns={columns} rows={[...shipments]} getRowKey={(s) => s.id} caption="Shipments" entityLabel="shipments"
        searchLabel="Search shipments" searchText={(s) => [s.number, s.trackingNumber, s.carrier, s.origin, s.destination].filter(Boolean).join(' ')}
        key={url.key} initialFilters={url.initial}
        filters={filters} onRowClick={(s) => navigate(`/logistics/${s.id}`)} rowActionLabel={(s) => `View ${s.number}`}
        emptyMessage="Create a shipment to track a movement."
        emptyAction={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>New shipment</button>} />
      {creating && <ShipmentForm onClose={() => setCreating(false)} onSaved={(s) => { setCreating(false); navigate(`/logistics/${s.id}`); }} />}
    </>
  );
}

function ShipmentDetail({ id }: { id: string }) {
  const shipments = useCollection('shipments');
  const pos = useCollection('purchaseOrders');
  const ros = useCollection('repairOrders');
  const today = useToday();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [del, setDel] = useState<DeleteTarget | null>(null);
  const s = shipments.find((x) => x.id === id);
  if (!s) return <NotFound to="/logistics" noun="Shipment" />;
  const po = pos.find((p) => p.id === s.purchaseOrderId);
  const ro = ros.find((r) => r.id === s.repairOrderId);
  const c = shipmentChecklist(s);
  return (
    <>
      <BackLink to="/logistics">All shipments</BackLink>
      <PageHeader title={s.number} description={`${s.origin} → ${s.destination}`}
        actions={<>
          <button type="button" className="btn" onClick={() => setEditing(true)}><Pencil size={16} aria-hidden="true" /> Edit</button>
          <button type="button" className="btn btn-danger-outline" onClick={() => setDel({ id: s.id, label: s.number })}><Trash2 size={16} aria-hidden="true" /> Delete</button>
        </>} />
      {s.status === 'CUSTOMS_HOLD' && <p className="danger-text">On customs hold for {customsHoldDays(s, today)} day(s){s.customsHoldReason ? `: ${s.customsHoldReason}` : ''}.</p>}
      <section className="card section" aria-labelledby="sh-sum">
        <h2 id="sh-sum">Summary</h2>
        <Facts items={[
          ['Status', <StatusBadge key="s" tone={SHIPMENT_TONE[s.status]} label={SHIPMENT_STATUS_LABELS[s.status]} />],
          ['Customs status', <StatusBadge key="c" tone={CUSTOMS_TONE[s.customsStatus]} label={CUSTOMS_STATUS_LABELS[s.customsStatus]} />],
          ['Direction', SHIPMENT_DIRECTION_LABELS[s.direction]],
          ['Mode', SHIPMENT_MODE_LABELS[s.mode]],
          ['Reason', SHIPMENT_REASON_LABELS[s.reason]],
          ['Carrier', s.carrier],
          ['Tracking number', s.trackingNumber],
          ['Ship date (planned)', fmtDate(s.shipDate)],
          ['Expected delivery', isShipmentOverdue(s, today) ? <span key="e" className="cell-overdue">{s.expectedDeliveryDate} ({shipmentDaysOverdue(s, today)} d overdue)</span> : fmtDate(s.expectedDeliveryDate)],
          ['Actual delivery', fmtDate(s.actualDeliveryDate)],
          ['International', s.isInternational ? 'Yes' : 'No'],
          ['Dangerous goods flag', s.isDangerousGoods ? 'Yes (user-entered)' : 'No'],
          ['Linked PO', po ? <Link key="po" to={`/procurement/${po.id}`}>{po.number}</Link> : undefined],
          ['Linked RO', ro ? <Link key="ro" to={`/repairs/${ro.id}`}>{ro.number}</Link> : undefined],
          ['Exception note', s.exceptionNote],
          ['Cancel reason', s.cancelReason],
          ['Notes', s.notes],
        ]} />
      </section>
      <section className="card section" aria-labelledby="sh-actions">
        <h2 id="sh-actions">Status actions</h2>
        <WorkflowActions kind="SHIPMENT" entity={s} />
      </section>
      {s.isInternational && (
        <section className="card section" aria-labelledby="sh-intl">
          <h2 id="sh-intl">International references</h2>
          <p><StatusBadge tone={c.complete ? 'success' : 'warning'} label={c.summary} /> <span className="muted">{VERIFICATION_HINT}</span></p>
          <Facts items={[
            ['Incoterm', s.incoterm ? `${s.incoterm}${s.incotermPlace ? ` ${s.incotermPlace}` : ''}` : undefined],
            ['Declared value', fmtMoney(s.declaredValue)],
            [EXPORT_CLASSIFICATION_FIELD_LABEL, s.exportClassification],
            ['Screening reference', s.screeningRef],
            ['Invoice reference', s.invoiceRef],
            ['DG declaration reference', s.dgDeclarationRef],
          ]} />
          <ul>{c.items.map((i) => <li key={i.key}>{i.label}: {i.notApplicable ? 'not applicable' : i.done ? 'recorded' : 'missing'}</li>)}</ul>
        </section>
      )}
      <ActivityList entityId={s.id} />
      {editing && <ShipmentForm sh={s} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      <DeleteFlow collection="shipments" target={del} noun="shipment" onClose={() => setDel(null)} onDeleted={() => navigate('/logistics')} />
    </>
  );
}

export default function LogisticsPage() {
  const { '*': id } = useParams();
  return id ? <ShipmentDetail id={id} /> : <ShipmentList />;
}
