import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { DataTable, type Column, type TableFilter } from '../components/DataTable';
import { ExternalLink } from '../components/ExternalLink';
import { FormField } from '../components/FormField';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/useToast';
import { useCollection, useStore } from '../hooks';
import {
  CONDITION_FIELD_LABEL, CONDITION_HELPER_TEXT, CONDITION_LABELS, DOCUMENT_HELPER_TEXT, DOCUMENT_STATUS_LABELS,
  DOCUMENT_STATUS_TOOLTIP, DOCUMENT_TYPE_LABELS, PART_STATUS_LABELS, SYNTHETIC_DOC_WATERMARK, SYNTHETIC_VALUE_HELPER,
  UNIT_OF_MEASURE_LABELS,
} from '../domain/labels';
import { partDocumentStatus } from '../domain/rules';
import { CONDITION_CODES, DOCUMENT_TYPES, PART_STATUSES, UNITS_OF_MEASURE, type DocumentType, type SparePart } from '../domain/types';
import type { SparePartInput } from '../data/repository';
import { DeleteFlow, type DeleteTarget } from './shared/DeleteFlow';
import { ActivityList, BackLink, Facts, NotFound } from './shared/detail';
import { Field, FormModal } from './shared/form';
import { applyError, unmappedErrors, useForm } from './shared/formState';
import { PART_TONE, fmtDate, fmtMoney, num, options, str } from './shared/format';

export const AC_21_29D_URL = 'https://www.faa.gov/regulations_policies/advisory_circulars/index.cfm/go/document.information/documentID/1029789';
const RELEASE_TYPES: DocumentType[] = ['FAA_8130_3', 'EASA_FORM_1', 'OTHER_CAA_RELEASE', 'COC'];

interface DocRow { id?: string; type: string; reference: string; issuer: string; issueDate: string }

export function DocBadge({ part }: { part: SparePart }) {
  const st = partDocumentStatus(part);
  return (
    <span title={DOCUMENT_STATUS_TOOLTIP}>
      <StatusBadge tone={st === 'DOCUMENTS_COMPLETE' ? 'success' : 'warning'} label={DOCUMENT_STATUS_LABELS[st]} />
    </span>
  );
}
const SuspectLink = () => (
  <p className="warn-text">Suspected unapproved part guidance: <ExternalLink href={AC_21_29D_URL}>FAA AC 21-29D</ExternalLink></p>
);

