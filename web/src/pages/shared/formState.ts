import { useCallback, useState } from 'react';
import { ValidationError } from '../../data/errors';
import type { FieldErrors } from '../../domain/validation';
import { errMsg } from './format';

export type FormValues = Record<string, string | boolean>;

export interface Form<T extends FormValues = FormValues> {
  values: T;
  set: (name: keyof T & string, value: string | boolean) => void;
  errors: FieldErrors;
  setErrors: (e: FieldErrors) => void;
  dirty: boolean;
  touch: () => void;
}

export function useForm<T extends FormValues>(initial: T): Form<T> {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [dirty, setDirty] = useState(false);
  const set = useCallback((name: keyof T & string, value: string | boolean) => {
    setValues((v) => ({ ...v, [name]: value }));
    setDirty(true);
    setErrors((e) => {
      if (!(name in e)) return e;
      const { [name]: _drop, ...rest } = e;
      void _drop;
      return rest;
    });
  }, []);
  const touch = useCallback(() => setDirty(true), []);
  return { values, set, errors, setErrors, dirty, touch };
}

/** Maps a rejected create/update to field errors; returns the banner message for anything else. */
export function applyError(e: unknown, form: Pick<Form, 'setErrors'>): string {
  if (e instanceof ValidationError) {
    form.setErrors(e.fieldErrors);
    return 'Please correct the highlighted fields.';
  }
  return errMsg(e);
}

/** Error messages for keys that no field displays (no dot, not a form value). */
export function unmappedErrors(form: Form<any>): string[] { // eslint-disable-line @typescript-eslint/no-explicit-any
  return Object.entries(form.errors)
    .filter(([k]) => !(k in form.values) && !k.includes('.'))
    .map(([, m]) => m);
}
