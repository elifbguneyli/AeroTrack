import { Circle, CircleCheck, Info, OctagonAlert, TriangleAlert } from 'lucide-react';

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const ICONS = { neutral: Circle, info: Info, success: CircleCheck, warning: TriangleAlert, danger: OctagonAlert } as const;

interface StatusBadgeProps {
  tone: StatusTone;
  /** Visible text. Colour is never the only cue, so text is required. */
  label: string;
}

export function StatusBadge({ tone, label }: StatusBadgeProps) {
  const Icon = ICONS[tone];
  return (
    <span className={`badge badge-${tone}`} data-tone={tone}>
      <Icon size={12} aria-hidden="true" />
      {label}
    </span>
  );
}