function PartForm({ part, onClose, onSaved }: { part?: SparePart | undefined; onClose: () => void; onSaved: (p: SparePart) => void }) {
  const store = useStore();
  const { notify } = useToast();
  const form = useForm({
    partNumber: part?.partNumber ?? '',
    isSerialized: part?.isSerialized ?? false,
    serialNumber: part?.serialNumber ?? '',
    batchNumber: part?.batchNumber ?? '',
    description: part?.description ?? '',
    ataChapter: part?.ataChapter ?? '',
    quantity: String(part?.quantity ?? 1),
    unitOfMeasure: part?.unitOfMeasure ?? 'EA',
    condition: part?.condition ?? 'NE',
    location: part?.location ?? '',
    status: part?.status ?? 'QUARANTINE',
    unitCost: part ? String(part.unitCost) : '',
    aircraftRef: part?.aircraftRef ?? '',
    notes: part?.notes ?? '',
  });
  const [docs, setDocs] = useState<DocRow[]>(
    part ? part.documents.map((d) => ({ id: d.id, type: d.type, reference: d.reference, issuer: d.issuer ?? '', issueDate: d.issueDate ?? '' })) : [],
  );
  const [formError, setFormError] = useState<string | null>(null);
  const serialized = form.values.isSerialized === true;
  const setDoc = (i: number, k: keyof DocRow, v: string) => { setDocs((ds) => ds.map((d, j) => (j === i ? { ...d, [k]: v } : d))); form.touch(); };

  const save = async () => {
    setFormError(null);
    const v = form.values;
    const input: SparePartInput = {
      partNumber: v.partNumber.trim().toUpperCase(),
      isSerialized: serialized,
      serialNumber: str(v.serialNumber),
      batchNumber: serialized ? undefined : str(v.batchNumber),
      description: v.description.trim(),
      ataChapter: str(v.ataChapter),
      quantity: serialized ? 1 : Number(v.quantity),
      unitOfMeasure: v.unitOfMeasure as SparePart['unitOfMeasure'],
      condition: v.condition as SparePart['condition'],
      location: v.location.trim(),
      status: v.status as SparePart['status'],
      unitCost: num(v.unitCost) as number,
      aircraftRef: str(v.aircraftRef),
      notes: str(v.notes),
      documents: docs.map((d) => ({
        ...(d.id ? { id: d.id } : {}),
        type: d.type as DocumentType,
        reference: d.reference.trim(),
        issuer: str(d.issuer),
        issueDate: str(d.issueDate),
      })),
    };
    try {
      const saved = part ? await store.spareParts.update(part.id, input) : await store.spareParts.create(input);
      notify({ tone: 'success', title: part ? 'Spare part saved' : 'Spare part created', message: `${saved.partNumber}${saved.serialNumber ? ` S/N ${saved.serialNumber}` : ''}` });
      onSaved(saved);
    } catch (e) {
      setFormError(applyError(e, form));
    }
  };

  return (
    <FormModal title={part ? `Edit ${part.partNumber}` : 'New spare part'} submitLabel="Save spare part" dirty={form.dirty} onClose={onClose} onSubmit={save} formError={formError} extraErrors={unmappedErrors(form)}>
      <div className="form-grid">
        <Field form={form} name="partNumber" label="Part number" required hint={SYNTHETIC_VALUE_HELPER} />
        <Field form={form} name="description" label="Description" required />
        <div className="span-2">
          <Field form={form} name="isSerialized" label="Serialized item (quantity is fixed to 1)" type="checkbox" />
        </div>
        <Field form={form} name="serialNumber" label="Serial number" required={serialized} />
        {!serialized && <Field form={form} name="batchNumber" label="Batch number" />}
        <Field form={form} name="quantity" label="Quantity" type="number" step="1" required disabled={serialized} {...(serialized ? { hint: 'Serialized items always have quantity 1.' } : {})} />
        <Field form={form} name="unitOfMeasure" label="Unit of measure" type="select" required options={options(UNITS_OF_MEASURE, UNIT_OF_MEASURE_LABELS)} />
        <Field form={form} name="condition" label={CONDITION_FIELD_LABEL} hint={CONDITION_HELPER_TEXT} type="select" required options={options(CONDITION_CODES, CONDITION_LABELS)} />
        <Field form={form} name="status" label="Status" type="select" required options={options(PART_STATUSES, PART_STATUS_LABELS)} />
        <Field form={form} name="location" label="Location" required />
        <Field form={form} name="unitCost" label="Unit cost (USD)" type="number" step="0.01" required />
        <Field form={form} name="ataChapter" label="ATA chapter" hint="2 digits, e.g. 29" />
        <Field form={form} name="aircraftRef" label="Aircraft reference" hint="Synthetic, e.g. XX-SYN07 (required when Installed)" />
        <div className="span-2"><Field form={form} name="notes" label="Notes" type="textarea" hint="Required for Quarantine statuses (state the reason)." /></div>
      </div>
      {form.values.status === 'QUARANTINE_SUSPECT' && <SuspectLink />}
      <fieldset className="sub-list">
        <legend>Document references</legend>
        <p className="field-hint">{DOCUMENT_HELPER_TEXT}</p>
        {form.errors.documents && <p className="field-error">{form.errors.documents}</p>}
        {docs.map((d, i) => {
          const err = (k: string) => form.errors[`documents.${i}.${k}`];
          const release = RELEASE_TYPES.includes(d.type as DocumentType);
          return (
            <div className="sub-row" key={d.id ?? i} role="group" aria-label={`Document ${i + 1}`}>
              <div className="sub-row-head">
                <span>Document {i + 1}</span>
                <button type="button" className="btn btn-ghost" aria-label={`Remove document ${i + 1}`} onClick={() => { setDocs((ds) => ds.filter((_, j) => j !== i)); form.touch(); }}>
                  <Trash2 size={16} aria-hidden="true" /> Remove
                </button>
              </div>
              <div className="form-grid">
                <FormField label="Type" required error={err('type')}>
                  {(p) => <select {...p} className="select" value={d.type} onChange={(e) => setDoc(i, 'type', e.target.value)}>{DOCUMENT_TYPES.map((t) => <option key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</option>)}</select>}
                </FormField>
                <FormField label="Reference" required error={err('reference')}>
                  {(p) => <input {...p} className="input" value={d.reference} onChange={(e) => setDoc(i, 'reference', e.target.value)} />}
                </FormField>
                <FormField label="Issuer" error={err('issuer')}>
                  {(p) => <input {...p} className="input" value={d.issuer} onChange={(e) => setDoc(i, 'issuer', e.target.value)} />}
                </FormField>
                <FormField label="Issue date" error={err('issueDate')}>
                  {(p) => <input {...p} className="input" type="date" value={d.issueDate} onChange={(e) => setDoc(i, 'issueDate', e.target.value)} />}
                </FormField>
              </div>
              {release && <p className="synthetic-note">{SYNTHETIC_DOC_WATERMARK}</p>}
            </div>
          );
        })}
        <button type="button" className="btn" onClick={() => { setDocs((ds) => [...ds, { type: 'FAA_8130_3', reference: '', issuer: '', issueDate: '' }]); form.touch(); }}>
          <Plus size={16} aria-hidden="true" /> Add document reference
        </button>
      </fieldset>
    </FormModal>
  );
}

