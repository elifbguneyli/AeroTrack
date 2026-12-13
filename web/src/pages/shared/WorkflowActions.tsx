import { useState } from 'react';
import { TransitionError } from '../../data/errors';
import { useStore, useToday } from '../../hooks';
import { COMPLETE_OUTCOMES } from '../../domain/rules';
import { REPAIR_OUTCOME_LABELS, OUTCOME_FIELD_LABEL, VERIFICATION_HINT } from '../../domain/labels';
import { CURRENCY_CODES, type CurrencyCode, type PurchaseOrder, type RepairOrder, type Shipment, type Supplier, type ShipmentStatus } from '../../domain/types';
import type { FxCandidate } from '../../domain/money';
import { availableActions, type ActionInfo, type PayloadField, type TransitionEntityType, type TransitionPayload } from '../../domain/workflows';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/useToast';
import { Field } from './form';
import { useForm, type FormValues } from './formState';
import { errMsg, num, options, str } from './format';
import { FxRatePanel } from './FxRatePanel';

type Entity = PurchaseOrder | RepairOrder | Shipment;

const DATE_LABELS: Record<string, string> = {
  send: 'Sent date',
  vendor_receive: 'Received by vendor on',
  record_quote: 'Quote received on',
  complete: 'Completed on',
  receive: 'Received on',
  deliver: 'Delivered on',
  decline_quote: 'Decision date',
  declare_ber: 'Date',
  scrap: 'Date',
  cancel: 'Date',
};
const FIELD_LABELS: Record<PayloadField, string> = {
  date: 'Date',
  reason: 'Reason',
  note: 'Note',
  quotedCost: 'Quoted cost (USD)',
  finalCost: 'Final cost (USD)',
  outcome: OUTCOME_FIELD_LABEL,
  target: 'Resume to',
  customsHoldReason: 'Customs hold reason',
  promisedDeliveryDate: 'Promised delivery date',
  trackingNumber: 'Tracking number',
};

function initialFor(action: ActionInfo, entity: Entity, today: string): FormValues {
  const v: FormValues = {};
  for (const f of [...action.requires, ...action.optional]) {
    if (f === 'date') v.date = today;
    else if (f === 'promisedDeliveryDate') v.promisedDeliveryDate = (entity as PurchaseOrder).promisedDeliveryDate ?? '';
    else if (f === 'trackingNumber') v.trackingNumber = (entity as Shipment).trackingNumber ?? '';
    else v[f] = '';
  }
  return v;
}

function buildPayload(action: ActionInfo, values: FormValues): TransitionPayload {
  const p: TransitionPayload = {};
  for (const f of [...action.requires, ...action.optional]) {
    const raw = String(values[f] ?? '');
    if (f === 'quotedCost' || f === 'finalCost') {
      const n = num(raw);
      if (n !== undefined) p[f] = n;
    } else if (f === 'outcome') {
      if (raw) p.outcome = raw as TransitionPayload['outcome'] & string;
    } else if (f === 'target') {
      if (raw) p.target = raw as ShipmentStatus;
    } else {
      const s = str(raw);
      if (s !== undefined) p[f] = s;
    }
  }
  return p;
}

interface Props {
  kind: TransitionEntityType;
  entity: Entity;
  supplier?: Supplier | undefined;
}

/** Status changes happen ONLY through these buttons (V1-BR-01/10/30); the list comes from the domain transition tables. */
export function WorkflowActions({ kind, entity, supplier }: Props) {
  const store = useStore();
  const { notify } = useToast();
  const [pending, setPending] = useState<ActionInfo | null>(null);
  const actions = availableActions(kind, entity, supplier ? { supplier } : {});

  const run = async (action: ActionInfo, payload: TransitionPayload) => {
    const out = await store.transition(kind, entity.id, action.event, payload);
    notify({ tone: 'success', title: `${action.label}: done`, message: out.warnings.join(' ') || undefined });
    for (const w of out.warnings) notify({ tone: 'info', title: 'Note', message: w });
  };

  const click = async (a: ActionInfo) => {
    if (a.requires.length === 0 && a.optional.length === 0 && !a.destructive && !a.needsFx) {
      try {
        await run(a, {});
      } catch (e) {
        notify({ tone: 'error', title: `${a.label} failed`, message: errMsg(e) });
      }
    } else setPending(a);
  };

  if (actions.length === 0) return <p className="muted">No status actions are available for the current status.</p>;
  return (
    <>
      <div className="action-row" role="group" aria-label="Status actions">
        {actions.map((a) => (
          <span key={a.event} className="action-item">
            <button
              type="button"
              className={`btn ${a.destructive ? 'btn-danger-outline' : ''}`}
              disabled={!!a.blockedReason}
              onClick={() => void click(a)}
            >
              {a.label}
            </button>
            {a.blockedReason && <span className="field-hint">{a.blockedReason}</span>}
          </span>
        ))}
      </div>
      {pending && <ActionDialog key={pending.event} action={pending} kind={kind} entity={entity} run={run} onClose={() => setPending(null)} />}
    </>
  );
}

