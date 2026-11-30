import { Info } from 'lucide-react';

/** FD-1: exact wording, non-dismissible, always rendered. Do not edit the text without domain review. */
export const DISCLAIMER_TEXT =
  'Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use.';

export function DisclaimerBanner() {
  return (
    <div className="disclaimer-banner" role="note">
      <Info size={16} aria-hidden="true" />
      <span>{DISCLAIMER_TEXT}</span>
    </div>
  );
}
