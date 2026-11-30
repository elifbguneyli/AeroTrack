import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/useToast';
import { BlockedError } from '../../data/errors';
import { useStore } from '../../hooks';
import { HARD_DELETE_NOTICE } from '../../domain/labels';
import type { CollectionName } from '../../domain/types';
import { errMsg } from './format';

export interface DeleteTarget {
  id: string;
  label: string;
}

interface Props {
  collection: CollectionName;
  target: DeleteTarget | null;
  noun: string;
  onClose: () => void;
  onDeleted?: () => void;
}

/** Delete confirmation that respects the delete guards: a blocked delete shows the reason instead of a confirm. */
export function DeleteFlow({ collection, target, noun, onClose, onDeleted }: Props) {
  const store = useStore();
  const { notify } = useToast();
  if (!target) return null;
  const guard = store[collection].canRemove(target.id) as { allowed: boolean; reason?: string; blockers: string[]; warning?: string };
  if (!guard.allowed) {
    return (
      <Modal open title={`${target.label} cannot be deleted`} role="alertdialog" onClose={onClose} footer={<button type="button" className="btn btn-primary" onClick={onClose}>Close</button>}>
        <p>{guard.reason ?? 'Delete is not allowed.'}</p>
      </Modal>
    );
  }
  const confirm = async () => {
    try {
      await store[collection].remove(target.id);
      notify({ tone: 'success', title: `${target.label} deleted` });
      onClose();
      onDeleted?.();
    } catch (e) {
      notify({ tone: 'error', title: `Could not delete ${noun}`, message: e instanceof BlockedError ? (e.guard.reason ?? e.message) : errMsg(e) });
      onClose();
    }
  };
  return (
    <ConfirmDialog
      open
      title={`Delete ${noun} ${target.label}?`}
      tone="danger"
      confirmLabel="Delete"
      message={<><p>This cannot be undone.</p>{guard.warning && <p>{guard.warning}</p>}<p className="muted">{HARD_DELETE_NOTICE}</p></>}
      onConfirm={() => void confirm()}
      onCancel={onClose}
    />
  );
}
