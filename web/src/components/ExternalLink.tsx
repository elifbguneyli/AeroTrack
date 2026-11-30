import type { ReactNode } from 'react';
import { ExternalLink as ExternalLinkIcon } from 'lucide-react';
import { safeUrl } from './safeUrl';

interface ExternalLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
  /** Hide the trailing icon (default shown). */
  hideIcon?: boolean;
}

/** Link to an external site. Unsafe schemes (javascript:, data:, ...) render as plain text, never as a link. */
export function ExternalLink({ href, children, className, hideIcon }: ExternalLinkProps) {
  const safe = safeUrl(href);
  if (!safe) return <span className={className}>{children}</span>;
  const isMail = safe.startsWith('mailto:');
  return (
    <a
      href={safe}
      className={['ext-link', className].filter(Boolean).join(' ')}
      rel="noopener noreferrer"
      {...(isMail ? {} : { target: '_blank' })}
    >
      {children}
      {!hideIcon && <ExternalLinkIcon size={14} aria-hidden="true" />}
      {!isMail && <span className="sr-only"> (opens in new tab)</span>}
    </a>
  );
}
