import type { DeleteGuard } from '../domain/rules';
import type { FxReasonCode } from '../domain/money';
import type { TransitionErrorCode } from '../domain/workflows';
import type { FieldErrors } from '../domain/validation';

/** create/update rejected: `fieldErrors` maps field name -> message (embedded rows: `lines.0.quantity`). */
export class ValidationError extends Error {
  readonly fieldErrors: FieldErrors;
  constructor(fieldErrors: FieldErrors, message = 'Please correct the highlighted fields') {
    super(message);
    this.name = 'ValidationError';
    this.fieldErrors = fieldErrors;
  }
}
/** transition rejected (invalid event for status, guard failed, supplier blocked, checklist incomplete). */
export class TransitionError extends Error {
  readonly code: TransitionErrorCode;
  readonly fieldErrors: FieldErrors | undefined;
  /** Stable machine code for an exchange-rate failure (FX_RATE_UNAVAILABLE, FX_RATE_STALE, ...), else undefined. */
  readonly reasonCode: FxReasonCode | undefined;
  constructor(code: TransitionErrorCode, message: string, fieldErrors?: FieldErrors, reasonCode?: FxReasonCode) {
    super(message);
    this.name = 'TransitionError';
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.reasonCode = reasonCode;
  }
}
/** delete blocked by referential rules (V1-BR-61/62). */
export class BlockedError extends Error {
  readonly guard: DeleteGuard;
  constructor(guard: DeleteGuard) {
    super(guard.reason ?? 'Delete is not allowed');
    this.name = 'BlockedError';
    this.guard = guard;
  }
}
export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} was not found`);
    this.name = 'NotFoundError';
  }
}
/** localStorage write failed (quota, blocked). The in-memory state is rolled back. */
export class StorageError extends Error {
  constructor(message = 'Changes could not be saved to browser storage') {
    super(message);
    this.name = 'StorageError';
  }
}
