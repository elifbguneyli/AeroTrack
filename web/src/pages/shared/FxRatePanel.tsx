import { useState } from 'react';
import { FormField } from '../../components/FormField';
import { getEcbRate, type FxDeps, type QuoteCurrency } from '../../integrations/frankfurter';
import { MANUAL_RATE_LABEL, MANUAL_REASON_MAX, fxRateAgeDays, isFxRateStale, isValidFxRate, type FxCandidate } from '../../domain/money';
import type { FxSnapshot } from '../../domain/types';

/** Label text for a rate; reference rates are not invoice rates. */
function describe(c: FxCandidate, currency: string): string {
  if (c.fxSource === 'MANUAL') return `${MANUAL_RATE_LABEL}: 1 ${currency} = ${c.fxRate} USD`;
  return `1 ${currency} = ${c.fxRate} USD. Source: Frankfurter (ECB), rate date ${c.fxRateDate}, retrieved ${c.fxRetrievedAt}`;
}

/**
 * Rate panel for a commitment action on a non-USD record. "Get ECB rate" fetches the reference rate; if that fails the
 * cached rate is used when fresh, otherwise a manual rate with a reason is required. Emits a candidate (or null).
 * Never assumes 1:1.
 */
export function FxRatePanel({ currency, onChange, deps }: { currency: QuoteCurrency; onChange: (c: FxCandidate | null) => void; deps?: FxDeps }) {
  const [busy, setBusy] = useState(false);
  const [candidate, setCandidate] = useState<FxCandidate | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [rate, setRate] = useState('');
  const [reason, setReason] = useState('');
  const [lastCached, setLastCached] = useState<number | undefined>();

  const emit = (c: FxCandidate | null) => { setCandidate(c); onChange(c); };

  const fetchRate = async () => {
    setBusy(true);
    setNotice(null);
    const out = await getEcbRate(currency, deps);
    setBusy(false);
    if (out.status === 'live') { setManual(false); emit(out.candidate); }
    else if (out.status === 'cache') {
      setManual(false);
      setNotice(`Rate service not available (${out.error}). Using the cached ECB rate.`);
      emit(out.candidate);
    } else {
      setNotice(`Rate service not available (${out.error}). Enter a manual rate with a reason.`);
      setLastCached(out.lastCachedRate);
      setManual(true);
      emit(null);
    }
  };

  const onManual = (r: string, why: string) => {
    setRate(r);
    setReason(why);
    const n = r.trim() === '' ? NaN : Number(r);
    const text = why.trim();
    if (isValidFxRate(n) && text.length >= 1 && text.length <= MANUAL_REASON_MAX) {
      onChange({ fxRate: n, fxSource: 'MANUAL', manualReason: text, ...(lastCached !== undefined ? { lastCachedRate: lastCached } : {}) });
    } else onChange(null);
  };

  const now = new Date().toISOString();
  const stale = candidate?.fxRateDate && candidate.fxSource !== 'MANUAL' && isFxRateStale(candidate.fxRateDate, now) && fxRateAgeDays(candidate.fxRateDate, now) >= 0;
  return (
    <fieldset className="sub-list" aria-label="Exchange rate">
      <legend>Exchange rate ({currency} to USD)</legend>
      <p className="field-hint">The USD amount is fixed with this rate when you confirm. Reference rates are not invoice rates.</p>
      <div className="action-row">
        <button type="button" className="btn" disabled={busy} onClick={() => void fetchRate()}>{busy ? 'Getting rate…' : 'Get ECB rate'}</button>
        {!manual && <button type="button" className="btn btn-ghost" onClick={() => { setManual(true); emit(null); onManual(rate, reason); }}>Enter a manual rate</button>}
      </div>
      <div aria-live="polite">
        {notice && <p className="warn-text">{notice}</p>}
        {candidate && !manual && (
          <p data-testid="fx-rate-label">
            {describe(candidate, currency)}
            {stale && <strong> (stale)</strong>}
          </p>
        )}
      </div>
      {manual && (
        <div className="form-grid">
          <FormField label={`Manual rate (USD per 1 ${currency})`} required>
            {(p) => <input {...p} className="input" type="number" step="any" value={rate} onChange={(e) => onManual(e.target.value, reason)} />}
          </FormField>
          <FormField label="Reason for the manual rate" required hint="Recorded with the rate, for example the supplier's invoice rate.">
            {(p) => <input {...p} className="input" maxLength={MANUAL_REASON_MAX} value={reason} onChange={(e) => onManual(rate, e.target.value)} />}
          </FormField>
        </div>
      )}
    </fieldset>
  );
}

/** Stored snapshot on a PO/RO detail view: rate, source, rate date, "Manual rate" label. */
export function FxSnapshotView({ snapshot }: { snapshot: FxSnapshot }) {
  const manual = snapshot.fxSource === 'MANUAL';
  return (
    <span data-testid="fx-snapshot">
      1 {snapshot.quoteCurrency} = {snapshot.fxRate} USD ({snapshot.amountOriginal.toFixed(2)} {snapshot.quoteCurrency} = USD {snapshot.amountBase.toFixed(2)}).{' '}
      {manual
        ? <>{MANUAL_RATE_LABEL}, entered {snapshot.fxRateDate}{snapshot.manualReason ? <>. Reason: {snapshot.manualReason}</> : null}</>
        : <>Source: Frankfurter (ECB), rate date {snapshot.fxRateDate}, retrieved {snapshot.fxRetrievedAt}</>}
    </span>
  );
}