function ActionDialog({ action, kind, entity, run, onClose }: {
  action: ActionInfo; kind: TransitionEntityType; entity: Entity; run: (a: ActionInfo, p: TransitionPayload) => Promise<void>; onClose: () => void;
}) {
  const today = useToday();
  const form = useForm<FormValues>(initialFor(action, entity, today));
  const [error, setError] = useState<string | null>(null);
  const [fx, setFx] = useState<FxCandidate | null>(null);
  // The quote step may set the RO currency, only while no quote is recorded yet (domain rule).
  const canSetCurrency = kind === 'REPAIR_ORDER' && action.event === 'record_quote' && (entity as RepairOrder).quotedCost === undefined;
  const [currency, setCurrency] = useState<CurrencyCode>((entity as RepairOrder).currency ?? 'USD');
  const fields = [...action.requires, ...action.optional];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (action.needsFx && !fx) {
        setError('Get the ECB rate, or enter a manual rate with a reason, before confirming.');
        return;
      }
      const payload = buildPayload(action, form.values);
      if (canSetCurrency) payload.currency = currency;
      if (action.needsFx && fx) payload.fx = fx;
      await run(action, payload);
      onClose();
    } catch (err) {
      if (err instanceof TransitionError) {
        if (err.fieldErrors) form.setErrors(err.fieldErrors);
        setError(err.message);
      } else setError(errMsg(err));
    }
  };

  const fieldEl = (f: PayloadField) => {
    const req = action.requires.includes(f);
    const cur = f === 'quotedCost' ? currency : f === 'finalCost' ? ((entity as RepairOrder).currency ?? 'USD') : 'USD';
    const label = f === 'date' ? (DATE_LABELS[action.event] ?? 'Date') : f === 'quotedCost' || f === 'finalCost' ? FIELD_LABELS[f].replace('USD', cur) : FIELD_LABELS[f];
    switch (f) {
      case 'date':
      case 'promisedDeliveryDate':
        return <Field key={f} form={form} name={f} label={label} type="date" required={req} />;
      case 'reason':
      case 'note':
        return <Field key={f} form={form} name={f} label={label} type="textarea" required={req} />;
      case 'customsHoldReason':
        return <Field key={f} form={form} name={f} label={label} type="textarea" required={req} hint={VERIFICATION_HINT} />;
      case 'quotedCost':
      case 'finalCost':
        return <Field key={f} form={form} name={f} label={label} type="number" step="0.01" required={req} />;
      case 'outcome':
        return <Field key={f} form={form} name={f} label={label} type="select" required={req} options={options(COMPLETE_OUTCOMES, REPAIR_OUTCOME_LABELS)} />;
      case 'target':
        return (
          <Field key={f} form={form} name={f} label={label} type="select" blankLabel="Automatic" hint="Leave on Automatic to resume where the shipment was."
            options={[{ value: 'IN_TRANSIT', label: 'In transit' }, { value: 'AT_CUSTOMS', label: 'At customs' }]} />
        );
      default:
        return <Field key={f} form={form} name={f} label={label} required={req} hint={f === 'trackingNumber' ? 'Letters, digits and dashes; stored upper-case.' : undefined} />;
    }
  };

  return (
    <Modal
      open
      title={action.label}
      onClose={onClose}
      description={action.destructive ? 'This action concludes or reverses the record. Check the details before continuing.' : undefined}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" form={`wf-${action.event}`} className={`btn ${action.destructive ? 'btn-danger' : 'btn-primary'}`}>Confirm: {action.label}</button>
        </>
      }
    >
      <form id={`wf-${action.event}`} noValidate onSubmit={(e) => void submit(e)}>
        {error && <div className="form-error" role="alert"><p>{error}</p></div>}
        {canSetCurrency && (
          <FormField label="Quote currency">
            {(p) => (
              <select {...p} className="select" value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
                {CURRENCY_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
          </FormField>
        )}
        {fields.map(fieldEl)}
        {action.needsFx && action.fxCurrency && <FxRatePanel currency={action.fxCurrency} onChange={setFx} />}
      </form>
    </Modal>
  );
}