const label = (p: SparePart) => `${p.partNumber}${p.serialNumber ? ` S/N ${p.serialNumber}` : ''}`;

function PartList() {
  const parts = useCollection('spareParts');
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SparePart | null>(null);
  const [del, setDel] = useState<DeleteTarget | null>(null);
  const columns: Column<SparePart>[] = [
    { key: 'pn', header: 'Part number', sortValue: (p) => p.partNumber, cell: (p) => <Link to={`/parts/${p.id}`}>{p.partNumber}</Link> },
    { key: 'sn', header: 'Serial number', sortValue: (p) => p.serialNumber ?? '', cell: (p) => p.serialNumber ?? '—' },
    { key: 'desc', header: 'Description', sortValue: (p) => p.description },
    { key: 'qty', header: 'Qty', numeric: true, sortValue: (p) => p.quantity },
    { key: 'cond', header: 'Condition', sortValue: (p) => p.condition, cell: (p) => CONDITION_LABELS[p.condition] },
    { key: 'status', header: 'Status', sortValue: (p) => p.status, cell: (p) => <StatusBadge tone={PART_TONE[p.status]} label={PART_STATUS_LABELS[p.status]} /> },
    { key: 'loc', header: 'Location', sortValue: (p) => p.location },
    { key: 'docs', header: 'Documents', sortValue: (p) => partDocumentStatus(p), cell: (p) => <DocBadge part={p} /> },
    {
      key: 'actions', header: 'Manage', sortable: false,
      cell: (p) => (
        <span className="row-actions">
          <button type="button" className="icon-btn" aria-label={`Edit ${label(p)}`} onClick={() => setEditing(p)}><Pencil size={16} aria-hidden="true" /></button>
          <button type="button" className="icon-btn" aria-label={`Delete ${label(p)}`} onClick={() => setDel({ id: p.id, label: label(p) })}><Trash2 size={16} aria-hidden="true" /></button>
        </span>
      ),
    },
  ];
  const filters: TableFilter<SparePart>[] = [
    { id: 'cond', label: 'Condition', allLabel: 'All conditions', options: options(CONDITION_CODES, CONDITION_LABELS), predicate: (p, v) => p.condition === v },
    { id: 'status', label: 'Status', allLabel: 'All statuses', options: options(PART_STATUSES, PART_STATUS_LABELS), predicate: (p, v) => p.status === v },
    { id: 'docs', label: 'Documents', allLabel: 'Any', options: [{ value: 'DOCUMENTS_COMPLETE', label: 'Documents complete' }, { value: 'DOCUMENTS_MISSING', label: 'Documents missing' }], predicate: (p, v) => partDocumentStatus(p) === v },
  ];
  return (
    <>
      <PageHeader title="Spare Parts" description="Inventory units with condition, location and document references."
        actions={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" /> New spare part</button>} />
      <DataTable columns={columns} rows={[...parts]} getRowKey={(p) => p.id} caption="Spare parts" entityLabel="spare parts"
        searchLabel="Search spare parts" searchText={(p) => [p.partNumber, p.serialNumber, p.batchNumber, p.description, p.location].filter(Boolean).join(' ')}
        filters={filters} onRowClick={(p) => navigate(`/parts/${p.id}`)} rowActionLabel={(p) => `View ${label(p)}`}
        emptyMessage="Add a spare part to start tracking stock."
        emptyAction={<button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>New spare part</button>} />
      {creating && <PartForm onClose={() => setCreating(false)} onSaved={() => setCreating(false)} />}
      {editing && <PartForm part={editing} onClose={() => setEditing(null)} onSaved={() => setEditing(null)} />}
      <DeleteFlow collection="spareParts" target={del} noun="spare part" onClose={() => setDel(null)} />
    </>
  );
}

function PartDetail({ id }: { id: string }) {
  const parts = useCollection('spareParts');
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [del, setDel] = useState<DeleteTarget | null>(null);
  const part = parts.find((p) => p.id === id);
  if (!part) return <NotFound to="/parts" noun="Spare part" />;
  return (
    <>
      <BackLink to="/parts">All spare parts</BackLink>
      <PageHeader title={label(part)} description={part.description}
        actions={<>
          <button type="button" className="btn" onClick={() => setEditing(true)}><Pencil size={16} aria-hidden="true" /> Edit</button>
          <button type="button" className="btn btn-danger-outline" onClick={() => setDel({ id: part.id, label: label(part) })}><Trash2 size={16} aria-hidden="true" /> Delete</button>
        </>} />
      {part.status === 'QUARANTINE_SUSPECT' && <SuspectLink />}
      <section className="card section" aria-labelledby="pt-sum">
        <h2 id="pt-sum">Summary</h2>
        <Facts items={[
          ['Status', <StatusBadge key="s" tone={PART_TONE[part.status]} label={PART_STATUS_LABELS[part.status]} />],
          ['Documents', <DocBadge key="d" part={part} />],
          ['Condition (commercial)', CONDITION_LABELS[part.condition]],
          ['Quantity', `${part.quantity} ${UNIT_OF_MEASURE_LABELS[part.unitOfMeasure]}`],
          ['Serialized', part.isSerialized ? 'Yes' : 'No'],
          ['Batch number', part.batchNumber],
          ['Location', part.location],
          ['Unit cost', fmtMoney(part.unitCost)],
          ['ATA chapter', part.ataChapter],
          ['Aircraft reference', part.aircraftRef],
          ['Notes', part.notes],
        ]} />
      </section>
      <section className="card section" aria-labelledby="pt-docs">
        <h2 id="pt-docs">Document references</h2>
        <p className="field-hint">{DOCUMENT_HELPER_TEXT}</p>
        {part.documents.length === 0 ? <p className="muted">No document references recorded.</p> : (
          <ul>
            {part.documents.map((d) => (
              <li key={d.id}>
                {DOCUMENT_TYPE_LABELS[d.type]}: <strong>{d.reference}</strong>{d.issuer ? `, issuer ${d.issuer}` : ''}{d.issueDate ? `, issued ${fmtDate(d.issueDate)}` : ''}
                {RELEASE_TYPES.includes(d.type) && <> <span className="synthetic-note">{SYNTHETIC_DOC_WATERMARK}</span></>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <ActivityList entityId={part.id} />
      {editing && <PartForm part={part} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      <DeleteFlow collection="spareParts" target={del} noun="spare part" onClose={() => setDel(null)} onDeleted={() => navigate('/parts')} />
    </>
  );
}

export default function PartsPage() {
  const { '*': id } = useParams();
  return id ? <PartDetail id={id} /> : <PartList />;
}
