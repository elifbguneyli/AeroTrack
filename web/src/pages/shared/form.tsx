import { useId, useState, type ReactNode } from 'react';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import type { Form } from './formState';

export interface Opt {
  value: string;
  label: string;
}
interface FieldProps {
  form: Form<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  name: string;
  label: string;
  type?: 'text' | 'date' | 'number' | 'email' | 'select' | 'textarea' | 'checkbox';
  required?: boolean;
  hint?: string;
  options?: Opt[];
  blankLabel?: string;
  disabled?: boolean;
  step?: string;
}

/** One form control wired to a Form (value, error by field name, aria). */
export function Field({ form, name, label, type = 'text', required, hint, options, blankLabel, disabled, step }: FieldProps) {
  const error = form.errors[name];
  const value = form.values[name];
  if (type === 'checkbox') {
    return (
      <CheckField
        label={label}
        checked={value === true}
        disabled={disabled}
        hint={hint}
        error={error}
        onChange={(c) => form.set(name, c)}
      />
    );
  }
  const text = typeof value === 'string' ? value : '';
  return (
    <FormField label={label} required={required} error={error} hint={hint}>
      {(p) => {
        if (type === 'select') {
          return (
            <select {...p} className="select" value={text} disabled={disabled} onChange={(e) => form.set(name, e.target.value)}>
              <option value="">{blankLabel ?? (required ? 'Select…' : '— none —')}</option>
              {options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          );
        }
        if (type === 'textarea') {
          return <textarea {...p} className="input" rows={3} value={text} disabled={disabled} onChange={(e) => form.set(name, e.target.value)} />;
        }
        return (
          <input
            {...p}
            className="input"
            type={type}
            step={type === 'number' ? (step ?? 'any') : undefined}
            value={text}
            disabled={disabled}
            onChange={(e) => form.set(name, e.target.value)}
          />
        );
      }}
    </FormField>
  );
}

export function CheckField({ label, checked, onChange, disabled, hint, error }: {
  label: string; checked: boolean; onChange: (c: boolean) => void; disabled?: boolean | undefined; hint?: string | undefined; error?: string | undefined;
}) {
  const id = useId();
  return (
    <div className="field">
      <label className="check" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} disabled={disabled} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </label>
      {hint && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

interface FormModalProps {
  title: string;
  description?: string;
  submitLabel: string;
  dirty: boolean;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  /** Banner message (non-field error or summary). */
  formError?: string | null;
  /** Errors whose keys are not shown by a field (e.g. `lines`, `status`). */
  extraErrors?: string[];
  children: ReactNode;
  variant?: 'dialog' | 'drawer';
}

/** Form in a modal: noValidate (domain validators decide), submit button in the footer, inline "discard changes?" step. */
export function FormModal({ title, description, submitLabel, dirty, onClose, onSubmit, formError, extraErrors = [], children, variant = 'drawer' }: FormModalProps) {
  const formId = useId();
  const [discard, setDiscard] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestClose = () => (dirty ? setDiscard(true) : onClose());
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      title={title}
      {...(description ? { description } : {})}
      variant={variant}
      onClose={requestClose}
      footer={
        discard ? (
          <>
            <span role="alert" className="footer-note">Discard unsaved changes?</span>
            <button type="button" className="btn" onClick={() => setDiscard(false)}>Keep editing</button>
            <button type="button" className="btn btn-danger" onClick={onClose}>Discard changes</button>
          </>
        ) : (
          <>
            <button type="button" className="btn" onClick={requestClose}>Cancel</button>
            <button type="submit" form={formId} className="btn btn-primary" disabled={busy}>{submitLabel}</button>
          </>
        )
      }
    >
      <form id={formId} noValidate onSubmit={submit}>
        {(formError || extraErrors.length > 0) && (
          <div className="form-error" role="alert">
            {formError && <p>{formError}</p>}
            {extraErrors.length > 0 && <ul>{extraErrors.map((m) => <li key={m}>{m}</li>)}</ul>}
          </div>
        )}
        {children}
      </form>
    </Modal>
  );
}

