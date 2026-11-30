import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { DataTable, type Column, type TableFilter } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { TabPanel, Tabs } from '../components/Tabs';
import { useToast } from '../components/useToast';
import SupplierPerformancePanel from '../components/analytics/SupplierPerformancePanel';
import { useCollection, useDb, useStore } from '../hooks';
import { CERTIFICATIONS_FIELD_LABEL, SUPPLIER_APPROVAL_LABELS, SUPPLIER_APPROVAL_TOOLTIP, SUPPLIER_TYPE_LABELS } from '../domain/labels';
import { completedOrderCount } from '../domain/rules';
import { SUPPLIER_APPROVAL_STATUSES, SUPPLIER_TYPES, type Supplier } from '../domain/types';
import type { SupplierInput } from '../data/repository';
import { DeleteFlow, type DeleteTarget } from './shared/DeleteFlow';
import { ActivityList, BackLink, Facts, NotFound } from './shared/detail';
import { Field, FormModal } from './shared/form';
import { applyError, unmappedErrors, useForm } from './shared/formState';
import { APPROVAL_TONE, num, options, str } from './shared/format';

function ApprovalBadge({ s }: { s: Supplier }) {
  return <span title={SUPPLIER_APPROVAL_TOOLTIP}><StatusBadge tone={APPROVAL_TONE[s.approvalStatus]} label={SUPPLIER_APPROVAL_LABELS[s.approvalStatus]} /></span>;
}

function SupplierForm({ supplier, onClose, onSaved }: { supplier?: Supplier | undefined; onClose: () => void; onSaved: () => void }) {
  const store = useStore();
  const { notify } = useToast();
  const form = useForm({
    name: supplier?.name ?? '',
    type: supplier?.type ?? 'DISTRIBUTOR',
    approvalStatus: supplier?.approvalStatus ?? 'PENDING',
    approvalNotes: supplier?.approvalNotes ?? '',
    country: supplier?.country ?? '',
    city: supplier?.city ?? '',
    contactName: supplier?.contactName ?? '',
    contactEmail: supplier?.contactEmail ?? '',
    contactPhone: supplier?.contactPhone ?? '',
    certifications: supplier?.certifications ?? '',
    contractedTatDays: supplier?.contractedTatDays !== undefined ? String(supplier.contractedTatDays) : '',
    qualityRating: supplier?.qualityRating !== undefined ? String(supplier.qualityRating) : '',
    notes: supplier?.notes ?? '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const save = async () => {
    setFormError(null);
    const v = form.values;
    const input: SupplierInput = {
      name: v.name.trim(),
      type: v.type as Supplier['type'],
      approvalStatus: v.approvalStatus as Supplier['approvalStatus'],
      approvalNotes: str(v.approvalNotes),
      country: v.country.trim().toUpperCase(),
      city: str(v.city),
      contactName: v.contactName.trim(),
      contactEmail: v.contactEmail.trim(),
      contactPhone: str(v.contactPhone),
      certifications: str(v.certifications),
      contractedTatDays: num(v.contractedTatDays),
      qualityRating: num(v.qualityRating),
      notes: str(v.notes),
    };
    try {
      const saved = supplier ? await store.suppliers.update(supplier.id, input) : await store.suppliers.create(input);
      notify({ tone: 'success', title: supplier ? `${saved.number} saved` : `${saved.number} created`, message: saved.name });
      onSaved();
    } catch (e) {
      setFormError(applyError(e, form));
    }
  };
  return (
    <FormModal title={supplier ? `Edit ${supplier.number}` : 'New supplier'} submitLabel="Save supplier" dirty={form.dirty} onClose={onClose} onSubmit={save} formError={formError} extraErrors={unmappedErrors(form)}>
      <div className="form-grid">
        <div className="span-2"><Field form={form} name="name" label="Name" required hint='Must end with "(fictional)" (synthetic data only).' /></div>
        <Field form={form} name="type" label="Type" type="select" required options={options(SUPPLIER_TYPES, SUPPLIER_TYPE_LABELS)} />
        <Field form={form} name="approvalStatus" label="Approval status" type="select" required options={options(SUPPLIER_APPROVAL_STATUSES, SUPPLIER_APPROVAL_LABELS)} hint={SUPPLIER_APPROVAL_TOOLTIP} />
        <div className="span-2"><Field form={form} name="approvalNotes" label="Approval notes" type="textarea" /></div>
        <Field form={form} name="country" label="Country (2-letter code)" required />
        <Field form={form} name="city" label="City" />
        <Field form={form} name="contactName" label="Contact name" required />
        <Field form={form} name="contactEmail" label="Contact email" type="email" required hint="Synthetic: example.com" />
        <Field form={form} name="contactPhone" label="Phone" />
        <Field form={form} name="contractedTatDays" label="Contracted TAT (days)" type="number" step="1" />
        <Field form={form} name="qualityRating" label="Quality rating (1-5)" type="number" step="1" />
        <div className="span-2"><Field form={form} name="certifications" label={CERTIFICATIONS_FIELD_LABEL} type="textarea" /></div>
        <div className="span-2"><Field form={form} name="notes" label="Notes" type="textarea" /></div>
      </div>
    </FormModal>
  );
}

function RecordsTab() {
  const suppliers = useCollection('suppliers');
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [del, setDel] = useState<DeleteTarget | null>(null);
  const columns: Column<Supplier>[] = [
    { key: 'number', header: 'Number', sortValue: (s) => s.number, cell: (s) => <Link to={`/suppliers/${s.id}`}>{s.number}</Link> },
    { key: 'name', header: 'Name', sortValue: (s) => s.name },
    { key: 'type', header: 'Type', sortValue: (s) => s.type, cell: (s) => SUPPLIER_TYPE_LABELS[s.type] },
    { key: 'approval', header: 'Approval status', sortValue: (s) => s.approvalStatus, cell: (s) => <ApprovalBadge s={s} /> },
    { key: 'country', header: 'Country', sortValue: (s) => s.country },
    { key: 'contact', header: 'Contact', sortValue: (s) => s.contactName },
    {
      key: 'actions', header: 'Manage', sortable: false,
      cell: (s) => (
        <span className="row-actions">
          <button type="button" className="icon-btn" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}><Pencil size={16} aria-hidden="true" /></button>
          <button type="button" className="icon-btn" aria-label={`Delete ${s.name}`} onClick={() => setDel({ id: s.id, label: s.name })}><Trash2 size={16} aria-hidden="true" /></button>
        </span>
      ),
    },
  ];
  const filters: TableFilter<Supplier>[] = [
    { id: 'type', label: 'Type', allLabel: 'All types', options: options(SUPPLIER_TYPES, SUPPLIER_TYPE_LABELS), predicate: (s, v) => s.type === v },
    { id: 'approval', label: 'Approval status', allLabel: 'All', options: options(SUPPLIER_APPROVAL_STATUSES, SUPPLIER_APPROVAL_LABELS), predicate: (s, v) => s.approvalStatus === v },
  ];
  return (
    <>
      <div className="filter-bar">
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" /> New supplier</button>
      </div>
      <DataTable columns={columns} rows={[...suppliers]} getRowKey={(s) => s.id} caption="Supplier records" entityLabel="suppliers"
        searchLabel="Search suppliers" searchText={(s) => [s.number, s.name, s.country, s.contactName, s.city].filter(Boolean).join(' ')}
        filters={filters} onRowClick={(s) => navigate(`/suppliers/${s.id}`)} rowActionLabel={(s) => `View ${s.name}`}
        emptyMessage="Add a supplier to start placing orders."
        emptyAction={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>New supplier</button>} />
      {creating && <SupplierForm onClose={() => setCreating(false)} onSaved={() => setCreating(false)} />}
      {editing && <SupplierForm supplier={editing} onClose={() => setEditing(null)} onSaved={() => setEditing(null)} />}
      <DeleteFlow collection="suppliers" target={del} noun="supplier" onClose={() => setDel(null)} />
    </>
  );
}

