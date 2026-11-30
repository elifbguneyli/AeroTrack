import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useFocusTrap } from './useFocusTrap';

export interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children?: ReactNode;
  /** Sticky footer, usually buttons. */
  footer?: ReactNode;
  /** `dialog` = centred; `drawer` = right-side panel for forms/details. */
  variant?: 'dialog' | 'drawer';
  /** Use `alertdialog` for confirmations. */
  role?: 'dialog' | 'alertdialog';
  initialFocusRef?: RefObject<HTMLElement | null>;
}

/** Accessible modal: focus trap, Escape to close, aria-modal, focus returns to the trigger. */
export function Modal({ open, title, description, onClose, children, footer, variant = 'dialog', role = 'dialog', initialFocusRef }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  useFocusTrap(ref, open, { onEscape: onClose, initialFocusRef });

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="modal-backdrop" data-variant={variant}>
      <div
        ref={ref}
        className="modal"
        data-variant={variant}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="modal-body">
          {description && <p id={descId} className="muted">{description}</p>}
          {children}
        </div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