function SupplierDetail({ id }: { id: string }) {
  const db = useDb();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [del, setDel] = useState<DeleteTarget | null>(null);
  const s = db.suppliers.find((x) => x.id === id);
  if (!s) return <NotFound to="/suppliers" noun="Supplier" />;
  const pos = db.purchaseOrders.filter((p) => p.supplierId === s.id);
  const ros = db.repairOrders.filter((r) => r.vendorId === s.id);
  return (
    <>
      <BackLink to="/suppliers">All suppliers</BackLink>
      <PageHeader title={s.name} description={s.number}
        actions={<>
          <button type="button" className="btn" onClick={() => setEditing(true)}><Pencil size={16} aria-hidden="true" /> Edit</button>
          <button type="button" className="btn btn-danger-outline" onClick={() => setDel({ id: s.id, label: s.name })}><Trash2 size={16} aria-hidden="true" /> Delete</button>
        </>} />
      <section className="card section" aria-labelledby="sup-sum">
        <h2 id="sup-sum">Summary</h2>
        <Facts items={[
          ['Type', SUPPLIER_TYPE_LABELS[s.type]],
          ['Approval status', <ApprovalBadge key="a" s={s} />],
          ['Approval notes', s.approvalNotes],
          ['Country', s.country],
          ['City', s.city],
          ['Contact', s.contactName],
          ['Email', s.contactEmail],
          ['Phone', s.contactPhone],
          [CERTIFICATIONS_FIELD_LABEL, s.certifications],
          ['Contracted TAT (days)', s.contractedTatDays],
          ['Quality rating', s.qualityRating],
          ['Completed orders', completedOrderCount(db, s.id)],
          ['Notes', s.notes],
        ]} />
      </section>
      <section className="card section" aria-labelledby="sup-orders">
        <h2 id="sup-orders">Orders</h2>
        {pos.length + ros.length === 0 ? <p className="muted">No orders for this supplier.</p> : (
          <ul>
            {pos.map((p) => <li key={p.id}><Link to={`/procurement/${p.id}`}>{p.number}</Link></li>)}
            {ros.map((r) => <li key={r.id}><Link to={`/repairs/${r.id}`}>{r.number}</Link></li>)}
          </ul>
        )}
      </section>
      <ActivityList entityId={s.id} />
      {editing && <SupplierForm supplier={s} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      <DeleteFlow collection="suppliers" target={del} noun="supplier" onClose={() => setDel(null)} onDeleted={() => navigate('/suppliers')} />
    </>
  );
}

function SupplierTabs() {
  const [tab, setTab] = useState('records');
  return (
    <>
      <PageHeader title="Suppliers" description="Supplier records and performance." />
      <Tabs label="Supplier views" idPrefix="sup" value={tab} onChange={setTab} tabs={[{ id: 'records', label: 'Records' }, { id: 'performance', label: 'Performance' }]} />
      <TabPanel idPrefix="sup" id="records" active={tab === 'records'}><RecordsTab /></TabPanel>
      <TabPanel idPrefix="sup" id="performance" active={tab === 'performance'}><SupplierPerformancePanel /></TabPanel>
    </>
  );
}

export default function SuppliersPage() {
  const { '*': id } = useParams();
  return id ? <SupplierDetail id={id} /> : <SupplierTabs />;
}
